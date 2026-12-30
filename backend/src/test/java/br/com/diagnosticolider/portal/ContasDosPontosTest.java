package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.portal.ContasDosPontos.AulaDoCatalogo;
import br.com.diagnosticolider.portal.ContasDosPontos.ConteudoDoCatalogo;
import br.com.diagnosticolider.portal.ContasDosPontos.Emitido;
import br.com.diagnosticolider.portal.ContasDosPontos.Entrada;
import br.com.diagnosticolider.portal.ContasDosPontos.Lancamento;
import br.com.diagnosticolider.portal.ContasDosPontos.Tempo;
import br.com.diagnosticolider.portal.ContasDosPontos.Tipo;

/** Os pontos do ranking: o que vale, quanto, quando e o que não conta. */
class ContasDosPontosTest {

	/** Sábado, 12 de dezembro de 2026, 12h em Brasília. */
	private static final Instant AGORA = Instant.parse("2026-12-12T15:00:00Z");

	private static final LocalDate HOJE = LocalDate.of(2026, 12, 12);

	private static final ConteudoDoCatalogo FEEDBACK = new ConteudoDoCatalogo("feedback", "Feedback que desenvolve", true,
			List.of(new AulaDoCatalogo("a1", "Por que feedback", 600), new AulaDoCatalogo("a2", "O roteiro", 600),
					new AulaDoCatalogo("a3", "Na prática", 300)));

	private static final ConteudoDoCatalogo CONVERSAS = new ConteudoDoCatalogo("conversas", "Conversas difíceis", true,
			IntStream.rangeClosed(1, 12).mapToObj(i -> new AulaDoCatalogo("a" + (100 + i), "Aula " + i, 60)).toList());

	private static final Map<String, ConteudoDoCatalogo> CATALOGO = Map.of("feedback", FEEDBACK, "conversas", CONVERSAS,
			"delegar", new ConteudoDoCatalogo("delegar", "Delegar sem largar", true, List.of(new AulaDoCatalogo("a50", "Única", 1_000))));

	@Test
	void aAulaContaQuandoOTempoDelaPassaDe90PorCentoEReverNaoContaDeNovo() {
		List<Tempo> tempos = List.of(new Tempo(Instant.parse("2026-12-02T13:00:00Z"), "feedback", "a1", 300),
				new Tempo(Instant.parse("2026-12-02T14:00:00Z"), "feedback", "a1", 250),
				// revendo a aula no dia seguinte
				new Tempo(Instant.parse("2026-12-03T13:00:00Z"), "feedback", "a1", 600),
				// 500 de 600: ainda não chegou a 90%
				new Tempo(Instant.parse("2026-12-03T14:00:00Z"), "feedback", "a2", 500),
				// o tempo de antes de o player dizer a aula não vira aula
				new Tempo(Instant.parse("2026-12-03T15:00:00Z"), "feedback", "", 1_000));

		List<Lancamento> novos = ContasDosPontos.novos(entrada(tempos, Map.of(), List.of(), List.of()), Set.of(), Map.of());

		assertThat(novos).extracting(Lancamento::tipo, Lancamento::referencia, Lancamento::pontos, Lancamento::em, Lancamento::titulo,
				Lancamento::detalhe, Lancamento::numero, Lancamento::de)
			.containsExactly(tuple(Tipo.AULA, "feedback/a1", 5, Instant.parse("2026-12-02T14:00:00Z"), "Feedback que desenvolve",
					"Por que feedback", 1, 3));
	}

	@Test
	void sóDezAulasPorDiaValemPontosContandoAsJáRegistradas() {
		List<Tempo> tempos = new ArrayList<>();
		for (int i = 0; i < 12; i++) {
			tempos.add(new Tempo(Instant.parse("2026-12-05T10:00:00Z").plusSeconds(3_600L * i), "conversas", "a" + (101 + i), 60));
		}
		Entrada e = entrada(tempos, Map.of(), List.of(), List.of());

		assertThat(ContasDosPontos.novos(e, Set.of(), Map.of())).hasSize(10)
			.extracting(Lancamento::referencia)
			.startsWith("conversas/a101")
			.endsWith("conversas/a110");
		assertThat(ContasDosPontos.novos(e, Set.of(), Map.of(LocalDate.of(2026, 12, 5), 4))).hasSize(6);
	}

