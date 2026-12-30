package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.diagnostico.Respondente;
import br.com.diagnosticolider.diagnostico.StatusDiagnostico;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.notificacao.Correio;

/**
 * Quem abre o Portal do Líder no site com o diagnóstico individual ligado (DiagnosticoIndividual; desligado, o cadastro é direto:
 * CadastroDiretoTest): só o Diagnóstico do Líder individual, pelo link geral. O diagnóstico
 * feito pelo link ou pelo convite de uma empresa não manda o código de cadastro nem convida para o portal na tela do
 * resultado. A resposta da tela é a mesma nos dois casos, para não revelar quem fez o quê.
 */
class AcessoPeloDiagnosticoTest {

	private static final String EMAIL = "bruno@exemplo.com";

	private final Clock relogio = Clock.fixed(Instant.parse("2026-12-20T12:00:00Z"), ZoneOffset.UTC);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CodigoPortalRepository codigos = mock(CodigoPortalRepository.class);

	private final DiagnosticoRepository diagnosticos = mock(DiagnosticoRepository.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final Correio correio = mock(Correio.class);

	private PortalService portal;

	@BeforeEach
	void montar() {
		when(correio.ativo()).thenReturn(true);
		when(usuarios.findByEmailIgnoreCase(anyString())).thenReturn(Optional.empty());
		ITemplateEngine templates = mock(ITemplateEngine.class);
		when(templates.process(anyString(), any())).thenReturn("<p>e-mail</p>");
		PasswordEncoder senhas = mock(PasswordEncoder.class);
		portal = new PortalService(contas, codigos, mock(AcessoPortalRepository.class), mock(EstadoPortalRepository.class),
				diagnosticos, new DiagnosticoIndividual(true), usuarios, new ProtecaoPortal(relogio),
				new ProtecaoLogin(relogio), mock(MentoresDoPortal.class), mock(AcessosDosRevisores.class),
				mock(AceitesDosTermos.class), senhas, correio, templates, relogio,
				new AppProperties("https://exemplo.com", null, null, null, null));
	}

	private static Diagnostico concluido(Empresa empresa) {
		Diagnostico d = mock(Diagnostico.class);
		when(d.getStatus()).thenReturn(StatusDiagnostico.CONCLUIDO);
		when(d.getEmpresa()).thenReturn(empresa);
		when(d.getRespondente()).thenReturn(Respondente.de("Bruno Lima", EMAIL, null, null));
		return d;
	}

	@Test
	void oDiagnosticoSoPelaEmpresaNaoMandaOCodigoDeCadastro() {
		when(diagnosticos.concluiuIndividualComEmail(EMAIL)).thenReturn(false);

		portal.pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "10.0.0.1");

		verify(codigos, never()).save(any());
		verify(correio, never()).enviar(any(), any());
	}

	@Test
	void oDiagnosticoIndividualMandaOCodigoDeCadastro() {
		when(diagnosticos.concluiuIndividualComEmail(EMAIL)).thenReturn(true);

		portal.pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "10.0.0.1");

		verify(codigos).save(any());
		verify(correio).enviar(any(), any());
	}

	@Test
	void oGestorDaEmpresaNaoCriaMaisAConta() {
		// Desde 21/12/2026 estar na lista de gestores não abre conta: o Portal do Gestor saiu e o gestor só
		// recebe os e-mails. Sem o diagnóstico individual, a tela responde igual e nada sai.
		when(diagnosticos.concluiuIndividualComEmail(EMAIL)).thenReturn(false);

		portal.pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "10.0.0.1");

		verify(codigos, never()).save(any());
		verify(correio, never()).enviar(any(), any());
	}

	@Test
	void oResultadoDaEmpresaNaoConvidaParaOPortal() {
		UUID id = UUID.randomUUID();
		Diagnostico daEmpresa = concluido(mock(Empresa.class));
		when(diagnosticos.findById(id)).thenReturn(Optional.of(daEmpresa));

		assertThatThrownBy(() -> portal.convite(id)).isInstanceOf(NaoEncontradoException.class);
	}

	@Test
	void oResultadoIndividualConvidaParaOPortal() {
		UUID id = UUID.randomUUID();
		Diagnostico individual = concluido(null);
		when(diagnosticos.findById(id)).thenReturn(Optional.of(individual));

		PortalService.Convite convite = portal.convite(id);

		assertThat(convite.email()).isEqualTo(EMAIL);
		assertThat(convite.nome()).isEqualTo("Bruno Lima");
		assertThat(convite.temConta()).isFalse();
	}

}
