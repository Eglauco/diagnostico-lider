package br.com.diagnosticolider.conteudos;

import java.time.Duration;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.portal.PortalService;
import jakarta.servlet.http.HttpServletRequest;

/** O catálogo no Portal do Líder (só para quem entrou) e os arquivos quando estão no disco local. */
@RestController
class CatalogoController {

	private final CatalogoService catalogo;

	private final ArquivosDoCatalogo arquivos;

	CatalogoController(CatalogoService catalogo, ArquivosDoCatalogo arquivos) {
		this.catalogo = catalogo;
		this.arquivos = arquivos;
	}

	@GetMapping("/api/portal/catalogo")
	ConteudoDtos.CatalogoDoPortal catalogo(PortalService.Pessoa pessoa) {
		return catalogo.catalogo();
	}

	/**
	 * No desenvolvimento (arquivos no disco), o backend serve as imagens e os materiais. Com o bucket,
	 * o navegador baixa direto dele pelo endereço assinado e este caminho não é usado.
	 */
	@GetMapping("/api/public/conteudos/arquivos/**")
	ResponseEntity<byte[]> arquivo(HttpServletRequest request) {
		String caminho = request.getRequestURI().substring(request.getContextPath().length() + ArquivosDoCatalogo.PREFIXO_PUBLICO.length());
		return arquivos.ler(caminho)
			.map(conteudo -> ResponseEntity.ok()
				.contentType(tipo(caminho))
				.cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
				.body(conteudo))
			.orElseGet(() -> ResponseEntity.notFound().build());
	}

	private static MediaType tipo(String caminho) {
		String c = caminho.toLowerCase();
		if (c.endsWith(".jpg")) {
			return MediaType.IMAGE_JPEG;
		}
		if (c.endsWith(".pdf")) {
			return MediaType.APPLICATION_PDF;
		}
		return MediaType.APPLICATION_OCTET_STREAM;
	}

}
