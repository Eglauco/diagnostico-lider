package br.com.diagnosticolider.comunidade;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.comunidade.NumerosDaComunidade.ComunidadeDaEmpresa;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.rh.AcessoRhService;

/**
 * A comunidade da empresa na aba Desenvolvimento: o Portal do Gestor (/api/acompanhar, só a empresa que acompanha) e o
 * painel do administrador (/api/admin, qualquer empresa). O caminho depois da empresa é o mesmo nos dois: a tela é a
 * mesma. Só números do mês, a partir de 5.
 */
@RestController
class ComunidadeNoDesenvolvimentoController {

	private final NumerosDaComunidade numeros;

	ComunidadeNoDesenvolvimentoController(NumerosDaComunidade numeros) {
		this.numeros = numeros;
	}

	@GetMapping("/api/acompanhar/empresas/{id}/desenvolvimento/comunidade")
	ComunidadeDaEmpresa doGestor(@PathVariable Long id, AcessoRhService.Gestor gestor) {
		if (!gestor.acompanha(id)) {
			throw new NaoEncontradoException("Empresa não encontrada.");
		}
		return numeros.daEmpresa(id);
	}

	@GetMapping("/api/admin/empresas/{id}/desenvolvimento/comunidade")
	ComunidadeDaEmpresa doPainel(@PathVariable Long id) {
		return numeros.daEmpresa(id);
	}

}
