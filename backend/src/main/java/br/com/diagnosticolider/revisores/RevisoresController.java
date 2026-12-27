package br.com.diagnosticolider.revisores;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.revisores.RevisoresDtos.NoPainel;
import br.com.diagnosticolider.revisores.RevisoresDtos.Senha;

/** A conta dos revisores das lojas no painel do administrador (/api/admin/revisores). */
@RestController
@RequestMapping("/api/admin/revisores")
class RevisoresController {

	private final ContaDosRevisores conta;

	RevisoresController(ContaDosRevisores conta) {
		this.conta = conta;
	}

	@GetMapping
	NoPainel ver() {
		return conta.ver();
	}

	@PostMapping
	NoPainel criar(@RequestBody Senha pedido) {
		return conta.criar(pedido.senha());
	}

	@PutMapping("/senha")
	NoPainel trocarSenha(@RequestBody Senha pedido) {
		return conta.trocarSenha(pedido.senha());
	}

	@PostMapping("/refazer")
	NoPainel refazer() {
		return conta.refazer();
	}

}
