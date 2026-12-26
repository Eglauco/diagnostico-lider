package br.com.diagnosticolider.site;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.config.AppProperties;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class PaginasPublicasControllerTest {

	private static final String SITE = "https://exemplo.app";

	private final PaginasPublicasController controller = new PaginasPublicasController(
			new AppProperties(SITE, null, null, null, null));

	@Test
	void asTagsEntramLogoDepoisDoTituloDaPagina() {
		String html = "<html><head><title>Início</title><style>a{}</style></head><body><svg><title>Curva</title></svg></body></html>";

		assertThat(PaginasPublicasController.comTags(html, "<meta x>"))
			.isEqualTo("<html><head><title>Início</title><meta x><style>a{}</style></head><body><svg><title>Curva</title></svg></body></html>");
	}

	@Test
	void oEnderecoOficialEAPreviaLevamODominioDoSite() {
		assertThat(PaginasPublicasController.tagsDoEndereco(SITE, "/privacidade"))
			.contains("<link rel=\"canonical\" href=\"https://exemplo.app/privacidade\">")
			.contains("<meta property=\"og:url\" content=\"https://exemplo.app/privacidade\">")
			.contains("<meta property=\"og:image\" content=\"https://exemplo.app/inicio/previa-1.jpg\">")
			.contains("<meta name=\"twitter:card\" content=\"summary_large_image\">");
	}

	@Test
	void osDadosDoSiteSaoUmJsonDeUmaLinha() {
		String dados = PaginasPublicasController.dadosDoSite(SITE);
		String json = dados.substring(dados.indexOf('>') + 1, dados.indexOf("</script>"));

		assertThat(json).doesNotContain("\n");
		JsonNode grafo = JsonMapper.shared().readTree(json).get("@graph");
		assertThat(grafo.get(0).get("name").asString()).isEqualTo("Liderança Adulta");
		assertThat(grafo.get(0).get("publisher").get("@id").asString()).isEqualTo(grafo.get(1).get("@id").asString());
		assertThat(grafo.get(1).get("logo").asString()).isEqualTo("https://exemplo.app/icones/icone-512.png");
	}

	@Test
	void oDiagnosticoQueFicavaNoInicioContinuaDeOndeParou() {
		var resposta = controller.inicio("3");

		assertThat(resposta.getStatusCode().value()).isEqualTo(302);
		assertThat(resposta.getHeaders().getLocation()).hasToString("/diagnostico?passo=3");
		assertThat(controller.inicio("a b&c").getHeaders().getLocation()).hasToString("/diagnostico?passo=a%20b%26c");
	}

	@Test
	void aBarraNoFimDoEnderecoPublicoNaoDobra() {
		var comBarra = new PaginasPublicasController(new AppProperties(SITE + "/", null, null, null, null));

		assertThat(comBarra.sitemap().getBody()).isEqualTo(controller.sitemap().getBody());
		assertThat(comBarra.robots().getBody()).isEqualTo(controller.robots().getBody());
	}

	@Test
	void osBuscadoresRecebemOMapaDoSite() {
		assertThat(PaginasPublicasController.robots(SITE)).contains("Allow: /").contains("Sitemap: https://exemplo.app/sitemap.xml");
		assertThat(PaginasPublicasController.sitemap(SITE)).contains("<loc>https://exemplo.app/</loc>")
			.contains("<loc>https://exemplo.app/diagnostico</loc>")
			.contains("<loc>https://exemplo.app/privacidade</loc>");
	}

}
