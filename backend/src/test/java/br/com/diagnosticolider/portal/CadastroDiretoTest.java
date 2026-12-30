package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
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
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.notificacao.Correio;
import jakarta.servlet.http.Cookie;

/**
 * O cadastro direto, sem o diagnóstico: no app Liderança Adulta desde 21/12/2026 e no site desde 30/12/2026, enquanto o diagnóstico
 * individual estiver desligado (DiagnosticoIndividual). A conta que nasce assim vale como líder. Com ele ligado, o site volta a pedir o
 * diagnóstico, e sem ele o código de cadastro não sai. O app manda o token no cabeçalho Authorization, e aí o cookie não vale.
 */
class CadastroDiretoTest {

	private static final String EMAIL = "carla@exemplo.com";

	private final Clock relogio = Clock.fixed(Instant.parse("2026-12-21T12:00:00Z"), ZoneOffset.UTC);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CodigoPortalRepository codigos = mock(CodigoPortalRepository.class);

	private final AcessoPortalRepository acessos = mock(AcessoPortalRepository.class);

	private final DiagnosticoRepository diagnosticos = mock(DiagnosticoRepository.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final Correio correio = mock(Correio.class);

	private final AceitesDosTermos aceites = mock(AceitesDosTermos.class);

	private final PasswordEncoder senhas = mock(PasswordEncoder.class);

	private final ITemplateEngine templates = mock(ITemplateEngine.class);

	/** Como está no ar: o diagnóstico individual desligado. */
	private PortalService portal;

	@BeforeEach
	void montar() {
		when(correio.ativo()).thenReturn(true);
		when(usuarios.findByEmailIgnoreCase(anyString())).thenReturn(Optional.empty());
		when(diagnosticos.concluiuIndividualComEmail(EMAIL)).thenReturn(false);
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of());
		when(contas.save(any())).thenAnswer(i -> i.getArgument(0));
		when(templates.process(anyString(), any())).thenReturn("<p>e-mail</p>");
		when(senhas.encode(anyString())).thenReturn("{bcrypt}x");
		portal = portal(false);
	}

	private PortalService portal(boolean individual) {
		return new PortalService(contas, codigos, acessos, mock(EstadoPortalRepository.class), diagnosticos,
				new DiagnosticoIndividual(individual), usuarios, new ProtecaoPortal(relogio), new ProtecaoLogin(relogio),
				mock(MentoresDoPortal.class), mock(AcessosDosRevisores.class), aceites, senhas, correio, templates, relogio,
				new AppProperties("https://exemplo.com", null, null, null, null));
	}

	private void codigoDeCadastro() {
		Instant agora = relogio.instant();
		when(codigos.findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(EMAIL, FinalidadeCodigo.CADASTRO))
			.thenReturn(Optional.of(new CodigoPortal(EMAIL, FinalidadeCodigo.CADASTRO, PortalService.hash("123456"), agora,
					agora.plus(PortalService.VALIDADE_CODIGO))));
		when(contas.save(any())).thenAnswer(i -> {
			ReflectionTestUtils.setField((Object) i.getArgument(0), "id", 42L);
			return i.getArgument(0);
		});
	}

	@Test
	void oAceiteDosTermosNoCadastroFicaGuardado() {
		codigoDeCadastro();

		var entrada = portal.criarConta(EMAIL, "123456", "senha-forte-1", "Carla Dias", "10.0.0.1", "App · iPhone", true, TermosDeUso.VERSAO);

		assertThat(entrada.pessoa().aceitarTermos()).isFalse();
		verify(aceites).anotar(42L, TermosDeUso.VERSAO, true, relogio.instant());
	}

