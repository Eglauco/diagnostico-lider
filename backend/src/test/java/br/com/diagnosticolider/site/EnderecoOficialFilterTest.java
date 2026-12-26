package br.com.diagnosticolider.site;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import br.com.diagnosticolider.config.AppProperties;

class EnderecoOficialFilterTest {

	private final EnderecoOficialFilter filtro = filtro("https://exemplo.app/", "");

	@Test
	void comWwwVaiParaOEnderecoOficialNaMesmaPagina() throws Exception {
		var pedido = pedido("GET", "www.exemplo.app", "/diagnostico");
		pedido.setQueryString("passo=3&nome=Ana%20Lima");

		var resposta = passar(pedido);

		assertThat(resposta.getStatus()).isEqualTo(301);
		assertThat(resposta.getHeader("Location")).isEqualTo("https://exemplo.app/diagnostico?passo=3&nome=Ana%20Lima");
		assertThat(resposta.getHeader("Cache-Control")).isEqualTo("public, max-age=3600");
	}

	@Test
	void aPaginaInicialEAsMaiusculasTambem() throws Exception {
		assertThat(passar(pedido("GET", "WWW.Exemplo.App", "/")).getHeader("Location")).isEqualTo("https://exemplo.app/");
		assertThat(passar(pedido("HEAD", "www.exemplo.app", "/privacidade")).getStatus()).isEqualTo(301);
	}

	@ParameterizedTest
	@ValueSource(strings = { "exemplo.app", "antigo.up.railway.app", "healthcheck.railway.app", "localhost", "www.outro.app" })
	void osOutrosEnderecosAbremSemMudarDeLugar(String endereco) throws Exception {
		var resposta = passar(pedido("GET", endereco, "/"));

		assertThat(resposta.getStatus()).isEqualTo(200);
		assertThat(resposta.getHeader("Location")).isNull();
	}

	@Test
	void umEnvioNaoEDesviado() throws Exception {
		assertThat(passar(pedido("POST", "www.exemplo.app", "/api/public/diagnosticos")).getStatus()).isEqualTo(200);
	}

	@Test
	void oCaminhoNuncaLevaParaOutroSite() throws Exception {
		assertThat(passar(pedido("GET", "www.exemplo.app", "//outro.com/pagina")).getHeader("Location"))
			.isEqualTo("https://exemplo.app//outro.com/pagina");
	}

	/** Com o site em outro endereço, o "www." é o dele, e não o do sistema. */
	@Test
	void comOSiteSeparadoOWwwEDoSite() throws Exception {
		var separados = filtro("https://app.exemplo.app", "https://exemplo.app");

		var resposta = new MockHttpServletResponse();
		separados.doFilter(pedido("GET", "www.exemplo.app", "/privacidade"), resposta, new MockFilterChain());
		assertThat(resposta.getHeader("Location")).isEqualTo("https://exemplo.app/privacidade");

		var doSistema = new MockHttpServletResponse();
		separados.doFilter(pedido("GET", "app.exemplo.app", "/portal-lider"), doSistema, new MockFilterChain());
		assertThat(doSistema.getStatus()).isEqualTo(200);
	}

	private static EnderecoOficialFilter filtro(String sistema, String site) {
		return new EnderecoOficialFilter(new EnderecosPublicos(new AppProperties(sistema, null, null, null, null), site));
	}

	private MockHttpServletResponse passar(MockHttpServletRequest pedido) throws Exception {
		var resposta = new MockHttpServletResponse();
		filtro.doFilter(pedido, resposta, new MockFilterChain());
		return resposta;
	}

	private static MockHttpServletRequest pedido(String metodo, String endereco, String caminho) {
		var pedido = new MockHttpServletRequest(metodo, caminho);
		pedido.setServerName(endereco);
		return pedido;
	}

}
