package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * As contas da semana da Minha jornada, as mesmas do front ({@code portal/jornada/contas-da-jornada.ts}): o
 * tempo de estudo de cada dia (as aulas e as avaliações), as semanas do calendário (de segunda a domingo,
 * em Brasília) com a meta que valia em cada uma, as pausas declaradas e as semanas no ritmo, que nunca
 * zeram (a semana abaixo da meta só não soma). O resumo semanal por e-mail e os marcos do sino usam estas
 * contas: mude as duas juntas.
 */
final class SemanasDoLider {

	/** Sem meta escolhida, vale esta: 30 minutos por semana. */
	static final int META_PADRAO = 30;

	/** Os marcos das semanas no ritmo: um mês, um trimestre, um semestre, um ano, dois anos. */
	static final List<Integer> MARCOS = List.of(4, 12, 26, 52, 104);

	/** Até 3 anos, contando hoje (como o histórico da Minha jornada). */
	private static final int DIAS_NO_MAXIMO = JornadaDoLider.DIAS;

	private SemanasDoLider() {
	}

	enum Situacao {
		NO_RITMO, ABAIXO, PAUSA, EM_CURSO
	}

	/** Uma meta escolhida: vale da semana da segunda-feira {@code desde} (AAAA-MM-DD) em diante. */
	@JsonIgnoreProperties(ignoreUnknown = true)
	record Meta(String desde, int minutos) {
	}

	/** Uma pausa declarada (férias, licença): de um dia a outro, AAAA-MM-DD. */
	@JsonIgnoreProperties(ignoreUnknown = true)
	record Pausa(String de, String ate) {
	}

	/** k: 0 é esta semana, 1 a passada… */
	record Semana(int k, LocalDate segunda, LocalDate domingo, double minutos, int meta, Situacao situacao) {

		/** Os minutos como a tela mostra (29,6 aparecem como 30). */
		int minutosRedondos() {
			return (int) Math.round(minutos);
		}

	}

	/** noRitmo nunca zera; contadas: as semanas que terminaram e contam (sem as de pausa). */
	record Constancia(int noRitmo, int contadas, Integer proximoMarco, Integer ultimoMarco) {
	}

	/** As semanas da mais antiga para esta (a última da lista). */
	record Ritmo(LocalDate hoje, List<Semana> semanas, Constancia constancia) {

		Semana atual() {
			return semanas.getLast();
		}

		/** A semana que acabou no domingo (vazia na primeira semana da conta). */
		Optional<Semana> passada() {
			return semanas.size() < 2 ? Optional.empty() : Optional.of(semanas.get(semanas.size() - 2));
		}

		/** Quantas semanas no ritmo havia antes da semana passada (para saber se ela cruzou um marco). */
		int noRitmoAntesDaPassada() {
			return constancia.noRitmo() - passada().filter(s -> s.situacao() == Situacao.NO_RITMO).map(s -> 1).orElse(0)
					- (atual().situacao() == Situacao.NO_RITMO ? 1 : 0);
		}

	}

	/**
	 * As contas a partir da Minha jornada do servidor e das escolhas da pessoa (a meta e as pausas que ela
	 * guardou na conta).
	 */
	static Ritmo de(JornadaDoLider.Jornada j, List<Meta> metas, List<Pausa> pausas) {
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
			LocalDate domingo = segunda.plusDays(6);
			int meta = metaDa(metas, segunda);
			Situacao situacao = cumpriu(minutos, meta) ? Situacao.NO_RITMO
					: tocaNaPausa(pausas, segunda, domingo) ? Situacao.PAUSA : k == 0 ? Situacao.EM_CURSO : Situacao.ABAIXO;
			semanas.add(new Semana(k, segunda, domingo, minutos, meta, situacao));
		}
		return new Ritmo(hoje, List.copyOf(semanas), constancia(semanas));
	}

	/** A meta conta pelo que a tela mostra: 29,6 minutos aparecem como 30 e já cumprem a meta de 30. */
	static boolean cumpriu(double minutos, int meta) {
		return Math.round(minutos) >= meta;
	}

	/** A meta que valia na semana desta segunda-feira (a última troca até ela). */
	static int metaDa(List<Meta> metas, LocalDate segunda) {
		int meta = META_PADRAO;
		for (Meta m : metas) {
			LocalDate desde = data(m.desde());
			if (desde != null && !desde.isAfter(segunda) && m.minutos() > 0) {
				meta = m.minutos();
			}
		}
		return meta;
	}

	/** A pausa que cobre este dia (vazia: sem pausa). */
	static Optional<Pausa> pausaDe(List<Pausa> pausas, LocalDate dia) {
		return pausas.stream().filter(p -> toca(p, dia, dia)).findFirst();
	}

	static boolean tocaNaPausa(List<Pausa> pausas, LocalDate de, LocalDate ate) {
		return pausas.stream().anyMatch(p -> toca(p, de, ate));
	}

	private static boolean toca(Pausa p, LocalDate de, LocalDate ate) {
		LocalDate inicio = data(p.de());
		LocalDate fim = data(p.ate());
		return inicio != null && fim != null && !inicio.isAfter(ate) && !fim.isBefore(de);
	}

	static Constancia constancia(List<Semana> semanas) {
		int noRitmo = (int) semanas.stream().filter(s -> s.situacao() == Situacao.NO_RITMO).count();
		int contadas = (int) semanas.stream()
			.filter(s -> s.situacao() == Situacao.NO_RITMO || s.situacao() == Situacao.ABAIXO)
			.count();
		Integer proximo = MARCOS.stream().filter(m -> m > noRitmo).findFirst().orElse(null);
		Integer ultimo = MARCOS.reversed().stream().filter(m -> m <= noRitmo).findFirst().orElse(null);
		return new Constancia(noRitmo, contadas, proximo, ultimo);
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

	/** AAAA-MM-DD; o que não for data fica de fora (null). */
	static LocalDate data(String iso) {
		if (iso == null || iso.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(iso.strip());
		}
		catch (DateTimeParseException e) {
			return null;
		}
	}

}
