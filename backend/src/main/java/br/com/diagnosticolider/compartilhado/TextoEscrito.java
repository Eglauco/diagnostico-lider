package br.com.diagnosticolider.compartilhado;

/** O texto que alguém escreveu num campo, pronto para guardar. */
public final class TextoEscrito {

	private TextoEscrito() {
	}

	/** Sem espaço nas pontas, sem caracteres de controle e com até duas linhas em branco seguidas (nulo vira vazio). */
	public static String limpo(String bruto) {
		if (bruto == null) {
			return "";
		}
		return bruto.replace("\r\n", "\n")
			.replace('\r', '\n')
			.replaceAll("[\\p{Cc}&&[^\\n\\t]]", "")
			.replaceAll("\\n{4,}", "\n\n\n")
			.strip();
	}

	/** O mesmo, numa linha só. */
	public static String numaLinha(String bruto) {
		return limpo(bruto).replaceAll("\\s+", " ");
	}

	/** Até este tanto de caracteres, com reticências se passar. Um emoji ocupa dois lugares: nunca sai partido ao meio. */
	public static String cortado(String texto, int maximo) {
		if (texto.length() <= maximo) {
			return texto;
		}
		int fim = maximo - 1;
		return texto.substring(0, Character.isHighSurrogate(texto.charAt(fim - 1)) ? fim - 1 : fim).strip() + "…";
	}

}