	@Test
	void oConteúdoContaComAMarcaDoPortalEMaisDe90PorCentoAssistidoQuemPulouOVideoNaoLeva() {
		List<Tempo> tempos = List.of(new Tempo(Instant.parse("2026-12-02T13:00:00Z"), "feedback", "a1", 600),
				new Tempo(Instant.parse("2026-12-03T13:00:00Z"), "feedback", "a2", 600),
				new Tempo(Instant.parse("2026-12-04T13:00:00Z"), "feedback", "a3", 300),
				new Tempo(Instant.parse("2026-12-04T13:00:00Z"), "delegar", "a50", 100));
		Map<String, Long> concluidos = Map.of("feedback", Instant.parse("2026-12-04T13:30:00Z").toEpochMilli(), "delegar",
				Instant.parse("2026-12-04T13:10:00Z").toEpochMilli());

		List<Lancamento> conteudos = ContasDosPontos.novos(entrada(tempos, concluidos, List.of(), List.of()), Set.of(), Map.of())
			.stream()
			.filter(l -> l.tipo() == Tipo.CONTEUDO)
			.toList();

		assertThat(conteudos).extracting(Lancamento::referencia, Lancamento::pontos, Lancamento::em, Lancamento::detalhe)
			.containsExactly(tuple("feedback", 100, Instant.parse("2026-12-04T13:30:00Z"), "Todas as 3 aulas"));
	}

	@Test
	void sóAPrimeiraAprovaçãoDeCadaMóduloContaEANotaNãoMudaOsPontos() {
		List<JornadaDoLider.Nota> notas = List.of(nota(1, 1, "2026-12-06T13:00:00Z", 5), nota(1, 2, "2026-12-07T13:00:00Z", 8),
				nota(1, 3, "2026-12-08T13:00:00Z", 10), nota(2, 1, "2026-12-08T14:00:00Z", 7));

		List<Lancamento> novos = ContasDosPontos.novos(entrada(List.of(), Map.of(), notas, List.of()), Set.of(), Map.of());

		assertThat(novos).extracting(Lancamento::tipo, Lancamento::referencia, Lancamento::pontos, Lancamento::em, Lancamento::detalhe)
			.containsExactly(
					tuple(Tipo.AVALIACAO, "feedback:1", 100, Instant.parse("2026-12-07T13:00:00Z"), "Módulo 1, aprovada na 2ª tentativa"),
					tuple(Tipo.AVALIACAO, "feedback:2", 100, Instant.parse("2026-12-08T14:00:00Z"), "Módulo 2, aprovada na 1ª tentativa"));
	}

	@Test
	void oCertificadoEmitidoVale150EOQueJáContouOuVeioAntesDoRankingNãoEntra() {
		List<Emitido> certificados = List.of(new Emitido("feedback", "Feedback que desenvolve", Instant.parse("2026-12-09T13:00:00Z")),
				new Emitido("conversas", "Conversas difíceis", Instant.parse("2026-11-20T13:00:00Z")),
				new Emitido("delegar", "Delegar sem largar", Instant.parse("2026-12-10T13:00:00Z")));

		List<Lancamento> novos = ContasDosPontos.novos(entrada(List.of(), Map.of(), List.of(), certificados),
				Set.of(ContasDosPontos.chave(Tipo.CERTIFICADO, "delegar")), Map.of());

		assertThat(novos).extracting(Lancamento::tipo, Lancamento::referencia, Lancamento::pontos)
			.containsExactly(tuple(Tipo.CERTIFICADO, "feedback", 150));
	}

	@Test
	void estudarSemConcluirNadaNaoValePontos() {
		// [dias atrás, hora, segundos, aparelho, conteúdo]: 40 min em 2/12, 20 min em 8/12 e 15 min em 10/12, sem aula concluída
		List<int[]> horas = List.of(new int[] { 10, 10, 2_400, 0, 0 }, new int[] { 4, 10, 1_200, 0, 0 }, new int[] { 2, 10, 900, 0, 0 });
		var jornada = new JornadaDoLider.Jornada(HOJE, Instant.parse("2026-11-01T12:00:00Z"), List.of("feedback"), horas, List.of(),
				List.of(), null, List.of(), List.of());

		assertThat(SemanasDoLider.de(jornada).atual().minutosRedondos()).isEqualTo(35);
		assertThat(ContasDosPontos.novos(entrada(List.of(), Map.of(), List.of(), List.of()), Set.of(), Map.of())).isEmpty();
	}

	private static Entrada entrada(List<Tempo> tempos, Map<String, Long> concluidos, List<JornadaDoLider.Nota> notas,
			List<Emitido> certificados) {
		return new Entrada(AGORA, tempos, CATALOGO, concluidos, notas, certificados);
	}

	private static JornadaDoLider.Nota nota(int modulo, int numero, String em, int acertos) {
		return new JornadaDoLider.Nota("feedback", modulo, numero, Instant.parse(em), acertos, 10, 300);
	}

}
