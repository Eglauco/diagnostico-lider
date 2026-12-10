package br.com.diagnosticolider.portal;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.portal.AvisosDoPortal.Descadastro;

/**
 * O descadastro do resumo semanal pelo link do e-mail, sem login (o token aleatório da conta é a chave).
 *
 * <p>
 * O POST atende também o descadastro em um clique dos provedores (RFC 8058: o Gmail e o Yahoo mandam
 * "List-Unsubscribe=One-Click" no corpo). A página do link pede um toque antes de desligar: os filtros de
 * segurança das empresas abrem os links dos e-mails sozinhos, e um GET não pode desligar nada.
 */
@RestController
@RequestMapping("/api/public/avisos/descadastro")
class DescadastroController {

	private final AvisosDoPortal avisos;

	DescadastroController(AvisosDoPortal avisos) {
		this.avisos = avisos;
	}

	/** O que a página mostra (o e-mail mascarado e se o resumo está ligado). Não muda nada. */
	@GetMapping
	Descadastro ver(@RequestParam("t") String token) {
		return avisos.descadastro(token);
	}

	/** Desliga o resumo semanal (o toque na página ou o um clique do provedor). */
	@PostMapping
	Descadastro descadastrar(@RequestParam("t") String token,
			@RequestParam(name = "List-Unsubscribe", required = false) String umClique) {
		return avisos.descadastrar(token, "One-Click".equalsIgnoreCase(umClique == null ? null : umClique.strip()));
	}

	/** Desfaz: liga o resumo de novo. */
	@PostMapping("/desfazer")
	Descadastro desfazer(@RequestParam("t") String token) {
		return avisos.desfazer(token);
	}

	/** "Sim, quero continuar recebendo" (a pergunta do resumo para quem não entra no portal há um tempo). */
	@PostMapping("/continuar")
	Descadastro continuar(@RequestParam("t") String token) {
		return avisos.continuar(token);
	}

}
