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

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.notificacao.Correio;
import jakarta.servlet.http.Cookie;

/**
 * O app Liderança Adulta (21/12/2026): o cadastro é direto no app, sem o diagnóstico individual, e a conta que nasce
 * lá vale como líder. No site nada muda: sem o diagnóstico, o código de cadastro não sai. O app manda o token no
 * cabeçalho Authorization, e aí o cookie não vale.
 */
class CadastroPeloAppTest {

	private static final String EMAIL = "carla@exemplo.com";

	private final Clock relogio = Clock.fixed(Instant.parse("2026-12-21T12:00:00Z"), ZoneOffset.UTC);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CodigoPortalRepository codigos = mock(CodigoPortalRepository.class);

	private final AcessoPortalRepository acessos = mock(AcessoPortalRepository.class);

	private final DiagnosticoRepository diagnosticos = mock(DiagnosticoRepository.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final Correio correio = mock(Correio.class);

	private PortalService portal;

	@BeforeEach
	void montar() {
		when(correio.ativo()).thenReturn(true);
		when(usuarios.findByEmailIgnoreCase(anyString())).thenReturn(Optional.empty());
		when(diagnosticos.concluiuIndividualComEmail(EMAIL)).thenReturn(false);
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of());
		when(contas.save(any())).thenAnswer(i -> i.getArgument(0));
		ITemplateEngine templates = mock(ITemplateEngine.class);
		when(templates.process(anyString(), any())).thenReturn("<p>e-mail</p>");
		PasswordEncoder senhas = mock(PasswordEncoder.class);
		when(senhas.encode(anyString())).thenReturn("{bcrypt}x");
		portal = new PortalService(contas, codigos, acessos, mock(EstadoPortalRepository.class), diagnosticos, usuarios,
				new ProtecaoPortal(relogio), new ProtecaoLogin(relogio), mock(MentoresDoPortal.class), senhas, correio, templates, relogio,
				new AppProperties("https://exemplo.com", null, null, null, null));
	}

	@Test
	void noAppQualquerEmailRecebeOCodigoDeCadastro() {
		portal.pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "10.0.0.1", true);

		verify(codigos).save(any());
		verify(correio).enviar(any(), any());
	}

	@Test
	void noSiteSemODiagnosticoOCodigoNaoSai() {
		portal.pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "10.0.0.1");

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
		assertThat(conta.getValue().isCadastroPeloApp()).isTrue();
		var acesso = ArgumentCaptor.forClass(AcessoPortal.class);
		verify(acessos).save(acesso.capture());
		assertThat(acesso.getValue().isPeloApp()).isTrue();
		assertThat(entrada.pessoa().lider()).isTrue();
		assertThat(entrada.pessoa().faixa()).isNull();
		assertThat(entrada.token()).isNotBlank();
	}

	@Test
	void noSiteSemODiagnosticoAContaNaoNasce() {
		Instant agora = relogio.instant();
		when(codigos.findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(EMAIL, FinalidadeCodigo.CADASTRO))
			.thenReturn(Optional.of(new CodigoPortal(EMAIL, FinalidadeCodigo.CADASTRO, PortalService.hash("123456"), agora,
					agora.plus(PortalService.VALIDADE_CODIGO))));

		assertThatThrownBy(() -> portal.criarConta(EMAIL, "123456", "senha-forte-1", "Carla Dias", "10.0.0.1", "Chrome"))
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
