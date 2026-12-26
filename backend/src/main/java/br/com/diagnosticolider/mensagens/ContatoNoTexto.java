package br.com.diagnosticolider.mensagens;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Links, e-mail, @ de rede social e telefone num texto: não entram no pedido de conversa, e nos primeiros dias quem recebe vê um
 * aviso. Prefere deixar passar a acusar à toa: "2019-2020", "R$ 1.000.000,00" e "equipe.Com a turma" não são contato.
 * <p>
 * Roda em todo texto que chega: cada busca começa só no começo de uma palavra e tem um limite de tamanho, para um texto comprido
 * feito de propósito ("a-a-a-a…") não custar mais do que os outros.
 */
final class ContatoNoTexto {

	private static final Pattern ENDERECO = Pattern.compile("(?i)\\b(?:https?://|www\\.)\\S+");

	/** Um site sem http: a parte final toda minúscula ou toda maiúscula ("equipe.Com a turma" é só um ponto sem espaço). */
	private static final Pattern SITE = Pattern.compile("(?<![\\p{L}\\p{N}@.-])[\\p{L}\\p{N}-]{2,63}(?:\\.[\\p{L}\\p{N}-]{2,63}){0,3}"
			+ "\\.(?:com|net|org|br|COM|NET|ORG|BR)(?![\\p{L}\\p{N}])");

	/** Os encurtadores e os convites (wa.me/55…, t.me/…, bit.ly/…): só com a barra. */
	private static final Pattern CURTO = Pattern
		.compile("(?i)(?<![\\p{L}\\p{N}@.-])[a-z0-9-]{1,63}(?:\\.[a-z0-9-]{2,63}){0,5}\\.[a-z]{2,8}/[\\w?=&%+-]{2,}");

	private static final Pattern EMAIL = Pattern.compile("(?i)[\\w.+-]{1,64}@[\\w-]{1,63}(?:\\.[\\w-]{1,63})+");

	private static final Pattern ARROBA = Pattern.compile("(?i)(?<![\\w.])@[a-z0-9_.]{3,}");

	/** Com DDD (e o +55), com ou sem separadores. */
	private static final Pattern TELEFONE = Pattern
		.compile("(?<!\\d)(?:\\+?55[\\s.-]*)?\\(?\\d{2}\\)?[\\s.-]*(?:9[\\s.-]?)?\\d{4}[\\s.-]?\\d{4}(?!\\d)");

	/** Sem DDD: 98888-7777 ou 3333-4444. Dois anos seguidos ("2019-2020") não são telefone. */
	private static final Pattern SEM_DDD = Pattern.compile("(?<!\\d)(9[\\s.-]?\\d{4}|\\d{4})[\\s.-]?(\\d{4})(?!\\d)");

	private ContatoNoTexto() {
	}

	/** Um link ou um jeito de falar fora daqui. */
	static boolean tem(String texto) {
		return temLink(texto) || temContato(texto);
	}

	static boolean temLink(String texto) {
		return texto != null && (ENDERECO.matcher(texto).find()
				|| texto.indexOf('.') >= 0 && (SITE.matcher(texto).find() || CURTO.matcher(texto).find()));
	}

	/** E-mail, @ de rede social ou telefone. */
	static boolean temContato(String texto) {
		if (texto == null || texto.isBlank()) {
			return false;
		}
		if (texto.indexOf('@') >= 0 && (EMAIL.matcher(texto).find() || ARROBA.matcher(texto).find())) {
			return true;
		}
		if (TELEFONE.matcher(texto).find()) {
			return true;
		}
		Matcher m = SEM_DDD.matcher(texto);
		while (m.find()) {
			if (!(ano(m.group(1)) && ano(m.group(2)))) {
				return true;
			}
		}
		return false;
	}

	private static boolean ano(String quatro) {
		return quatro.matches("(?:19|20)\\d{2}");
	}

}
