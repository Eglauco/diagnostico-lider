package br.com.diagnosticolider.loja;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * O ranking e a Loja no Desenvolvimento do painel do administrador (todos os líderes juntos, desde 20/12/2026) e na
 * Loja do painel. O ranking é um só, de todos os líderes: aqui cada um aparece na posição que tem nele. lider: o id do
 * líder no Desenvolvimento (o do convite; nos sem empresa, o número com o sinal trocado). O Portal do Gestor não vê
 * nada disso desde 19/12/2026.
 */
@RestController
class RankingEStoreController {

	private final AcompanhamentoDosLideres acompanhamento;

	RankingEStoreController(AcompanhamentoDosLideres acompanhamento) {
		this.acompanhamento = acompanhamento;
	}

	// ------------------------------------------------------------------ painel do administrador

	/** O ranking no Desenvolvimento do painel: todos os que fizeram o diagnóstico, com a empresa de onde cada um veio. */
	@GetMapping("/api/admin/todos/desenvolvimento/ranking")
	LojaDtos.RankingDoGrupo rankingDeTodos(@RequestParam(required = false) String mes) {
		return acompanhamento.deTodos(mes);
	}

	/** Um líder da lista de todos (o id do Desenvolvimento) no ranking de um mês. */
	@GetMapping("/api/admin/todos/desenvolvimento/ranking/lideres/{lider}")
	LojaDtos.RankingDoLider liderDeTodos(@PathVariable Long lider, @RequestParam(required = false) String mes) {
		return acompanhamento.doLiderDaEmpresa(null, lider, mes);
	}

	@GetMapping("/api/admin/todos/desenvolvimento/store")
	LojaDtos.LojaDaEmpresa lojaDeTodos() {
		return acompanhamento.lojaDaEmpresa(null);
	}

	/** O ranking na Loja do painel: todos os líderes (sem empresa no pedido), uma empresa ou os sem empresa (0). */
	@GetMapping("/api/admin/loja/ranking")
	LojaDtos.RankingDoGrupo rankingDoGrupo(@RequestParam(required = false) Long empresa, @RequestParam(required = false) String mes) {
		return acompanhamento.doGrupo(empresa, mes, true);
	}

	@GetMapping("/api/admin/loja/ranking/contas/{conta}")
	LojaDtos.RankingDoLider rankingDaConta(@PathVariable Long conta, @RequestParam(required = false) String mes) {
		return acompanhamento.daConta(conta, mes);
	}

}
