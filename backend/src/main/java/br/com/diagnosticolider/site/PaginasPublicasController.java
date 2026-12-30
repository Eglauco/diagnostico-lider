package br.com.diagnosticolider.site;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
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

import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import jakarta.servlet.http.HttpServletRequest;

/**
 * O começo do endereço. O site (a página inicial, a política de privacidade, os Termos de uso e o suporte) mora na hospedagem: quem abre
 * o endereço do sistema sem dizer a página vai para o portal, e quem procura uma das outras aqui, como o app já instalado, vai para a do
 * site. Em desenvolvimento e enquanto o endereço do site apontar para este servidor, elas saem daqui, prontas do build do Angular
 * (EnderecosPublicos).
 *
 * <p>Também saem daqui o robots.txt e o sitemap.xml do sistema. O que os buscadores não podem guardar está em SpaWebConfig. A única página
 * do sistema que eles conhecem é a do diagnóstico individual: com ele desligado, não há mapa para dar.
 */
@Controller
class PaginasPublicasController {

	private static final String INICIO = "/";

	private static final String PRIVACIDADE = "/privacidade";

	private static final String TERMOS = "/termos";

	private static final String SUPORTE = "/suporte";

	private static final String PORTAL = "/portal-lider";

	/** As páginas do sistema que o Google deve conhecer. As do site estão no sitemap dele (scripts/site/montar.mjs). */
	private static final List<String> DO_SISTEMA = List.of("/diagnostico");

	private final EnderecosPublicos enderecos;

	private final DiagnosticoIndividual individual;

	/** Os arquivos do jar não mudam enquanto o servidor roda: cada página é lida uma vez. */
	private final Map<String, Pagina> prontas = new ConcurrentHashMap<>();

	private record Pagina(String html, String etag) {
	}

	PaginasPublicasController(EnderecosPublicos enderecos, DiagnosticoIndividual individual) {
		this.enderecos = enderecos;
		this.individual = individual;
	}

	@GetMapping(INICIO)
	ResponseEntity<String> inicio(@RequestParam(required = false) String passo, HttpServletRequest pedido) {
		if (passo != null) {
			// Até 24/12/2026 o diagnóstico ficava aqui: quem voltar por um endereço antigo continua de onde parou.
			return irPara(individual.ligado()
					? UriComponentsBuilder.fromPath("/diagnostico").queryParam("passo", "{passo}").encode().build(passo) : URI.create(PORTAL));
		}
		return enderecos.entregaOSite(pedido.getServerName()) ? pagina("static/index.html") : irPara(URI.create(PORTAL));
	}

	@GetMapping(PRIVACIDADE)
	ResponseEntity<String> privacidade(HttpServletRequest pedido) {
		return doSite(PRIVACIDADE, pedido);
	}

	@GetMapping(TERMOS)
	ResponseEntity<String> termos(HttpServletRequest pedido) {
		return doSite(TERMOS, pedido);
	}

	/** A página aberta, para quem não tem conta ou não consegue entrar. O Suporte ao vivo fica no portal e no app. */
	@GetMapping(SUPORTE)
	ResponseEntity<String> suporte(HttpServletRequest pedido) {
		return doSite(SUPORTE, pedido);
	}

	private ResponseEntity<String> doSite(String endereco, HttpServletRequest pedido) {
		return enderecos.entregaOSite(pedido.getServerName()) ? pagina("static" + endereco + "/index.html")
				: irPara(URI.create(enderecos.doSite() + endereco));
	}

	@GetMapping("/robots.txt")
	ResponseEntity<String> robots() {
		return ResponseEntity.ok()
			.contentType(new MediaType(MediaType.TEXT_PLAIN, StandardCharsets.UTF_8))
			.body(robots(enderecos.doSistema(), individual.ligado()));
	}

	@GetMapping("/sitemap.xml")
	ResponseEntity<String> sitemap() {
		if (!individual.ligado()) {
			return ResponseEntity.notFound().build();
		}
		return ResponseEntity.ok().contentType(MediaType.APPLICATION_XML).body(sitemap(enderecos.doSistema()));
	}

	/** 302: o navegador não guarda, e os endereços podem mudar de lugar outra vez. */
	private static ResponseEntity<String> irPara(URI onde) {
		return ResponseEntity.status(HttpStatus.FOUND).location(onde).build();
	}

	/** 404 em desenvolvimento, quando quem serve o site é o "ng serve". */
	private ResponseEntity<String> pagina(String arquivo) {
		Resource html = new ClassPathResource(arquivo);
		if (!html.exists()) {
			return ResponseEntity.notFound().build();
		}
		Pagina pronta = prontas.computeIfAbsent(arquivo, a -> ler(html));
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noCache())
			.eTag(pronta.etag())
			.contentType(new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8))
			.body(pronta.html());
	}

	private static Pagina ler(Resource arquivo) {
		try {
			String html = arquivo.getContentAsString(StandardCharsets.UTF_8);
			// ETag fraco: com o forte, o Tomcat manda a página sem comprimir.
			return new Pagina(html, "W/\"" + DigestUtils.md5DigestAsHex(html.getBytes(StandardCharsets.UTF_8)) + "\"");
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** Tudo aberto: o que não pode aparecer na busca leva "noindex", e o buscador só vê isso se puder abrir o endereço. */
	static String robots(String endereco, boolean comMapa) {
		return "User-agent: *\nAllow: /\n" + (comMapa ? "\nSitemap: " + endereco + "/sitemap.xml\n" : "");
	}

	static String sitemap(String endereco) {
		var sb = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
		DO_SISTEMA.forEach(caminho -> sb.append("  <url><loc>").append(endereco).append(caminho).append("</loc></url>\n"));
		return sb.append("</urlset>\n").toString();
	}

}
