package br.com.diagnosticolider.comunidade;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.compartilhado.MundoDoPainel;
import br.com.diagnosticolider.comunidade.NumerosDaComunidade.ComunidadeDeTodos;

/**
 * Os líderes na comunidade, no Desenvolvimento do painel do administrador (todos juntos, desde 20/12/2026). Só números
 * do mês, a partir de 5. Nenhuma empresa vê a comunidade.
 */
@RestController
class ComunidadeNoDesenvolvimentoController {

	private final NumerosDaComunidade numeros;

	ComunidadeNoDesenvolvimentoController(NumerosDaComunidade numeros) {
		this.numeros = numeros;
	}

	/** Todos os líderes na comunidade (o Desenvolvimento do painel): só números do mês, a partir de 5. */
	@GetMapping("/api/admin/todos/desenvolvimento/comunidade")
	ComunidadeDeTodos deTodos() {
		return numeros.deTodos(MundoDoPainel.teste());
	}

}
