package br.com.diagnosticolider.comunidade;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.comunidade.NumerosDaComunidade.ComunidadeDaEmpresa;

/**
 * Os líderes na comunidade, no Desenvolvimento do painel do administrador (todos juntos, desde 20/12/2026). Só números
 * do mês, a partir de 5. O Portal do Gestor não vê mais nada da comunidade.
 */
@RestController
class ComunidadeNoDesenvolvimentoController {

	private final NumerosDaComunidade numeros;

	ComunidadeNoDesenvolvimentoController(NumerosDaComunidade numeros) {
		this.numeros = numeros;
	}

	/** Todos os líderes na comunidade (o Desenvolvimento do painel): só números do mês, a partir de 5. */
	@GetMapping("/api/admin/todos/desenvolvimento/comunidade")
	ComunidadeDaEmpresa deTodos() {
		return numeros.deTodos();
	}

}
