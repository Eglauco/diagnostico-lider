package br.com.diagnosticolider.portal;

import java.util.List;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.portal.AvisosDoPortal.Adiamento;
import br.com.diagnosticolider.portal.AvisosDoPortal.Contagem;
import br.com.diagnosticolider.portal.AvisosDoPortal.Pagina;
import br.com.diagnosticolider.portal.AvisosDoPortal.Preferencias;

/**
 * O sino do Portal do Líder e as preferências de avisos e e-mails de quem está conectado (nunca de outra
 * pessoa: nada aqui recebe o id da conta). As chamadas que alteram levam o token CSRF.
 */
@RestController
@RequestMapping("/api/portal/avisos")
class AvisosController {

	record Lido(boolean lido) {
	}

	record Adiar(Adiamento para) {
	}

	/** pushSem nulo: quem salvou não conhece o push (o site), e o que estava fica. */
	record NovasPreferencias(boolean resumoSemanal, List<String> sinoSem, List<String> pushSem) {
	}

	private final AvisosDoPortal avisos;

	private final ResumoSemanal resumo;

	AvisosController(AvisosDoPortal avisos, ResumoSemanal resumo) {
		this.avisos = avisos;
		this.resumo = resumo;
	}

	/** Uma página do sino (0: a primeira). naoLidos: só os não lidos. */
	@GetMapping
	Pagina listar(PortalService.Pessoa pessoa, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "false") boolean naoLidos) {
		return avisos.listar(pessoa, pagina, naoLidos);
	}

	/** O número do sino (o portal pergunta de tempos em tempos, com a aba à vista). */
	@GetMapping("/contagem")
	Contagem contagem(PortalService.Pessoa pessoa) {
		return avisos.contagem(pessoa);
	}

	/** Abriu o sino: zera o contador. */
	@PostMapping("/vistos")
	Contagem vistos(PortalService.Pessoa pessoa) {
		return avisos.vistos(pessoa);
	}

	@PostMapping("/{id}/lido")
	Contagem lido(PortalService.Pessoa pessoa, @PathVariable Long id, @RequestBody Lido corpo) {
		return avisos.lido(pessoa, id, corpo.lido());
	}

	@PostMapping("/lidos")
	Contagem todosLidos(PortalService.Pessoa pessoa) {
		return avisos.todosLidos(pessoa);
	}

	@PostMapping("/{id}/remover")
	Contagem remover(PortalService.Pessoa pessoa, @PathVariable Long id) {
		return avisos.remover(pessoa, id);
	}

	@PostMapping("/{id}/restaurar")
	Contagem restaurar(PortalService.Pessoa pessoa, @PathVariable Long id) {
		return avisos.restaurar(pessoa, id);
	}

	@PostMapping("/{id}/adiar")
	Contagem adiar(PortalService.Pessoa pessoa, @PathVariable Long id, @RequestBody Adiar corpo) {
		return avisos.adiar(pessoa, id, corpo.para() == null ? Adiamento.AMANHA : corpo.para());
	}

	@GetMapping("/preferencias")
	Preferencias preferencias(PortalService.Pessoa pessoa) {
		return avisos.preferencias(pessoa);
	}

	@PutMapping("/preferencias")
	Preferencias salvar(PortalService.Pessoa pessoa, @RequestBody NovasPreferencias corpo) {
		return avisos.salvar(pessoa, corpo.resumoSemanal(), corpo.sinoSem(), corpo.pushSem());
	}

	/**
	 * A prévia do e-mail "Sua semana" da própria pessoa, como ele sairia agora (nada é enviado). A página de
	 * preferências mostra numa moldura isolada.
	 */
	@GetMapping(value = "/resumo-semanal", produces = MediaType.TEXT_HTML_VALUE)
	String previa(PortalService.Pessoa pessoa) {
		return resumo.previa(pessoa);
	}

}
