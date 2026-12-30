package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.Usuario;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailSender;

/**
 * Excluir a conta (21/12/2026, Apple, Google e LGPD): o código vai só para quem tem conta, com o assunto e o texto da
 * exclusão; com o código certo a conta sai (o banco apaga o resto em cascata), a foto sai da S3 e a confirmação vai
 * por e-mail; com o código errado nada sai; a equipe do painel não sai por aqui.
 */
class ExclusaoDaContaTest {

	private static final String EMAIL = "carla@exemplo.com";

	private final Clock relogio = Clock.fixed(Instant.parse("2026-12-21T12:00:00Z"), ZoneOffset.UTC);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CodigoPortalRepository codigos = mock(CodigoPortalRepository.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final Correio correio = mock(Correio.class);

	private final PerfilDoPortal perfil = mock(PerfilDoPortal.class);

	private final ITemplateEngine templates = mock(ITemplateEngine.class);

	private final AoExcluirConta acerto = mock(AoExcluirConta.class);

	private final Runnable depois = mock(Runnable.class);

	private final AcessosDosRevisores revisores = mock(AcessosDosRevisores.class);

	private PortalService portal;

	private ExclusaoDaConta exclusao;

	@BeforeEach
	void montar() {
		when(correio.ativo()).thenReturn(true);
		when(usuarios.findByEmailIgnoreCase(anyString())).thenReturn(Optional.empty());
		when(templates.process(anyString(), any())).thenReturn("<p>e-mail</p>");
		PasswordEncoder senhas = mock(PasswordEncoder.class);
		DiagnosticoRepository diagnosticos = mock(DiagnosticoRepository.class);
		portal = new PortalService(contas, codigos, mock(AcessoPortalRepository.class), mock(EstadoPortalRepository.class),
				diagnosticos, new DiagnosticoIndividual(false), usuarios, new ProtecaoPortal(relogio), new ProtecaoLogin(relogio), mock(MentoresDoPortal.class),
				revisores, mock(AceitesDosTermos.class), senhas, correio, templates, relogio, new AppProperties("https://exemplo.com", null, null, null, null));
		exclusao = new ExclusaoDaConta(portal, perfil, List.of(acerto), correio, templates);
		when(acerto.preparar(42L)).thenReturn(depois);
	}

	private void codigoValido() {
		Instant agora = relogio.instant();
		when(codigos.findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(EMAIL, FinalidadeCodigo.EXCLUSAO))
			.thenReturn(Optional.of(new CodigoPortal(EMAIL, FinalidadeCodigo.EXCLUSAO, PortalService.hash("123456"), agora,
					agora.plus(PortalService.VALIDADE_CODIGO))));
	}

	@Test
	void oCodigoDeExcluirVaiParaQuemTemContaComOAssuntoDaExclusao() {
		when(contas.existsByEmail(EMAIL)).thenReturn(true);

		portal.pedirCodigo(EMAIL, FinalidadeCodigo.EXCLUSAO, "10.0.0.1", true);

		verify(codigos).save(any());
		var mensagem = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(correio).enviar(mensagem.capture(), any());
		assertThat(mensagem.getValue().assunto()).endsWith("é o seu código para excluir a conta");
	}

	@Test
	void semContaOCodigoDeExcluirNaoSaiEARespostaEAMesma() {
		when(contas.existsByEmail(EMAIL)).thenReturn(false);

		portal.pedirCodigo(EMAIL, FinalidadeCodigo.EXCLUSAO, "10.0.0.1", true);

		verify(codigos, never()).save(any());
		verify(correio, never()).enviar(any(), any());
	}

	@Test
	void comOCodigoCertoAContaSaiAFotoSaiEAConfirmacaoVai() {
		codigoValido();
		ContaPortal conta = new ContaPortal(EMAIL, "Carla Dias", "{bcrypt}x", relogio.instant());
		ReflectionTestUtils.setField(conta, "id", 42L);
		when(contas.findByEmail(EMAIL)).thenReturn(Optional.of(conta));

		exclusao.excluir(EMAIL, "123 456", "10.0.0.1", true);

		// A conta travada primeiro (uma mensagem que chega agora espera); os números dos colegas, anotados antes de ela sair e recontados depois.
		var ordem = inOrder(acerto, contas, depois);
		ordem.verify(contas).travarParaExcluir(42L);
		ordem.verify(acerto).preparar(42L);
		ordem.verify(contas).delete(conta);
		ordem.verify(contas).flush();
		ordem.verify(depois).run();
		verify(perfil).apagarFoto(42L, null);
		var mensagem = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(correio).enviar(mensagem.capture(), any());
		assertThat(mensagem.getValue().assunto()).isEqualTo("Sua conta foi excluída");
		assertThat(mensagem.getValue().para()).isEqualTo(List.of(EMAIL));
	}

	@Test
	void comOCodigoErradoAContaFica() {
		codigoValido();
		when(contas.findByEmail(EMAIL)).thenReturn(Optional.of(new ContaPortal(EMAIL, "Carla Dias", "{bcrypt}x", relogio.instant())));

		assertThatThrownBy(() -> exclusao.excluir(EMAIL, "654321", "10.0.0.1", true)).isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Código incorreto");
		verify(contas, never()).delete(any());
		verify(acerto, never()).preparar(anyLong());
		verify(correio, never()).enviar(any(), any());
	}

	// ------------------------------------------------------------------ a conta dos revisores das lojas (V64)

	private ContaPortal dosRevisores() {
		ContaPortal conta = new ContaPortal(EMAIL, "Alex Moreira", "{bcrypt}x", Instant.parse("2026-12-20T12:00:00Z"));
		ReflectionTestUtils.setField(conta, "id", 42L);
		ReflectionTestUtils.setField(conta, "teste", true);
		when(revisores.doEmail(EMAIL)).thenReturn(Optional.of(new AcessosDosRevisores.Acesso(EMAIL, "482913")));
		when(contas.existsByEmail(EMAIL)).thenReturn(true);
		when(contas.findByEmail(EMAIL)).thenReturn(Optional.of(conta));
		return conta;
	}

	/** O endereço dela não recebe: o pedido responde como sempre, e o código é o combinado com os revisores. */
	@Test
	void paraOsRevisoresNenhumCodigoSaiPorEmail() {
		dosRevisores();

		portal.pedirCodigo(EMAIL, FinalidadeCodigo.EXCLUSAO, "10.0.0.1", true);
		portal.pedirCodigo(EMAIL, FinalidadeCodigo.SENHA, "10.0.0.1", true);

		verify(codigos, never()).save(any());
		verify(correio, never()).enviar(any(), any());
	}

	/** A exclusão deles é de verdade, pelo mesmo caminho de qualquer líder: só o código é o combinado. Minutos depois a conta volta. */
	@Test
	void osRevisoresExcluemDeVerdadeComOCodigoCombinado() {
		ContaPortal conta = dosRevisores();

		exclusao.excluir(EMAIL, "482 913", "10.0.0.1", true);

		var ordem = inOrder(contas, acerto, depois, revisores);
		ordem.verify(contas).travarParaExcluir(42L);
		ordem.verify(acerto).preparar(42L);
		ordem.verify(contas).delete(conta);
		ordem.verify(contas).flush();
		ordem.verify(depois).run();
		ordem.verify(revisores).excluiu(EMAIL, relogio.instant());
		verify(perfil).apagarFoto(42L, null);
	}

	@Test
	void comOCodigoErradoAContaDosRevisoresFica() {
		dosRevisores();

		assertThatThrownBy(() -> exclusao.excluir(EMAIL, "111111", "10.0.0.1", true)).isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Código incorreto");
		verify(contas, never()).delete(any());
		verify(revisores, never()).excluiu(anyString(), any());
	}

	/** Uma conta comum, mesmo de teste, continua com o código do e-mail: o combinado é só o da conta dos revisores. */
	@Test
	void oCodigoCombinadoNaoValeParaMaisNinguem() {
		codigoValido();
		ContaPortal conta = new ContaPortal(EMAIL, "Carla Dias", "{bcrypt}x", relogio.instant());
		ReflectionTestUtils.setField(conta, "teste", true);
		when(contas.findByEmail(EMAIL)).thenReturn(Optional.of(conta));

		assertThatThrownBy(() -> exclusao.excluir(EMAIL, "482913", "10.0.0.1", true)).isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Código incorreto");
	}

	@Test
	void aEquipeDoPainelNaoSaiPorAqui() {
		Usuario daEquipe = mock(Usuario.class);
		when(daEquipe.isAtivo()).thenReturn(true);
		when(usuarios.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(daEquipe));

		assertThatThrownBy(() -> exclusao.excluir(EMAIL, "123456", "10.0.0.1", false)).isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("equipe do painel");
		verify(contas, never()).delete(any());
	}

}
