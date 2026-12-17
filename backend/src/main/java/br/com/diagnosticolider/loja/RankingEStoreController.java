package br.com.diagnosticolider.loja;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.rh.AcessoRhService;

/**
 * O ranking e a Store na aba Desenvolvimento: o Portal do Gestor (/api/acompanhar, só a empresa que
 * acompanha) e o painel do administrador (/api/admin, qualquer empresa e os líderes sem empresa). Os
 * caminhos depois da empresa são os mesmos nos dois: a tela é a mesma. lider: o id do convite.
 */
@RestController
class RankingEStoreController {

	private final AcompanhamentoDosLideres acompanhamento;

	RankingEStoreController(AcompanhamentoDosLideres acompanhamento) {
		this.acompanhamento = acompanhamento;
	}

	// ------------------------------------------------------------------ Portal do Gestor

	@GetMapping("/api/acompanhar/empresas/{id}/desenvolvimento/ranking")
	LojaDtos.RankingDoGrupo rankingDoGestor(@PathVariable Long id, @RequestParam(required = false) String mes,
			AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		return acompanhamento.doGrupo(id, mes, true);
	}

	@GetMapping("/api/acompanhar/empresas/{id}/desenvolvimento/ranking/lideres/{lider}")
	LojaDtos.RankingDoLider liderDoGestor(@PathVariable Long id, @PathVariable Long lider, @RequestParam(required = false) String mes,
			AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		return acompanhamento.doLiderDaEmpresa(id, lider, mes, true);
	}

	@GetMapping("/api/acompanhar/empresas/{id}/desenvolvimento/store")
	LojaDtos.LojaDaEmpresa lojaDoGestor(@PathVariable Long id, AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		return acompanhamento.lojaDaEmpresa(id, true);
	}

	// ------------------------------------------------------------------ painel do administrador

	@GetMapping("/api/admin/empresas/{id}/desenvolvimento/ranking")
	LojaDtos.RankingDoGrupo rankingDoPainel(@PathVariable Long id, @RequestParam(required = false) String mes) {
		return acompanhamento.doGrupo(id, mes, true);
	}

	@GetMapping("/api/admin/empresas/{id}/desenvolvimento/ranking/lideres/{lider}")
	LojaDtos.RankingDoLider liderDoPainel(@PathVariable Long id, @PathVariable Long lider, @RequestParam(required = false) String mes) {
		return acompanhamento.doLiderDaEmpresa(id, lider, mes, false);
	}

	@GetMapping("/api/admin/empresas/{id}/desenvolvimento/store")
	LojaDtos.LojaDaEmpresa lojaDoPainel(@PathVariable Long id) {
		return acompanhamento.lojaDaEmpresa(id, false);
	}

	/** O ranking de um grupo na Store do painel: empresa = 0 para os líderes sem empresa. */
	@GetMapping("/api/admin/loja/ranking")
	LojaDtos.RankingDoGrupo rankingDoGrupo(@RequestParam(defaultValue = "0") long empresa, @RequestParam(required = false) String mes) {
		return acompanhamento.doGrupo(empresa, mes, true);
	}

	@GetMapping("/api/admin/loja/ranking/contas/{conta}")
	LojaDtos.RankingDoLider rankingDaConta(@PathVariable Long conta, @RequestParam(required = false) String mes) {
		return acompanhamento.daConta(conta, mes);
	}

	private static void conferir(AcessoRhService.Gestor gestor, Long id) {
		if (!gestor.acompanha(id)) {
			throw new NaoEncontradoException("Empresa não encontrada.");
		}
	}

}
