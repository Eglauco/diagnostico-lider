package br.com.diagnosticolider.site;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;

import br.com.diagnosticolider.config.AppProperties;

class PaginasPublicasControllerTest {

	private static final String SISTEMA = "https://app.exemplo.com";

	private static final String SITE = "https://exemplo.com";

	private final PaginasPublicasController separados = controller(SISTEMA, SITE);

	private final PaginasPublicasController juntos = controller(SISTEMA, "");

	@ParameterizedTest
	@ValueSource(strings = { "app.exemplo.com", "antigo.up.railway.app", "www.exemplo.com" })
	void semDizerAPaginaOEnderecoDoSistemaAbreOPortal(String servidor) {
		assertThat(desvio(separados.inicio(null, pedido(servidor)))).isEqualTo("/portal-lider");
	}

	/** O app instalado abre a política e os Termos pelo endereço da API. */
	@ParameterizedTest
	@ValueSource(strings = { "app.exemplo.com", "antigo.up.railway.app" })
	void aPoliticaOsTermosEOSuporteSaoOsDoSite(String servidor) {
		assertThat(desvio(separados.privacidade(pedido(servidor)))).isEqualTo("https://exemplo.com/privacidade");
		assertThat(desvio(separados.termos(pedido(servidor)))).isEqualTo("https://exemplo.com/termos");
		assertThat(desvio(separados.suporte(pedido(servidor)))).isEqualTo("https://exemplo.com/suporte");
	}

	/** Antes da virada do DNS, ou se ele voltar para cá: um desvio aqui mandaria a página para ela mesma, sem fim. */
	@ParameterizedTest
	@ValueSource(strings = { "exemplo.com", "Exemplo.COM" })
	void peloEnderecoDoSiteAsPaginasSaemDaqui(String servidor) {
		assertThat(separados.inicio(null, pedido(servidor)).getHeaders().getLocation()).isNull();
		assertThat(separados.privacidade(pedido(servidor)).getHeaders().getLocation()).isNull();
		assertThat(separados.termos(pedido(servidor)).getHeaders().getLocation()).isNull();
		assertThat(separados.suporte(pedido(servidor)).getHeaders().getLocation()).isNull();
	}

	@Test
	void semOEnderecoDoSiteAsPaginasSaemDaqui() {
		assertThat(juntos.inicio(null, pedido("localhost")).getHeaders().getLocation()).isNull();
		assertThat(juntos.privacidade(pedido("localhost")).getHeaders().getLocation()).isNull();
	}

	@Test
	void oDiagnosticoQueFicavaNoInicioContinuaDeOndeParou() {
		assertThat(desvio(separados.inicio("3", pedido("app.exemplo.com")))).isEqualTo("/diagnostico?passo=3");
		assertThat(desvio(separados.inicio("3", pedido("exemplo.com")))).isEqualTo("/diagnostico?passo=3");
		assertThat(desvio(juntos.inicio("a b&c", pedido("localhost")))).isEqualTo("/diagnostico?passo=a%20b%26c");
	}

	@Test
	void aBarraNoFimDosEnderecosNaoDobra() {
		var comBarra = controller(SISTEMA + "/", SITE + "/");

		assertThat(comBarra.sitemap().getBody()).isEqualTo(separados.sitemap().getBody());
		assertThat(comBarra.robots().getBody()).isEqualTo(separados.robots().getBody());
		assertThat(desvio(comBarra.privacidade(pedido("app.exemplo.com")))).isEqualTo("https://exemplo.com/privacidade");
	}

	@Test
	void osBuscadoresRecebemOMapaDoSistema() {
		assertThat(separados.robots().getBody()).contains("Allow: /").contains("Sitemap: https://app.exemplo.com/sitemap.xml");
		assertThat(separados.sitemap().getBody()).contains("<loc>https://app.exemplo.com/diagnostico</loc>").doesNotContain("privacidade");
	}

	private static PaginasPublicasController controller(String sistema, String site) {
		return new PaginasPublicasController(new EnderecosPublicos(new AppProperties(sistema, null, null, null, null), site));
	}

	private static MockHttpServletRequest pedido(String servidor) {
		var pedido = new MockHttpServletRequest("GET", "/");
		pedido.setServerName(servidor);
		return pedido;
	}

	private static String desvio(ResponseEntity<String> resposta) {
		assertThat(resposta.getStatusCode().value()).isEqualTo(302);
		return resposta.getHeaders().getLocation().toString();
	}

}
