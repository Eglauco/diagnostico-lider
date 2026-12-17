package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * As contas da semana da Minha jornada, as mesmas do front ({@code portal/jornada/contas-da-jornada.ts}): o
 * tempo de estudo de cada dia (as aulas e as avaliações) e as semanas do calendário (de segunda a domingo,
 * em Brasília). O resumo semanal por e-mail e o aviso da semana no sino usam estas contas: mude as duas
 * juntas. A meta da semana, as pausas e as semanas no ritmo saíram em 15/12/2026.
 */
final class SemanasDoLider {

	/** Até 3 anos, contando hoje (como o histórico da Minha jornada). */
	private static final int DIAS_NO_MAXIMO = JornadaDoLider.DIAS;

	private SemanasDoLider() {
	}

	/** k: 0 é esta semana, 1 a passada… */
	record Semana(int k, LocalDate segunda, LocalDate domingo, double minutos) {

		/** Os minutos como a tela mostra (29,6 aparecem como 30). */
		int minutosRedondos() {
			return (int) Math.round(minutos);
		}

	}

	/** As semanas da mais antiga para esta (a última da lista). */
	record Ritmo(LocalDate hoje, List<Semana> semanas) {

		Semana atual() {
			return semanas.getLast();
		}

		/** A semana que acabou no domingo (vazia na primeira semana da conta). */
		Optional<Semana> passada() {
			return semanas.size() < 2 ? Optional.empty() : Optional.of(semanas.get(semanas.size() - 2));
		}

	}

	/** As semanas a partir da Minha jornada do servidor. */
	static Ritmo de(JornadaDoLider.Jornada j) {
		double[] dias = minutosPorDia(j);
		LocalDate hoje = j.hoje();
		int w = diaDaSemana(hoje);
		int quantas = Math.max(1, (dias.length - 1 - w + 6) / 7 + 1);
		List<Semana> semanas = new ArrayList<>(quantas);
		for (int k = quantas - 1; k >= 0; k--) {
			int daSegunda = w + 7 * k;
			double minutos = 0;
			for (int a = Math.max(0, daSegunda - 6); a <= daSegunda; a++) {
				minutos += a < dias.length ? dias[a] : 0;
			}
			LocalDate segunda = hoje.minusDays(daSegunda);
			semanas.add(new Semana(k, segunda, segunda.plusDays(6), minutos));
		}
		return new Ritmo(hoje, List.copyOf(semanas));
	}

	/**
	 * Os minutos de estudo de cada dia, do de hoje (índice 0) para trás: as aulas e as avaliações, desde a
	 * conta (ou da primeira atividade, se veio antes), até 3 anos.
	 */
	static double[] minutosPorDia(JornadaDoLider.Jornada j) {
		int maisAntigo = j.desde() == null ? 0 : diasAtras(j.desde(), j.hoje());
		for (int[] h : j.horas()) {
			maisAntigo = Math.max(maisAntigo, h[0]);
		}
		for (JornadaDoLider.Nota n : j.notas()) {
			maisAntigo = Math.max(maisAntigo, diasAtras(n.em(), j.hoje()));
		}
		double[] dias = new double[Math.min(DIAS_NO_MAXIMO, Math.max(0, maisAntigo) + 1)];
		for (int[] h : j.horas()) {
			if (h[0] >= 0 && h[0] < dias.length && h[2] > 0) {
				dias[h[0]] += h[2] / 60.0;
			}
		}
		for (JornadaDoLider.Nota n : j.notas()) {
			int atras = diasAtras(n.em(), j.hoje());
			if (atras >= 0 && atras < dias.length) {
				dias[atras] += Math.max(0, n.segundos()) / 60.0;
			}
		}
		return dias;
	}

	/** 0: segunda … 6: domingo. */
	static int diaDaSemana(LocalDate dia) {
		return dia.getDayOfWeek().getValue() - 1;
	}

	static int diasAtras(Instant instante, LocalDate hoje) {
		return (int) ChronoUnit.DAYS.between(instante.atZone(Datas.FUSO).toLocalDate(), hoje);
	}

}
