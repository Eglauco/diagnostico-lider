package br.com.diagnosticolider.compartilhado;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Ofensa pesada, ameaça e texto sexual explícito. Olha palavras e expressões inteiras, nunca pedaços ("curso", "reputação"), sem
 * ligar para acento nem para o disfarce de sempre (p0rr@, puuuta, p.u.t.a). A Apple e o Google pedem um filtro antes de o texto
 * chegar aos outros: ele barra só o que não cabe em lugar nenhum, e o resto fica com as denúncias. Na dúvida deixa passar: "efeito
 * retardado", "porta arrombada" e "que gostosa essa aula" são frases de gente de bem.
 */
public final class PalavrasOfensivas {

	private static final List<String> PESADAS = List.of("fdp", "filho da puta", "filha da puta", "filhos da puta", "sua puta", "suas putas",
			"seu arrombado", "sua arrombada", "cuzao", "cuzona", "vagabunda", "vadia", "seu merda", "sua merda", "seu bosta", "seu macaco", "sua macaca",
			"preto imundo", "preta imunda", "seu viado", "viadinho", "sua bicha", "bichona", "traveco", "seu retardado", "sua retardada", "mongoloide",
			"vou te matar", "vou te estuprar", "vou te arrebentar", "vou acabar com voce", "tomara que morra", "buceta", "boceta",
			"xoxota", "piroca", "boquete", "punheta", "siririca", "pau duro", "me chupa", "chupa meu", "manda nude", "manda nudes", "foto pelada",
			"sua gostosa", "vai tomar no cu", "tomar no cu", "vtnc", "vai se foder", "vai se fuder");

	private static final List<String> PALAVROES = List.of("puta", "putas", "caralho", "krl", "porra", "foda", "fodas", "foder", "fuder", "fodase",
			"foda se", "fodido", "fodida", "merda", "bosta", "cacete", "pqp", "vsf", "cu");

	private static final Pattern PESADA = expressao(PESADAS);

	private static final Pattern PALAVRAO = expressao(PALAVROES);

	private PalavrasOfensivas() {
	}

	/** Ofensa grave, ameaça ou texto sexual: não entra na comunidade nem num pedido de conversa. */
	public static boolean pesada(String texto) {
		return PESADA.matcher(limpo(texto)).find();
	}

	/** Qualquer palavrão: só o primeiro contato com alguém que ainda não aceitou conversar fica sem ele. */
	public static boolean palavrao(String texto) {
		return pesada(texto) || PALAVRAO.matcher(limpo(texto)).find();
	}

	private static Pattern expressao(List<String> frases) {
		return Pattern.compile("(?<= )(?:" + String.join("|", frases) + ")(?= )");
	}

	/** Sem acento, sem disfarce (p0rr@, puuuta, p.u.t.a) e com um espaço entre as palavras. */
	static String limpo(String texto) {
		if (texto == null) {
			return "  ";
		}
		String t = Normalizer.normalize(texto.toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
		List<String> palavras = new ArrayList<>();
		StringBuilder soltas = new StringBuilder();
		for (String p : t.split("[^a-z0-9@$]+")) {
			if (p.isEmpty()) {
				continue;
			}
			String limpa = p.matches(".*[a-z].*") ? semDisfarce(p) : p;
			// Letras soltas em sequência (p u t a) viram uma palavra.
			if (limpa.length() == 1 && limpa.matches("[a-z]")) {
				soltas.append(limpa);
				continue;
			}
			juntar(palavras, soltas);
			palavras.add(limpa);
		}
		juntar(palavras, soltas);
		return " " + String.join(" ", palavras) + " ";
	}

	private static void juntar(List<String> palavras, StringBuilder soltas) {
		if (soltas.length() >= 3) {
			palavras.add(soltas.toString());
		}
		else {
			soltas.chars().forEach(c -> palavras.add(String.valueOf((char) c)));
		}
		soltas.setLength(0);
	}

	private static String semDisfarce(String p) {
		String t = p.replace('0', 'o').replace('1', 'i').replace('3', 'e').replace('4', 'a').replace('5', 's').replace('7', 't').replace('@', 'a')
			.replace('$', 's');
		return t.replaceAll("(.)\\1{2,}", "$1");
	}

}
