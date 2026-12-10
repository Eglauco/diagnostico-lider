package br.com.diagnosticolider.compartilhado;

import java.util.Locale;

/**
 * Contagens como o líder lê: "10.000", com ponto de milhar. Nos templates dos PDFs e e-mails, o mesmo
 * sai com {@code #numbers.formatInteger(n, 1, 'POINT')}; na tela, com o pipe {@code number} (pt-BR).
 */
public final class Numeros {

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private Numeros() {
	}

	/** "10.000" (e "53", "1.250", "120.000"). */
	public static String milhar(long numero) {
		return String.format(PT_BR, "%,d", numero);
	}

}
