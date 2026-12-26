package br.com.diagnosticolider.revisores;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.revisores.RevisoresDtos.Revisores;
import br.com.diagnosticolider.revisores.RevisoresDtos.Senha;

/** As contas dos revisores das lojas no painel do administrador (/api/admin/revisores). */
@RestController
@RequestMapping("/api/admin/revisores")
class RevisoresController {

	private final ContasDosRevisores contas;

	RevisoresController(ContasDosRevisores contas) {
		this.contas = contas;
	}

	@GetMapping
	Revisores ver() {
		return contas.ver();
	}

	@PostMapping
	Revisores criar(@RequestBody Senha pedido) {
		return contas.criar(pedido.senha());
	}

	@PutMapping("/senha")
	Revisores trocarSenha(@RequestBody Senha pedido) {
		return contas.trocarSenha(pedido.senha());
	}

	@PostMapping("/refazer")
	Revisores refazer() {
		return contas.refazer();
	}

}
