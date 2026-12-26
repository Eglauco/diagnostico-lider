package br.com.diagnosticolider.portal;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.MonthDay;
import java.time.temporal.TemporalAdjusters;
import java.util.Set;

/**
 * O dia em que o resumo da semana sai: o dia configurado (a segunda) ou, se ele cair num feriado nacional,
 * o próximo dia útil. O resumo não chega no feriado: a desconexão vale para o e-mail também. O Suporte usa os mesmos feriados.
 */
public final class DiaDoResumo {

	/** Os feriados nacionais de data fixa (Leis 662/1949, 6.802/1980 e 14.759/2023). */
	private static final Set<MonthDay> FIXOS = Set.of(MonthDay.of(1, 1), MonthDay.of(4, 21), MonthDay.of(5, 1), MonthDay.of(9, 7),
			MonthDay.of(10, 12), MonthDay.of(11, 2), MonthDay.of(11, 15), MonthDay.of(11, 20), MonthDay.of(12, 25));

	private DiaDoResumo() {
	}

	/** O dia de envio da semana que começa na segunda dada. */
	static LocalDate da(LocalDate segunda, DayOfWeek dia) {
		LocalDate previsto = segunda.with(TemporalAdjusters.nextOrSame(dia));
		LocalDate d = previsto;
		while (feriado(d) || (!d.equals(previsto) && fimDeSemana(d))) {
			d = d.plusDays(1);
		}
		return d;
	}

	/**
	 * Feriado nacional, mais a segunda e a terça de Carnaval, a Sexta-feira Santa e Corpus Christi (pontos
	 * facultativos em que quase ninguém trabalha).
	 */
	public static boolean feriado(LocalDate d) {
		if (FIXOS.contains(MonthDay.from(d))) {
			return true;
		}
		LocalDate pascoa = pascoa(d.getYear());
		return d.equals(pascoa.minusDays(48)) || d.equals(pascoa.minusDays(47)) || d.equals(pascoa.minusDays(2))
				|| d.equals(pascoa.plusDays(60));
	}

	/** O domingo de Páscoa do calendário gregoriano (o algoritmo de Meeus, Jones e Butcher). */
	static LocalDate pascoa(int ano) {
		int a = ano % 19;
		int b = ano / 100;
		int c = ano % 100;
		int d = b / 4;
		int e = b % 4;
		int f = (b + 8) / 25;
		int g = (b - f + 1) / 3;
		int h = (19 * a + b - d - g + 15) % 30;
		int i = c / 4;
		int k = c % 4;
		int l = (32 + 2 * e + 2 * i - h - k) % 7;
		int m = (a + 11 * h + 22 * l) / 451;
		int mes = (h + l - 7 * m + 114) / 31;
		int dia = (h + l - 7 * m + 114) % 31 + 1;
		return LocalDate.of(ano, mes, dia);
	}

	private static boolean fimDeSemana(LocalDate d) {
		return d.getDayOfWeek() == DayOfWeek.SATURDAY || d.getDayOfWeek() == DayOfWeek.SUNDAY;
	}

}
