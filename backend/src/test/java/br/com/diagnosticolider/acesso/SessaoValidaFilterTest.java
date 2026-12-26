package br.com.diagnosticolider.acesso;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/** A sessão do painel dura 12 horas sem uso, mesmo com a mesa do Suporte aberta perguntando sozinha o tempo todo. */
class SessaoValidaFilterTest {

	private static final Instant CEDO = Instant.parse("2026-12-24T11:00:00Z");

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final Clock relogio = mock(Clock.class);

	private final SessaoValidaFilter filtro = new SessaoValidaFilter(usuarios, relogio);

	private final MockHttpSession sessao = new MockHttpSession();

	@BeforeEach
	void aAnaEntrou() {
		var ana = new Usuario("Ana Souza", "ana@painel.com", "{x}hash", CEDO);
		// O teste não passa pelo banco: o número da Ana é o que o repositório devolver.
		when(usuarios.findById(null)).thenReturn(Optional.of(ana));
		sessao.setMaxInactiveInterval((int) Duration.ofHours(12).toSeconds());
		SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(UsuarioLogado.de(ana), null, null));
		as(Duration.ZERO);
		pedir("POST", "/api/auth/entrar");
	}

	@AfterEach
	void limpar() {
		SecurityContextHolder.clearContext();
	}

	@Test
	void umaAbaEsquecidaSaiDaContaDepoisDeDozeHoras() {
		for (int h = 1; h < 12; h++) {
			as(Duration.ofHours(h));
			pedir("GET", "/api/admin/suporte/mesa");
			pedir("GET", "/api/admin/suporte/ajustes");
			pedir("GET", "/api/admin/suporte/atendimentos/205");
			pedir("GET", "/api/auth/sessao");
			assertThat(sessao.isInvalid()).as("%d horas depois", h).isFalse();
		}
		as(Duration.ofHours(12));
		pedir("GET", "/api/admin/suporte/agora");
		assertThat(sessao.isInvalid()).isTrue();
		assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
	}

	@Test
	void quemUsaOPainelContinuaDentro() {
		as(Duration.ofHours(11));
		pedir("POST", "/api/admin/suporte/atendimentos/205/mensagens");
		as(Duration.ofHours(22));
		pedir("GET", "/api/admin/suporte/mesa");
		assertThat(sessao.isInvalid()).isFalse();
		pedir("GET", "/api/admin/suporte/historico");
		as(Duration.ofHours(33));
		pedir("GET", "/api/admin/suporte/mesa");
		assertThat(sessao.isInvalid()).isFalse();
	}

	@Test
	void quemSoOlhaAMesaMexendoNelaTambemContinua() {
		as(Duration.ofHours(11));
		var pedido = new MockHttpServletRequest("GET", "/api/admin/suporte/mesa");
		pedido.setParameter("ativo", "true");
		passar(pedido);
		as(Duration.ofHours(22));
		pedir("GET", "/api/admin/suporte/mesa");
		assertThat(sessao.isInvalid()).isFalse();
	}

	private void as(Duration depois) {
		when(relogio.millis()).thenReturn(CEDO.plus(depois).toEpochMilli());
	}

	private void pedir(String metodo, String caminho) {
		passar(new MockHttpServletRequest(metodo, caminho));
	}

	private void passar(MockHttpServletRequest pedido) {
		pedido.setSession(sessao);
		try {
			filtro.doFilter(pedido, new MockHttpServletResponse(), new MockFilterChain());
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

}
