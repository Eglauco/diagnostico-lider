package br.com.diagnosticolider.suporte;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * Quando a equipe atende, no horário de Brasília: a semana, os feriados, os dias diferentes e o que alguém mudou agora ("Fechar por
 * hoje", "Ficar mais uma hora"). O que alguém mudou também conta na espera: a hora a mais é atendimento, e a que fechou não é. Sem banco nem
 * relógio: tudo entra por aqui.
 *
 * @param semana os intervalos de cada dia (sem o dia: fechado)
 * @param dias os dias diferentes, que valem no lugar do dia da semana
 * @param feriado diz se um dia é feriado (sempre falso para quem atende nos feriados)
 * @param fechadoDesde a última vez que alguém fechou antes da hora, até fechadoAte (que pode já ter passado)
 * @param abertoDesde a última vez que alguém abriu fora da hora, até abertoAte
 */
record HorarioDoSuporte(boolean ligado, Map<DayOfWeek, List<Intervalo>> semana, Map<LocalDate, List<Intervalo>> dias,
		Predicate<LocalDate> feriado, Instant fechadoDesde, Instant fechadoAte, Instant abertoDesde, Instant abertoAte) {

	/** De uma hora a outra do mesmo dia, em minutos desde a meia-noite. */
	record Intervalo(int abre, int fecha) {
	}

	/** Um pedaço do dia em que a equipe atende de verdade. */
	private record Trecho(Instant de, Instant ate) {

		boolean existe() {
			return ate.isAfter(de);
		}

		boolean tem(Instant quando) {
			return !de.isAfter(quando) && ate.isAfter(quando);
		}

	}

	/** Um grupo de dias com o mesmo horário, como a tela mostra: "Segunda a sexta", "9h às 18h". */
	record Linha(String dias, String horas) {
	}

	/** Até onde procurar o próximo dia de trabalho. */
	private static final int DIAS_A_FRENTE = 60;

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	/** O espaço que não quebra a linha. */
	private static final char JUNTO = '\u00a0';

	boolean aberto(Instant agora) {
		return ligado && trechos(dia(agora)).stream().anyMatch(t -> t.tem(agora));
	}

	/** Até quando fica aberto, passando da meia-noite se for o caso (nulo: está fechado, ou não fecha nunca). */
	Instant fecha(Instant agora) {
		if (!aberto(agora)) {
			return null;
		}
		Instant fim = agora;
		LocalDate dia = dia(agora);
		for (int i = 0; i <= DIAS_A_FRENTE; i++) {
			Instant ate = fim;
			Instant segue = trechos(dia.plusDays(i)).stream().filter(t -> t.tem(ate)).map(Trecho::ate).findFirst().orElse(null);
			if (segue == null) {
				return fim;
			}
			fim = segue;
			if (fim.isBefore(meiaNoite(dia.plusDays(i + 1)))) {
				return fim;
			}
		}
		return null;
	}

	/** Quando volta a abrir (nulo: está aberto, desligado ou sem nenhum horário nos próximos dois meses). */
	Instant volta(Instant agora) {
		if (!ligado || aberto(agora)) {
			return null;
		}
		for (int i = 0; i <= DIAS_A_FRENTE; i++) {
			for (Trecho t : trechos(dia(agora).plusDays(i))) {
				if (t.de().isAfter(agora)) {
					return t.de();
				}
			}
		}
		return null;
	}

	/** Os intervalos deste dia, em ordem. */
	List<Intervalo> doDia(LocalDate dia) {
		List<Intervalo> v = dias.get(dia);
		if (v == null) {
			v = feriado.test(dia) ? List.of() : semana.getOrDefault(dia.getDayOfWeek(), List.of());
		}
		return v.stream().sorted(Comparator.comparingInt(Intervalo::abre)).toList();
	}

	/** Quanto tempo de expediente passou entre os dois momentos. */
	Duration expediente(Instant de, Instant ate) {
		Duration soma = Duration.ZERO;
		for (LocalDate dia = dia(de); !dia.isAfter(dia(ate)); dia = dia.plusDays(1)) {
			for (Trecho t : trechos(dia)) {
				Trecho dentro = new Trecho(maior(t.de(), de), menor(t.ate(), ate));
				soma = dentro.existe() ? soma.plus(Duration.between(dentro.de(), dentro.ate())) : soma;
			}
		}
		return soma;
	}

	/** A hora em que este tempo de expediente terá passado: 10 minutos pedidos às 17h55 acabam às 9h05 do dia seguinte. */
	Instant depoisDe(Duration quanto, Instant agora) {
		Duration falta = quanto;
		for (int i = 0; i <= DIAS_A_FRENTE; i++) {
			for (Trecho t : trechos(dia(agora).plusDays(i))) {
				Trecho resto = new Trecho(maior(t.de(), agora), t.ate());
				if (!resto.existe()) {
					continue;
				}
				Duration cabe = Duration.between(resto.de(), resto.ate());
				if (cabe.compareTo(falta) >= 0) {
					return resto.de().plus(falta);
				}
				falta = falta.minus(cabe);
			}
		}
		return agora.plus(quanto);
	}

	/**
	 * Quanto a pessoa esperou: só o tempo de expediente. Se nenhum minuto caiu nele (a equipe respondeu fora da hora), vale o do relógio.
	 */
	Duration espera(Instant de, Instant ate) {
		Duration noExpediente = expediente(de, ate);
		return noExpediente.isZero() && ate.isAfter(de) ? Duration.between(de, ate) : noExpediente;
	}

	// ------------------------------------------------------------------ como a tela diz

	/** "Segunda a sexta", "9h às 18h": os dias seguidos com o mesmo horário numa linha só. */
	List<Linha> porExtenso() {
		List<Linha> linhas = new ArrayList<>();
		int de = 1;
		while (de <= 7) {
			List<Intervalo> v = doDiaDaSemana(de);
			int ate = de;
			while (ate < 7 && doDiaDaSemana(ate + 1).equals(v)) {
				ate++;
			}
			if (!v.isEmpty()) {
				String dias = de == ate ? nome(de) : nome(de) + (ate == de + 1 ? " e " : " a ") + nome(ate).toLowerCase(PT_BR);
				linhas.add(new Linha(dias, v.stream().map(i -> hora(i.abre()) + " " + asHoras(i.fecha())).collect(Collectors.joining(" e "))));
			}
			de = ate + 1;
		}
		return linhas;
	}

	/** O quadro que o líder lê: a semana e, para quem fecha nos feriados, a linha deles. O 1º de janeiro diz se eles contam: é feriado todo ano. */
	List<Linha> paraOLider() {
		List<Linha> linhas = new ArrayList<>(porExtenso());
		if (!linhas.isEmpty() && feriado.test(LocalDate.of(2026, 1, 1))) {
			linhas.add(new Linha("Feriados", "fechado"));
		}
		return linhas;
	}

	/** Depois de "Voltamos": "hoje, às 14h", "amanhã, às 9h", "na segunda, às 9h", "no sábado, às 9h" ou "em 4 de janeiro, às 9h". */
	static String quando(Instant quando, Instant agora) {
		ZonedDateTime q = quando.atZone(Datas.FUSO);
		LocalDate hoje = agora.atZone(Datas.FUSO).toLocalDate();
		String hora = asHoras(quando);
		long dias = ChronoUnit.DAYS.between(hoje, q.toLocalDate());
		if (dias == 0) {
			return "hoje, " + hora;
		}
		if (dias == 1) {
			return "amanhã, " + hora;
		}
		if (dias < 7) {
			int dia = q.getDayOfWeek().getValue();
			return (dia >= 6 ? "no " : "na ") + nome(dia).toLowerCase(PT_BR) + ", " + hora;
		}
		return "em " + Datas.diaPorExtenso(quando) + ", " + hora;
	}

	/** "às 9h", "à 1h", "à meia-noite". A hora fica presa à palavra de antes: sozinha na linha de baixo, ela se perde. */
	static String asHoras(int minutos) {
		return (minutos % 1440 < 120 ? "à" : "às") + JUNTO + hora(minutos);
	}

	static String asHoras(Instant quando) {
		return asHoras(quando, Datas.FUSO);
	}

	/** No relógio de quem lê: o aviso no celular sai na hora de onde o aparelho está. */
	static String asHoras(Instant quando, ZoneId fuso) {
		return asHoras(noDia(quando, fuso));
	}

	/** "as 18h", "a 1h", "a meia-noite": depois de "até". */
	static String ateAs(Instant quando) {
		int minutos = noDia(quando, Datas.FUSO);
		return "até " + (minutos < 120 ? "a" : "as") + JUNTO + hora(minutos);
	}

	private static int noDia(Instant quando, ZoneId fuso) {
		ZonedDateTime q = quando.atZone(fuso);
		return q.getHour() * 60 + q.getMinute();
	}

	/** "9h", "9h30", "meia-noite". */
	static String hora(int minutos) {
		int m = minutos % 1440;
		if (m == 0) {
			return "meia-noite";
		}
		return m / 60 + "h" + (m % 60 == 0 ? "" : String.format(Locale.ROOT, "%02d", m % 60));
	}

	private static String nome(int dia) {
		String n = DayOfWeek.of(dia).getDisplayName(TextStyle.FULL, PT_BR).replace("-feira", "");
		return n.substring(0, 1).toUpperCase(PT_BR) + n.substring(1);
	}

	// ------------------------------------------------------------------ apoio

	private List<Intervalo> doDiaDaSemana(int dia) {
		return semana.getOrDefault(DayOfWeek.of(dia), List.of()).stream().sorted(Comparator.comparingInt(Intervalo::abre)).toList();
	}

	/** Quando a equipe atende neste dia: a tabela e a hora a mais, sem o que alguém fechou. Em ordem, e num só os que se encostam. */
	private List<Trecho> trechos(LocalDate dia) {
		Stream<Trecho> tabela = doDia(dia).stream().map(v -> new Trecho(em(dia, v.abre()), em(dia, v.fecha())));
		Stream<Trecho> aMais = abertoAte == null ? Stream.empty()
				: Stream.of(new Trecho(maior(desde(abertoDesde, abertoAte), meiaNoite(dia)), menor(abertoAte, meiaNoite(dia.plusDays(1)))));
		List<Trecho> juntos = new ArrayList<>();
		Stream.concat(tabela, aMais).flatMap(this::semOFechado).filter(Trecho::existe).sorted(Comparator.comparing(Trecho::de)).forEach(t -> {
			if (juntos.isEmpty() || t.de().isAfter(juntos.getLast().ate())) {
				juntos.add(t);
			}
			else {
				juntos.set(juntos.size() - 1, new Trecho(juntos.getLast().de(), maior(juntos.getLast().ate(), t.ate())));
			}
		});
		return juntos;
	}

	/** O que sobra antes e o que sobra depois de "Fechar por hoje". */
	private Stream<Trecho> semOFechado(Trecho t) {
		return fechadoAte == null ? Stream.of(t)
				: Stream.of(new Trecho(t.de(), menor(t.ate(), desde(fechadoDesde, fechadoAte))), new Trecho(maior(t.de(), fechadoAte), t.ate()));
	}

	/** Sem saber desde quando, vale o dia inteiro antes do fim. */
	private static Instant desde(Instant desde, Instant ate) {
		return desde == null ? ate.minus(Duration.ofDays(1)) : desde;
	}

	private static Instant em(LocalDate dia, int minutos) {
		return minutos == 1440 ? meiaNoite(dia.plusDays(1)) : dia.atTime(minutos / 60, minutos % 60).atZone(Datas.FUSO).toInstant();
	}

	private static Instant meiaNoite(LocalDate dia) {
		return dia.atStartOfDay(Datas.FUSO).toInstant();
	}

	private static LocalDate dia(Instant quando) {
		return quando.atZone(Datas.FUSO).toLocalDate();
	}

	private static Instant maior(Instant a, Instant b) {
		return a.isAfter(b) ? a : b;
	}

	private static Instant menor(Instant a, Instant b) {
		return a.isBefore(b) ? a : b;
	}

}
