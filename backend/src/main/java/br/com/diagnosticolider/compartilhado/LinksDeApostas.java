package br.com.diagnosticolider.compartilhado;

import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * O link de uma casa de apostas num texto. A lei proíbe divulgar apostas e cobra de quem recebe o texto (Medida Provisória 1.394/2026,
 * arts. 16 e 19). Olha só o endereço, nunca a palavra: "a aposta que fizemos na equipe" é conversa de líder. Uma casa que não está na
 * lista fica para as denúncias.
 */
public final class LinksDeApostas {

	/** Um endereço de internet no meio do texto: "https://www.exemplo.com.br/promo" ou só "exemplo.com.br". */
	private static final Pattern ENDERECO = Pattern.compile("(?<![\\p{L}\\p{N}@._-])(?:[a-z0-9-]+\\.)+[a-z]{2,}", Pattern.CASE_INSENSITIVE);

	/** O domínio que o Brasil reservou para as casas de apostas (.bet.br) e os genéricos delas. */
	private static final Set<String> TERMINACOES = Set.of("bet", "casino", "poker");

	private static final Set<String> CASAS = Set.of("bet365", "betano", "betfair", "sportingbet", "pixbet", "betnacional", "superbet",
			"estrelabet", "novibet", "betsson", "betway", "parimatch", "1xbet", "22bet", "blaze", "stake", "kto", "vaidebet", "esportesdasorte",
			"galerabet", "f12bet", "betsul", "betmotion", "rivalo", "brazino777", "jonbet", "multibet", "apostaganha");

	private LinksDeApostas() {
	}

	public static boolean tem(String texto) {
		Matcher m = ENDERECO.matcher(texto == null ? "" : texto);
		while (m.find()) {
			String[] partes = m.group().toLowerCase(Locale.ROOT).split("\\.");
			if (Arrays.stream(partes, 1, partes.length).anyMatch(TERMINACOES::contains) || Arrays.stream(partes).anyMatch(CASAS::contains)) {
				return true;
			}
		}
		return false;
	}

}
