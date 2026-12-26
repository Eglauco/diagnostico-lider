package br.com.diagnosticolider.mensagens;

import java.text.Normalizer;
import java.time.Instant;
import java.util.Locale;
import java.util.regex.Pattern;

import br.com.diagnosticolider.compartilhado.PalavrasOfensivas;

/**
 * O aviso que quem recebe vê junto de uma mensagem. A ofensa pesada chega coberta, sempre. O link, o pix e o convite para outro app
 * só têm aviso nos primeiros dias da conversa: é quando o golpe acontece, e depois o aviso só atrapalharia quem já se conhece.
 */
final class AlertaDaMensagem {

	/** O texto chega coberto: a pessoa decide se quer ler. */
	static final String OFENSA = "ofensa";

	private static final Pattern PIX = Pattern.compile(
			"\\b(?:pix|chave aleatoria|transferencia bancaria|faz(?:er)? um deposito|me empresta|emprestar dinheiro|boleto|criptomoedas?|bitcoin)\\b");

	private static final Pattern FORA = Pattern
		.compile("\\b(?:whats ?app|whats|wpp|zap|zapzap|telegram|signal|instagram|insta|direct|me chama no|meu numero|seu numero|teu numero)\\b");

	private AlertaDaMensagem() {
	}

	static boolean ofende(String texto) {
		return texto != null && PalavrasOfensivas.pesada(texto);
	}

	/** aceitaEm: quando a conversa começou de verdade (nulo: ainda é um pedido). */
	static String de(String texto, Instant escritaEm, Instant aceitaEm) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		if (ofende(texto)) {
			return OFENSA;
		}
		if (aceitaEm != null && aceitaEm.plus(RegrasDasMensagens.CONTATO_NOVO).isBefore(escritaEm)) {
			return null;
		}
		String t = Normalizer.normalize(texto.toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
		if (PIX.matcher(t).find()) {
			return "pix";
		}
		if (ContatoNoTexto.temLink(texto)) {
			return "link";
		}
		return FORA.matcher(t).find() || ContatoNoTexto.temContato(texto) ? "fora" : null;
	}

}
