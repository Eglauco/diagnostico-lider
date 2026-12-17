package br.com.diagnosticolider.conteudos;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.portal.PortalService;

/** O catálogo no Portal do Líder (só para quem entrou) e os arquivos quando estão no disco local. */
@RestController
class CatalogoController {

	private final CatalogoService catalogo;

	CatalogoController(CatalogoService catalogo) {
		this.catalogo = catalogo;
	}

	/** As capas do mosaico da entrada do Portal do Líder, antes do login: só imagens, do bucket. */
	@GetMapping("/api/public/portal/capas")
	CatalogoService.CapasDaEntrada capas() {
		return catalogo.capasDaEntrada();
	}

	@GetMapping("/api/portal/catalogo")
	ConteudoDtos.CatalogoDoPortal catalogo(PortalService.Pessoa pessoa) {
		return catalogo.catalogo();
	}

	/** A busca do campo "Sobre qual conteúdo" do Escrever da comunidade, enquanto a pessoa digita: até 8 conteúdos. */
	@GetMapping("/api/portal/conteudos/busca")
	List<CatalogoService.ConteudoAchado> busca(PortalService.Pessoa pessoa, @RequestParam(defaultValue = "") String q) {
		return catalogo.buscar(q, 8);
	}

}
