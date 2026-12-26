package br.com.diagnosticolider.config;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.util.DigestUtils;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import br.com.diagnosticolider.compartilhado.CascaDoSite;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Serve o build do Angular (copiado para classpath:/static no Dockerfile) e devolve o HTML vazio dele
 * (CascaDoSite) para qualquer endereço do site (/resultado/..., /portal-lider/...), deixando o
 * roteamento com o Angular. O que não existe responde 404 (ApiExceptionHandler).
 *
 * <p>A página inicial, a política de privacidade, os Termos de uso e o suporte são do site, que mora na
 * hospedagem (site/PaginasPublicasController). "/diagnostico" e "/c/{codigo}" saem do PreviaLinkController, com
 * as tags da prévia do link (WhatsApp).
 *
 * <p>Cache: o que tem o resumo do conteúdo no nome (main-3VFMUIPE.js) nunca muda, e o navegador guarda
 * por um ano. O resto ele sempre confere (no-cache), pelo conteúdo (ETag), não pela data. Os arquivos
 * do jar saem todos com a mesma data (1980, build reproduzível): pela data, o servidor respondia "não
 * mudou" depois de um deploy, o navegador ficava com o HTML velho, que pede scripts que já não existem,
 * e a tela abria em branco.
 */
@Configuration(proxyBeanMethods = false)
class SpaWebConfig implements WebMvcConfigurer {

	/** Como começa cada endereço do site, igual ao app.routes.ts do front (o teste confere). */
	static final Set<String> ROTAS_DO_SITE = Set.of("privacidade", "termos", "suporte", "diagnostico", "c", "i", "resultado",
			"p", "telao", "certificado", "excluir-conta", "portal-lider", "administrador");

	/** O que é de uma pessoa, de uma empresa ou da equipe: o buscador pode abrir, mas não guarda. */
	private static final String[] FORA_DA_BUSCA = { "/c/**", "/i/**", "/resultado/**", "/p/**", "/telao/**",
			"/certificado/**", "/portal-lider/**", "/administrador/**", "/api/**" };

	/** Os arquivos do jar não mudam enquanto o servidor roda: cada um é lido uma vez. */
	private final Map<String, String> etags = new ConcurrentHashMap<>();

	@Override
	public void addResourceHandlers(ResourceHandlerRegistry registry) {
		comNomeQueMuda(registry, "/{arquivo:(?:main|chunk|styles)-[\\w-]{8}\\.(?:js|css)}", "classpath:/static/");
		comNomeQueMuda(registry, "/media/{arquivo:.+-[A-Z0-9]{8}\\.\\w+}", "classpath:/static/media/");
		registry.addResourceHandler("/**")
			.addResourceLocations("classpath:/static/")
			.setCacheControl(CacheControl.noCache())
			.setUseLastModified(false)
			.setEtagGenerator(arquivo -> etags.computeIfAbsent(arquivo.getDescription(), d -> etag(arquivo)))
			.resourceChain(true)
			.addResolver(new PathResourceResolver() {
				@Override
				protected Resource getResource(String caminho, Resource local) throws IOException {
					Resource solicitado = local.createRelative(caminho);
					if (solicitado.exists() && solicitado.isReadable()) {
						return solicitado;
					}
					return ehDoSite(caminho) && CascaDoSite.ARQUIVO.exists() ? CascaDoSite.ARQUIVO : null;
				}
			});
	}

	private static void comNomeQueMuda(ResourceHandlerRegistry registry, String endereco, String pasta) {
		registry.addResourceHandler(endereco)
			.addResourceLocations(pasta)
			.setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
			.setUseLastModified(false);
	}

	@Override
	public void addInterceptors(InterceptorRegistry registro) {
		registro.addInterceptor(new HandlerInterceptor() {

			@Override
			public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
				response.setHeader("X-Robots-Tag", "noindex");
				return true;
			}

		}).addPathPatterns(FORA_DA_BUSCA);
	}

	/** Um endereço que o Angular conhece (e não um arquivo que falta, como o script de um deploy antigo). */
	static boolean ehDoSite(String caminho) {
		int barra = caminho.indexOf('/');
		return !caminho.contains(".") && ROTAS_DO_SITE.contains(barra < 0 ? caminho : caminho.substring(0, barra));
	}

	/**
	 * Resumo do conteúdo: muda quando o arquivo muda, e só nesse caso. É um ETag fraco: com o forte, o
	 * Tomcat manda o arquivo sem comprimir.
	 */
	static String etag(Resource arquivo) {
		try (InputStream conteudo = arquivo.getInputStream()) {
			return "W/\"" + DigestUtils.md5DigestAsHex(conteudo) + "\"";
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
