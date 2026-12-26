package br.com.diagnosticolider.comunidade;

import java.text.Normalizer;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Como a comunidade busca: sem acentos nem maiúsculas, com todas as palavras, e o plural simples ("conversas" acha
 * "conversa"). A coluna busca guarda o texto já normalizado ({@link #normalizar}); cada palavra digitada vira a raiz
 * ({@link #termos}) e o texto casa quando tem todas elas ({@link #casa}), o mesmo que o LIKE faz no banco.
 */
public final class TermosDaBusca {

	/** Palavras demais não ajudam: as 8 primeiras bastam. */
	static final int TERMOS = 8;

	static final int TAMANHO_DO_TERMO = 40;

	/** O tamanho do trecho que a busca mostra de cada conversa. */
	static final int TRECHO = 160;

	/** Quantas letras antes da palavra achada o trecho começa. */
	private static final int ANTES_DA_PALAVRA = 40;

	private static final Pattern MARCAS = Pattern.compile("\\p{M}+");

	private static final Pattern FORA = Pattern.compile("[^\\p{L}\\p{N}]+");

	private TermosDaBusca() {
	}

	/** Sem acentos e em minúsculas ("Decisões" vira "decisoes"). */
	static String semAcento(String texto) {
		return MARCAS.matcher(Normalizer.normalize(texto == null ? "" : texto, Normalizer.Form.NFD)).replaceAll("").toLowerCase(Locale.ROOT);
	}

	/** O texto como a coluna busca guarda: sem acentos, em minúsculas, só letras e números separados por um espaço. */
	public static String normalizar(String texto) {
		return FORA.matcher(semAcento(texto)).replaceAll(" ").strip();
	}

	/** Junta as partes (o nome de quem escreveu e o texto, por exemplo) e normaliza. */
	static String normalizar(String... partes) {
		return normalizar(String.join(" ", partes == null ? new String[0] : partes));
	}

	/**
	 * As palavras do que a pessoa digitou, já normalizadas e sem repetir. Palavra de uma letra só fica de fora (acharia
	 * quase tudo). Plural simples: a palavra que termina em "s" vira a raiz sem o "s" ("conversas" acha "conversa" e
	 * "conversas"), a partir de 4 letras.
	 */
	public static List<String> termos(String digitado) {
		Set<String> termos = new LinkedHashSet<>();
		for (String palavra : normalizar(digitado).split(" ")) {
			if (palavra.length() < 2) {
				continue;
			}
			String termo = palavra.length() > TAMANHO_DO_TERMO ? palavra.substring(0, TAMANHO_DO_TERMO) : palavra;
			termo = raiz(termo);
			termos.add(termo);
			if (termos.size() == TERMOS) {
				break;
			}
		}
		return List.copyOf(termos);
	}

	/**
	 * A raiz da palavra para o plural do português, a mesma no singular e no plural: "reunião", "reuniao" e "reuniões"
	 * viram "reuni"; "difícil" e "difíceis", "dific"; "papel" e "papéis", "pap"; "conversas", "conversa". Palavras
	 * curtas ficam como estão.
	 */
	static String raiz(String termo) {
		int n = termo.length();
		if (n >= 6 && (termo.endsWith("oes") || termo.endsWith("aes") || termo.endsWith("eis") || termo.endsWith("ais"))) {
			return termo.substring(0, n - 3);
		}
		if (n >= 5 && (termo.endsWith("ao") || termo.endsWith("el") || termo.endsWith("il") || termo.endsWith("al"))) {
			return termo.substring(0, n - 2);
		}
		if (n >= 4 && termo.endsWith("s")) {
			return termo.substring(0, n - 1);
		}
		return termo;
	}

	/** Quantas das palavras o texto (já normalizado) tem. */
	static int quantas(String normalizado, List<String> termos) {
		if (normalizado == null) {
			return 0;
		}
		return (int) termos.stream().filter(normalizado::contains).count();
	}

	/** O texto (já normalizado) tem todas as palavras. Sem palavras, nada casa. */
	public static boolean casa(String normalizado, List<String> termos) {
		if (termos.isEmpty() || normalizado == null) {
			return false;
		}
		return termos.stream().allMatch(normalizado::contains);
	}

	/**
	 * O trecho do texto em volta da primeira palavra achada, numa linha só, com reticências onde corta. Se a palavra
	 * achada não está no texto (era o nome de quem escreveu), o começo do texto.
	 */
	public static String trecho(String texto, List<String> termos) {
		String t = texto == null ? "" : texto.strip().replaceAll("\\s+", " ");
		if (t.length() <= TRECHO) {
			return t;
		}
		String paralelo = paralelo(t);
		int achou = -1;
		for (String termo : termos) {
			int i = paralelo.indexOf(termo);
			if (i >= 0 && (achou < 0 || i < achou)) {
				achou = i;
			}
		}
		int inicio = achou <= ANTES_DA_PALAVRA ? 0 : achou - ANTES_DA_PALAVRA;
		if (inicio > 0) {
			int espaco = t.indexOf(' ', inicio);
			inicio = espaco >= 0 && espaco < achou ? espaco + 1 : inicio;
		}
		int fim = Math.min(t.length(), inicio + TRECHO);
		if (fim < t.length()) {
			int espaco = t.lastIndexOf(' ', fim);
			fim = espaco > inicio + TRECHO / 2 ? espaco : fim;
		}
		return (inicio > 0 ? "…" : "") + t.substring(inicio, fim).strip() + (fim < t.length() ? "…" : "");
	}

	/**
	 * O texto normalizado letra a letra, do mesmo tamanho do original (a posição de uma palavra achada aqui é a mesma
	 * no texto original). O que não é letra nem número vira espaço.
	 */
	private static String paralelo(String texto) {
		StringBuilder s = new StringBuilder(texto.length());
		for (int i = 0; i < texto.length(); i++) {
			String n = semAcento(String.valueOf(texto.charAt(i)));
			char c = n.isEmpty() ? ' ' : n.charAt(0);
			s.append(Character.isLetterOrDigit(c) ? c : ' ');
		}
		return s.toString();
	}

}