	/** Um app de antes dos Termos (sem a versão) ou com uma que não vale: a conta nasce, e a tela pede o aceite logo depois. */
	@Test
	void semAceiteValidoAContaNasceEATelaPedeDepois() {
		codigoDeCadastro();

		var entrada = portal.criarConta(EMAIL, "123456", "senha-forte-1", "Carla Dias", "10.0.0.1", "App · iPhone", true, "2020-01-01");

		assertThat(entrada.pessoa().aceitarTermos()).isTrue();
		verify(aceites, never()).anotar(anyLong(), anyString(), anyBoolean(), any());
	}

	@Test
	void quemJaTemContaAceitaDepoisUmaVezSo() {
		var conta = new ContaPortal(EMAIL, "Carla Dias", "{bcrypt}x", relogio.instant());
		ReflectionTestUtils.setField(conta, "id", 42L);
		when(contas.findById(42L)).thenReturn(Optional.of(conta));
		PortalService.Pessoa pessoa = portal.pessoaDaConta(conta);
		assertThat(pessoa.aceitarTermos()).isTrue();

		assertThat(portal.aceitarTermos(pessoa, TermosDeUso.VERSAO, false).aceitarTermos()).isFalse();
		portal.aceitarTermos(pessoa, TermosDeUso.VERSAO, false);

		assertThat(portal.pessoaDaConta(conta).aceitarTermos()).isFalse();
		verify(aceites, times(1)).anotar(42L, TermosDeUso.VERSAO, false, relogio.instant());
	}

	@Test
	void umaVersaoQueNaoValeMaisPedeParaAtualizar() {
		var conta = new ContaPortal(EMAIL, "Carla Dias", "{bcrypt}x", relogio.instant());

		assertThatThrownBy(() -> portal.aceitarTermos(portal.pessoaDaConta(conta), "2020-01-01", true)).isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Atualize");
	}

	/** O nome aparece para os outros líderes: passa pelo mesmo filtro do que se publica (a Apple pede). */
	@Test
	void umNomeOfensivoNaoCriaConta() {
		codigoDeCadastro();

		assertThatThrownBy(() -> portal.criarConta(EMAIL, "123456", "senha-forte-1", "Vai se foder", "10.0.0.1", "App · iPhone", true))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("não cabe aqui");
		verify(contas, never()).save(any());
	}

	@Test
	void noAppQualquerEmailRecebeOCodigoDeCadastro() {
		portal.pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "10.0.0.1", true);

