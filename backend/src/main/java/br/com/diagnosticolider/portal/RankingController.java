package br.com.diagnosticolider.portal;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * O ranking do Portal do Líder (/api/portal/ranking): o mês de quem está conectado (a posição, o Top 10,
 * os pontos e os créditos) e a escolha de mostrar o nome no Top 10. Só da conta conectada.
 */
@RestController
@RequestMapping("/api/portal/ranking")
class RankingController {

	/** Mostrar o nome no ranking (true) ou só as iniciais. */
	record NomeNoRanking(boolean mostrar) {
	}

	private final RankingDoPortal ranking;

	RankingController(RankingDoPortal ranking) {
		this.ranking = ranking;
	}

	@GetMapping
	RankingDoPortal.Ranking doMes(PortalService.Pessoa pessoa) {
		return ranking.doLider(pessoa);
	}

	@PutMapping("/nome")
	ResponseEntity<Void> mostrarNome(@RequestBody NomeNoRanking pedido, PortalService.Pessoa pessoa) {
		ranking.mostrarNome(pessoa, pedido.mostrar());
		return ResponseEntity.noContent().build();
	}

}
