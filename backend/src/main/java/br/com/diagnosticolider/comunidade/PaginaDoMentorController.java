package br.com.diagnosticolider.comunidade;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.comunidade.PerguntasDtos.PaginaDoMentor;
import br.com.diagnosticolider.portal.PortalService;

/** A parte viva da página do mentor (/api/portal/comunidade/mentores/{id}): as dúvidas que ele respondeu e a comunidade. */
@RestController
@RequestMapping("/api/portal/comunidade")
class PaginaDoMentorController {

	private final PaginasDosMentores paginas;

	PaginaDoMentorController(PaginasDosMentores paginas) {
		this.paginas = paginas;
	}

	/** id: o do cadastro do mentor (o mesmo da página /portal-lider/mentores/{id}-{nome}). */
	@GetMapping("/mentores/{id}")
	PaginaDoMentor pagina(@PathVariable String id, PortalService.Pessoa pessoa) {
		return paginas.pagina(pessoa, id);
	}

}
