package br.com.diagnosticolider.site;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.util.DigestUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.util.UriComponentsBuilder;

import br.com.diagnosticolider.config.AppProperties;

/**
 * As páginas públicas que o build do Angular já entrega em HTML (a inicial e a política de privacidade), para o Google e para
 * abrir na hora no celular. O texto delas, o título e a descrição ficam no front, ao lado de cada página. Aqui entra só o que
 * leva o endereço do site, que o build não conhece: o endereço oficial (canonical) e a prévia do link.
 *
 * <p>Também saem daqui o robots.txt e o sitemap.xml. O que os buscadores não podem guardar está em SpaWebConfig.
 */
@Controller
class PaginasPublicasController {

	/** As páginas que o Google deve conhecer. */
	private static final List<String> NO_SITEMAP = List.of("/", "/diagnostico", "/privacidade");

	/** Uma imagem nova leva um nome novo: o WhatsApp e o LinkedIn guardam a antiga pelo endereço. */
	private static final String PREVIA = "/inicio/previa-1.jpg";

	private final String site;

	/** Os arquivos do jar não mudam enquanto o servidor roda: cada página é montada uma vez. */
	private final Map<String, Pagina> prontas = new ConcurrentHashMap<>();

	private record Pagina(String html, String etag) {
	}

	PaginasPublicasController(AppProperties app) {
		this.site = app.urlPublica().replaceAll("/+$", "");
	}

	@GetMapping("/")
	ResponseEntity<String> inicio(@RequestParam(required = false) String passo) {
		if (passo != null) {
			// Até 24/12/2026 o diagnóstico ficava aqui: quem voltar por um endereço antigo continua de onde parou.
			return ResponseEntity.status(HttpStatus.FOUND)
				.location(UriComponentsBuilder.fromPath("/diagnostico").queryParam("passo", "{passo}").encode().build(passo))
				.build();
		}
		return pagina("static/index.html", tagsDoEndereco(site, "/") + dadosDoSite(site));
	}

	@GetMapping("/privacidade")
	ResponseEntity<String> privacidade() {
		return pagina("static/privacidade/index.html", tagsDoEndereco(site, "/privacidade"));
	}

	@GetMapping("/robots.txt")
	ResponseEntity<String> robots() {
		return ResponseEntity.ok().contentType(new MediaType(MediaType.TEXT_PLAIN, StandardCharsets.UTF_8)).body(robots(site));
	}

	@GetMapping("/sitemap.xml")
	ResponseEntity<String> sitemap() {
		return ResponseEntity.ok().contentType(MediaType.APPLICATION_XML).body(sitemap(site));
	}

	/** 404 em desenvolvimento, quando quem serve o site é o "ng serve". */
	private ResponseEntity<String> pagina(String arquivo, String tags) {
		Resource html = new ClassPathResource(arquivo);
		if (!html.exists()) {
			return ResponseEntity.notFound().build();
		}
		Pagina pronta = prontas.computeIfAbsent(arquivo, a -> montar(html, tags));
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noCache())
			.eTag(pronta.etag())
			.contentType(new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8))
			.body(pronta.html());
	}

	private static Pagina montar(Resource arquivo, String tags) {
		try {
			String html = comTags(arquivo.getContentAsString(StandardCharsets.UTF_8), tags);
			// ETag fraco: com o forte, o Tomcat manda a página sem comprimir.
			return new Pagina(html, "W/\"" + DigestUtils.md5DigestAsHex(html.getBytes(StandardCharsets.UTF_8)) + "\"");
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** Logo depois do título: quem monta a prévia do link lê só o começo da página. */
	static String comTags(String html, String tags) {
		int fimDoTitulo = html.indexOf("</title>") + "</title>".length();
		return html.substring(0, fimDoTitulo) + tags + html.substring(fimDoTitulo);
	}

	static String tagsDoEndereco(String site, String caminho) {
		return """

				  <link rel="canonical" href="%1$s%2$s">
				  <meta property="og:url" content="%1$s%2$s">
				  <meta property="og:image" content="%1$s%3$s">
				  <meta property="og:image:type" content="image/jpeg">
				  <meta property="og:image:width" content="1200">
				  <meta property="og:image:height" content="630">
				  <meta property="og:image:alt" content="Uma sala de reunião à noite. Na cadeira do presidente, um urso de pelúcia, embaixo de uma luminária. O título diz: Liderança Adulta é exigir com respeito.">
				  <meta name="twitter:card" content="summary_large_image">
				""".formatted(site, caminho, PREVIA);
	}

	/** O nome e o logotipo que o Google mostra ao lado dos resultados. */
	static String dadosDoSite(String site) {
		return """
				  <script type="application/ld+json">{"@context":"https://schema.org","@graph":[\
				{"@type":"WebSite","@id":"%1$s/#site","name":"Liderança Adulta","url":"%1$s/","inLanguage":"pt-BR","publisher":{"@id":"%1$s/#organizacao"}},\
				{"@type":"Organization","@id":"%1$s/#organizacao","name":"Liderança Adulta","url":"%1$s/","logo":"%1$s/icones/icone-512.png","email":"contato@liderancaadulta.com.br"}]}</script>
				"""
			.formatted(site);
	}

	/** Tudo aberto: o que não pode aparecer na busca leva "noindex", e o buscador só vê isso se puder abrir o endereço. */
	static String robots(String site) {
		return "User-agent: *\nAllow: /\n\nSitemap: " + site + "/sitemap.xml\n";
	}

	static String sitemap(String site) {
		var sb = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
		NO_SITEMAP.forEach(caminho -> sb.append("  <url><loc>").append(site).append(caminho).append("</loc></url>\n"));
		return sb.append("</urlset>\n").toString();
	}

}
