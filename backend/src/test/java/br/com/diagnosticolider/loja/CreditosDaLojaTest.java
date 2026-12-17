package br.com.diagnosticolider.loja;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

class CreditosDaLojaTest {

	static final Instant DIA_1 = Instant.parse("2026-12-07T13:00:00Z");

	static final Instant DIA_2 = Instant.parse("2026-12-08T13:00:00Z");

	@Test
	void aulasDoMesmoDiaViramUmaLinhaESomamOsCreditosInteiros() {
		List<ContasDaLoja.Ponto> pontos = List.of(new ContasDaLoja.Ponto("AULA", 5, DIA_1, "Aula 1", null),
				new ContasDaLoja.Ponto("AULA", 5, DIA_1.plusSeconds(600), "Aula 2", null),
				new ContasDaLoja.Ponto("CONTEUDO", 50, DIA_1.plusSeconds(900), "Feedback que transforma", null),
				new ContasDaLoja.Ponto("AULA", 5, DIA_1.plusSeconds(1200), "Aula 3", null),
				new ContasDaLoja.Ponto("AULA", 5, DIA_2, "Aula 4", null));
		List<CreditosDaLoja.Movimento> ganhos = CreditosDaLoja.ganhos(pontos);

		assertThat(ganhos).extracting(CreditosDaLoja.Movimento::titulo).containsExactly("Aulas", "Conteúdo concluído", "Aulas");
		assertThat(ganhos.getFirst().detalhe()).isEqualTo("3 aulas concluídas");
		assertThat(ganhos.getFirst().valor()).isEqualTo(1);
		// Os 70 pontos dão 7 créditos: o extrato nunca tem meio crédito.
		assertThat(ganhos.stream().mapToInt(CreditosDaLoja.Movimento::valor).sum()).isEqualTo(7);
	}

	@Test
	void linhaQueNaoCompletaUmCreditoFicaDeFora() {
		List<CreditosDaLoja.Movimento> ganhos = CreditosDaLoja.ganhos(List.of(new ContasDaLoja.Ponto("AULA", 5, DIA_1, "Aula 1", null)));
		assertThat(ganhos).isEmpty();
	}

	@Test
	void ritmoPorSemanaSoComTresSemanasDeHistorico() {
		Instant agora = DIA_1.plus(Duration.ofDays(10));
		List<CreditosDaLoja.Movimento> recente = List.of(new CreditosDaLoja.Movimento("g1", DIA_1, "ganho", 40, "Aulas", null, null));
		assertThat(CreditosDaLoja.porSemana(recente, agora)).isNull();
		List<CreditosDaLoja.Movimento> antigo = List.of(
				new CreditosDaLoja.Movimento("g1", agora.minus(Duration.ofDays(30)), "ganho", 40, "Aulas", null, null),
				new CreditosDaLoja.Movimento("g2", agora.minus(Duration.ofDays(2)), "ganho", 40, "Aulas", null, null),
				new CreditosDaLoja.Movimento("m1", agora.minus(Duration.ofDays(1)), "troca", -80, "Livro", null, "2401"));
		assertThat(CreditosDaLoja.porSemana(antigo, agora)).isEqualTo(10);
	}

}
