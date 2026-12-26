package br.com.diagnosticolider.loja;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.Locale;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;

/** As datas e os números da Store como o portal escreve ("quinta, 17 de dezembro, às 19h", "1.500"). */
final class FormatosDaLoja {

	static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private FormatosDaLoja() {
	}

	/** "17 de dezembro" (e "1º de abril"). */
	static String diaEMes(LocalDate d) {
		String mes = d.getMonth().getDisplayName(TextStyle.FULL, PT_BR);
		return (d.getDayOfMonth() == 1 ? "1º" : String.valueOf(d.getDayOfMonth())) + " de " + mes;
	}

	static String diaEMes(Instant i) {
		return diaEMes(i.atZone(Datas.FUSO).toLocalDate());
	}

	/** "quinta, 17 de dezembro, às 19h" (e "às 8h30"). */
	static String diaComHora(Instant i) {
		LocalDateTime d = LocalDateTime.ofInstant(i, Datas.FUSO);
		String semana = d.getDayOfWeek().getDisplayName(TextStyle.FULL, PT_BR).replace("-feira", "");
		String hora = d.getMinute() == 0 ? d.getHour() + "h" : d.getHour() + "h" + String.format("%02d", d.getMinute());
		return semana + ", " + diaEMes(d.toLocalDate()) + ", " + Datas.crase(d.getHour()) + " " + hora;
	}

	/** "dezembro". */
	static String mes(YearMonth m) {
		return m.getMonth().getDisplayName(TextStyle.FULL, PT_BR);
	}

	static String numero(long n) {
		return Numeros.milhar(n);
	}

	/** "1 crédito", "1.500 créditos". */
	static String creditos(int n) {
		return numero(n) + (Math.abs(n) == 1 ? " crédito" : " créditos");
	}

	/** O primeiro nome ("Clara Vasconcelos" vira "Clara"). */
	static String primeiroNome(String nome) {
		if (nome == null || nome.isBlank()) {
			return null;
		}
		return nome.strip().split("\\s+")[0];
	}

	/** O dia útil (segunda a sexta) a n dias úteis de hoje, às 18h de Brasília. */
	static Instant diasUteis(Instant agora, int n) {
		LocalDate d = agora.atZone(Datas.FUSO).toLocalDate();
		int contados = 0;
		while (contados < n) {
			d = d.plusDays(1);
			if (d.getDayOfWeek() != DayOfWeek.SATURDAY && d.getDayOfWeek() != DayOfWeek.SUNDAY) {
				contados++;
			}
		}
		return d.atTime(18, 0).atZone(Datas.FUSO).toInstant();
	}

}