		verify(codigos).save(any());
		verify(correio).enviar(any(), any());
	}

	@Test
	void noSiteQualquerEmailTambemRecebeOCodigoDeCadastro() {
		portal.pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "10.0.0.1");

		verify(codigos).save(any());
		verify(correio).enviar(any(), any());
	}

	/** Vale como líder (ranking, Loja e comunidade), mas o aparelho é o de um navegador: 30 dias, e não 180. */
	@Test
	void aContaCriadaNoSiteTambemValeComoLider() {
		codigoDeCadastro();

		PortalService.Entrada entrada = portal.criarConta(EMAIL, "123456", "senha-forte-1", "Carla Dias", "10.0.0.1", "Chrome · Windows");

		var conta = ArgumentCaptor.forClass(ContaPortal.class);
		verify(contas).save(conta.capture());
		assertThat(conta.getValue().isCadastroDireto()).isTrue();
		var acesso = ArgumentCaptor.forClass(AcessoPortal.class);
		verify(acessos).save(acesso.capture());
		assertThat(acesso.getValue().isPeloApp()).isFalse();
		assertThat(entrada.pessoa().lider()).isTrue();
	}

	/** Quem fez o diagnóstico antes continua líder, e o resultado dele não vai para o portal nem para o app. */
	@Test
	void oResultadoDeAntesNaoVaiParaASessao() {
		Diagnostico feito = mock(Diagnostico.class, RETURNS_DEEP_STUBS);
		when(feito.getEmpresa()).thenReturn(null);
		when(feito.getSubstituidoPor()).thenReturn(null);
		when(feito.getFaixa().getCodigo()).thenReturn("PLATO");
		when(feito.dimensoesOrdenadas()).thenReturn(List.of());
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of(feito));
		var conta = new ContaPortal(EMAIL, "Carla Dias", "{bcrypt}x", relogio.instant());

		PortalService.Pessoa pessoa = portal.pessoaDaConta(conta);

		assertThat(pessoa.lider()).isTrue();
		assertThat(pessoa.faixa()).isNull();
		assertThat(pessoa.dimensaoFraca()).isNull();
		assertThat(portal(true).pessoaDaConta(conta).faixa()).isEqualTo("PLATO");
	}

	@Test
	void comODiagnosticoLigadoOSiteSoMandaOCodigoAQuemOFez() {
		portal(true).pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "10.0.0.1");

		verify(codigos, never()).save(any());
		verify(correio, never()).enviar(any(), any());
	}

	@Test
	void aContaCriadaNoAppValeComoLiderEOAparelhoEntraPeloApp() {
		Instant agora = relogio.instant();
		when(codigos.findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(EMAIL, FinalidadeCodigo.CADASTRO))
			.thenReturn(Optional.of(new CodigoPortal(EMAIL, FinalidadeCodigo.CADASTRO, PortalService.hash("123456"), agora,
					agora.plus(PortalService.VALIDADE_CODIGO))));

		PortalService.Entrada entrada = portal.criarConta(EMAIL, "123 456", "senha-forte-1", "Carla Dias", "10.0.0.1",
				"App · iPhone", true);

		var conta = ArgumentCaptor.forClass(ContaPortal.class);
		verify(contas).save(conta.capture());
		assertThat(conta.getValue().isCadastroDireto()).isTrue();
		var acesso = ArgumentCaptor.forClass(AcessoPortal.class);
		verify(acessos).save(acesso.capture());
		assertThat(acesso.getValue().isPeloApp()).isTrue();
		assertThat(entrada.pessoa().lider()).isTrue();
		assertThat(entrada.pessoa().faixa()).isNull();
		assertThat(entrada.token()).isNotBlank();
	}

	@Test
	void comODiagnosticoLigadoAContaDoSiteNaoNasceSemEle() {
		Instant agora = relogio.instant();
		when(codigos.findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(EMAIL, FinalidadeCodigo.CADASTRO))
			.thenReturn(Optional.of(new CodigoPortal(EMAIL, FinalidadeCodigo.CADASTRO, PortalService.hash("123456"), agora,
					agora.plus(PortalService.VALIDADE_CODIGO))));

		assertThatThrownBy(() -> portal(true).criarConta(EMAIL, "123456", "senha-forte-1", "Carla Dias", "10.0.0.1", "Chrome"))
			.isInstanceOf(RegraNegocioException.class);
		verify(contas, never()).save(any());
	}

	@Test
	void comOCabecalhoDoAppSoOTokenDoCabecalhoVale() {
		var request = new MockHttpServletRequest();
		request.setCookies(new Cookie(CookiePortal.NOME, "do-cookie"));
		request.addHeader("Authorization", "Bearer do-app");

		assertThat(CookiePortal.ler(request)).isEqualTo("do-app");
		assertThat(CookiePortal.peloApp(request)).isTrue();
	}

	@Test
	void semOCabecalhoContinuaOCookie() {
		var request = new MockHttpServletRequest();
		request.setCookies(new Cookie(CookiePortal.NOME, "do-cookie"));

		assertThat(CookiePortal.ler(request)).isEqualTo("do-cookie");
		assertThat(CookiePortal.peloApp(request)).isFalse();
	}

	@Test
	void oTokenNovoDoAppVaiNoCabecalhoENaoEmCookie() {
		var request = new MockHttpServletRequest();
		request.addHeader("Authorization", "Bearer antigo");
		var response = new MockHttpServletResponse();

		CookiePortal.gravar(request, response, "novo");

		assertThat(response.getHeader(CookiePortal.CABECALHO_DO_APP)).isEqualTo("novo");
		assertThat(response.getHeader("Set-Cookie")).isNull();
	}

}
