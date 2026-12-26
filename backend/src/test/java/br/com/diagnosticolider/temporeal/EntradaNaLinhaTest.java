package br.com.diagnosticolider.temporeal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.http.server.ServletServerHttpResponse;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.socket.WebSocketHandler;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.portal.MarcaDaConta;
import br.com.diagnosticolider.portal.PortalService;
import jakarta.servlet.http.Cookie;

/** Quem abre uma linha do tempo real: o app com o acesso dele, o navegador só a partir do portal, e nunca num laço. */
class EntradaNaLinhaTest {

	private static final String TOKEN = "um-acesso";

	private Instant agora = Instant.parse("2026-12-23T15:00:00Z");

	private final Clock relogio = new Clock() {
		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return agora;
		}
	};

	private final PortalService portal = mock(PortalService.class);

	private final Map<String, Object> atributos = new HashMap<>();

	private EntradaNaLinha entrada;

	@BeforeEach
	void montar() {
		when(portal.contaDoAcesso(TOKEN)).thenReturn(Optional.of(7L));
		entrada = new EntradaNaLinha(portal, new AppProperties("https://portal.exemplo.com", null, null, null, null), "http://localhost:4200", relogio);
	}

	/** O status da recusa; 200: a linha pode abrir. */
	private int abrir(MockHttpServletRequest pedido) {
		var resposta = new MockHttpServletResponse();
		boolean abre = entrada.beforeHandshake(new ServletServerHttpRequest(pedido), new ServletServerHttpResponse(resposta),
				mock(WebSocketHandler.class), atributos);
		assertThat(abre).isEqualTo(resposta.getStatus() == 200);
		return resposta.getStatus();
	}

	private static MockHttpServletRequest doNavegador(String origem) {
		var pedido = new MockHttpServletRequest("GET", "/api/portal/tempo-real");
		pedido.setServerName("servidor.exemplo.com");
		pedido.setCookies(new Cookie("ACESSO_PORTAL", TOKEN));
		if (origem != null) {
			pedido.addHeader(HttpHeaders.ORIGIN, origem);
		}
		return pedido;
	}

	private static MockHttpServletRequest doApp(String token) {
		var pedido = new MockHttpServletRequest("GET", "/api/portal/tempo-real");
		pedido.addHeader(HttpHeaders.AUTHORIZATION, "Bearer " + token);
		return pedido;
	}

	@Test
	void oNavegadorSoAbreAPartirDoPortal() {
		assertThat(abrir(doNavegador("https://portal.exemplo.com"))).isEqualTo(200);
		assertThat(abrir(doNavegador("http://localhost:4200"))).isEqualTo(200);
		assertThat(abrir(doNavegador("http://servidor.exemplo.com"))).as("a mesma origem do pedido").isEqualTo(200);
		assertThat(abrir(doNavegador("https://outro-site.exemplo.net"))).isEqualTo(403);
		assertThat(abrir(doNavegador(null))).isEqualTo(403);
	}

	@Test
	void oAppMandaOAcessoNoCabecalhoESemAcessoNaoAbre() {
		assertThat(abrir(doApp(TOKEN))).isEqualTo(200);
		assertThat(atributos).containsEntry(LinhasDoPortal.CONTA, 7L).containsEntry(LinhasDoPortal.TOKEN, TOKEN);
		when(portal.contaDoAcesso("vencido")).thenReturn(Optional.empty());
		assertThat(abrir(doApp("vencido"))).isEqualTo(401);
	}

	@Test
	void aAbaQueMostraOutraContaNaoAbre() {
		MockHttpServletRequest daMesma = doNavegador("https://portal.exemplo.com");
		daMesma.setParameter(EntradaNaLinha.DA_CONTA, MarcaDaConta.de(7));
		assertThat(abrir(daMesma)).isEqualTo(200);
		MockHttpServletRequest deOutra = doNavegador("https://portal.exemplo.com");
		deOutra.setParameter(EntradaNaLinha.DA_CONTA, MarcaDaConta.de(8));
		atributos.clear();
		assertThat(abrir(deOutra)).isEqualTo(412);
		assertThat(atributos).isEmpty();
	}

	@Test
	void umAparelhoNumLacoEsperaUmMinuto() {
		for (int i = 0; i < EntradaNaLinha.ABERTURAS_POR_MINUTO; i++) {
			assertThat(abrir(doApp(TOKEN))).isEqualTo(200);
		}
		assertThat(abrir(doApp(TOKEN))).isEqualTo(429);
		when(portal.contaDoAcesso("de-outra-pessoa")).thenReturn(Optional.of(8L));
		assertThat(abrir(doApp("de-outra-pessoa"))).as("cada pessoa tem a sua conta").isEqualTo(200);
		agora = agora.plus(Duration.ofSeconds(61));
		assertThat(abrir(doApp(TOKEN))).isEqualTo(200);
	}

}
