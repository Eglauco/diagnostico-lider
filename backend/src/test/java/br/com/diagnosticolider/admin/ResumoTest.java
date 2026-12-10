package br.com.diagnosticolider.admin;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.admin.AdminDtos.PontoCurva;
import br.com.diagnosticolider.diagnostico.LinhaResumo;
import br.com.diagnosticolider.diagnostico.StatusDiagnostico;

/** A curva do painel recebe os líderes somados por índice e faixa, sem limite de quantidade. */
class ResumoTest {

	private static List<LinhaResumo> concluidos(int indice, String faixa, int quantos) {
		List<LinhaResumo> linhas = new ArrayList<>();
		for (int i = 0; i < quantos; i++) {
			linhas.add(new LinhaResumo(StatusDiagnostico.CONCLUIDO, faixa, indice));
		}
		return linhas;
	}

	@Test
	void somaOsConcluidosPorIndiceEFaixaEmOrdemDeIndice() {
		List<LinhaResumo> linhas = new ArrayList<>();
		linhas.addAll(concluidos(56, "PLATO", 3));
		linhas.addAll(concluidos(11, "TRAVADA", 2));
		linhas.add(new LinhaResumo(StatusDiagnostico.EM_ANDAMENTO, null, null));

		Resumo resumo = Resumo.de(linhas);

		assertThat(resumo.pontos()).containsExactly(new PontoCurva(11, "TRAVADA", 2), new PontoCurva(56, "PLATO", 3));
		assertThat(resumo.indiceMedio()).isEqualTo(38);
		assertThat(resumo.concluidos()).isEqualTo(5);
	}

	@Test
	void dezMilLideresViramPoucasLinhasSemCorte() {
		List<LinhaResumo> linhas = new ArrayList<>();
		linhas.addAll(concluidos(44, "PLATO", 6000));
		linhas.addAll(concluidos(78, "ASCENSAO", 4000));

		Resumo resumo = Resumo.de(linhas);

		assertThat(resumo.pontos()).containsExactly(new PontoCurva(44, "PLATO", 6000), new PontoCurva(78, "ASCENSAO", 4000));
		assertThat(resumo.pontos().stream().mapToLong(PontoCurva::quantidade).sum()).isEqualTo(10_000);
	}

}
