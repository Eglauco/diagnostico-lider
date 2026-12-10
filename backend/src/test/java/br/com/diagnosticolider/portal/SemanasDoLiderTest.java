package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.portal.SemanasDoLider.Meta;
import br.com.diagnosticolider.portal.SemanasDoLider.Pausa;
import br.com.diagnosticolider.portal.SemanasDoLider.Situacao;

/** As contas da semana no servidor: as mesmas regras do front (contas-da-jornada.ts). */
class SemanasDoLiderTest {

	/** Quarta-feira: a semana vai de 7 a 13 de dezembro. */
	private static final LocalDate HOJE = LocalDate.parse("2026-12-09");

	/** A conta nasceu numa segunda-feira, há 23 dias. */
	private static final Instant DESDE = Instant.parse("2026-11-16T12:00:00Z");

	private static int[] hora(int atras, int segundos) {
		return new int[] { atras, 9, segundos, 1, 0 };
	}

	private static JornadaDoLider.Jornada jornada(List<int[]> horas, List<JornadaDoLider.Nota> notas) {
		return new JornadaDoLider.Jornada(HOJE, DESDE, List.of("visibilidade"), horas, List.of(), notas, null, List.of(),
				List.of(), List.of());
	}

	private static final List<int[]> HORAS = List.of(
			// 17/11: 31 min (semana de 16 a 22)
			hora(22, 1_860),
			// 24/11: 29,6 min, que a tela mostra como 30 (semana de 23 a 29)
			hora(15, 1_776),
			// 1/12: 10 min (semana de 30/11 a 6/12)
			hora(8, 600),
			// hoje: 5 min
			hora(0, 300));

	@Test
	void separaAsSemanasDeSegundaADomingoComAMetaPadrao() {
		var ritmo = SemanasDoLider.de(jornada(HORAS, List.of()), List.of(), List.of());

		assertThat(ritmo.semanas()).extracting(SemanasDoLider.Semana::segunda)
			.containsExactly(LocalDate.parse("2026-11-16"), LocalDate.parse("2026-11-23"), LocalDate.parse("2026-11-30"),
					LocalDate.parse("2026-12-07"));
		assertThat(ritmo.semanas()).extracting(SemanasDoLider.Semana::situacao)
			.containsExactly(Situacao.NO_RITMO, Situacao.NO_RITMO, Situacao.ABAIXO, Situacao.EM_CURSO);
		assertThat(ritmo.atual().minutosRedondos()).isEqualTo(5);
		assertThat(ritmo.passada()).get().extracting(SemanasDoLider.Semana::domingo).isEqualTo(LocalDate.parse("2026-12-06"));
		assertThat(ritmo.constancia()).isEqualTo(new SemanasDoLider.Constancia(2, 3, 4, null));
	}

	@Test
	void aSemanaEmPausaNaoContaContraEAContagemNuncaZera() {
		var ritmo = SemanasDoLider.de(jornada(HORAS, List.of()), List.of(), List.of(new Pausa("2026-12-01", "2026-12-03")));

		assertThat(ritmo.passada()).get().extracting(SemanasDoLider.Semana::situacao).isEqualTo(Situacao.PAUSA);
		assertThat(ritmo.constancia().noRitmo()).isEqualTo(2);
		assertThat(ritmo.constancia().contadas()).isEqualTo(2);
		assertThat(SemanasDoLider.pausaDe(List.of(new Pausa("2026-12-08", "2026-12-20")), HOJE)).isPresent();
	}

	@Test
	void cadaTrocaDeMetaValeDaSemanaDelaEmDiante() {
		var ritmo = SemanasDoLider.de(jornada(HORAS, List.of()), List.of(new Meta("2026-11-23", 60), new Meta("2026-12-07", 15)),
				List.of());

		assertThat(ritmo.semanas()).extracting(SemanasDoLider.Semana::meta).containsExactly(30, 60, 60, 15);
		assertThat(ritmo.semanas()).extracting(SemanasDoLider.Semana::situacao)
			.containsExactly(Situacao.NO_RITMO, Situacao.ABAIXO, Situacao.ABAIXO, Situacao.EM_CURSO);
	}

	@Test
	void asAvaliacoesTambemContamComoEstudo() {
		var nota = new JornadaDoLider.Nota("visibilidade", 1, 1, Instant.parse("2026-12-02T13:00:00Z"), 8, 10, 1_200);

		var ritmo = SemanasDoLider.de(jornada(HORAS, List.of(nota)), List.of(), List.of());

		assertThat(ritmo.passada()).get().extracting(SemanasDoLider.Semana::minutosRedondos).isEqualTo(30);
		assertThat(ritmo.passada()).get().extracting(SemanasDoLider.Semana::situacao).isEqualTo(Situacao.NO_RITMO);
		assertThat(ritmo.constancia().noRitmo()).isEqualTo(3);
		assertThat(ritmo.noRitmoAntesDaPassada()).isEqualTo(2);
	}

	@Test
	void contaNovaTemUmaSemanaSo() {
		var nova = new JornadaDoLider.Jornada(HOJE, Instant.parse("2026-12-09T10:00:00Z"), List.of(), List.of(), List.of(),
				List.of(), null, List.of(), List.of(), List.of());

		var ritmo = SemanasDoLider.de(nova, List.of(), List.of());

		assertThat(ritmo.semanas()).hasSize(1);
		assertThat(ritmo.passada()).isEmpty();
		assertThat(ritmo.atual().situacao()).isEqualTo(Situacao.EM_CURSO);
		assertThat(ritmo.constancia()).isEqualTo(new SemanasDoLider.Constancia(0, 0, 4, null));
	}

	@Test
	void datasQueNaoSaoDatasFicamDeFora() {
		assertThat(SemanasDoLider.metaDa(List.of(new Meta("ontem", 60)), LocalDate.parse("2026-12-07"))).isEqualTo(30);
		assertThat(SemanasDoLider.tocaNaPausa(List.of(new Pausa("2026-12-01", "x")), HOJE, HOJE)).isFalse();
	}

}
