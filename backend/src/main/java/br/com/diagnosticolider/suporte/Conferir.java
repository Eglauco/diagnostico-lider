package br.com.diagnosticolider.suporte;

import java.util.UUID;

import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.compartilhado.TextoEscrito;

/** Confere o que chegou de um aparelho antes de gravar. Os erros apontam o campo da tela. */
final class Conferir {

	private Conferir() {
	}

	/** Um texto que não pode faltar. */
	static String texto(String bruto, String campo, int maximo, String faltou) {
		String t = opcional(bruto, campo, maximo);
		if (t == null) {
			throw ErrosDoSuporte.invalido(faltou, campo);
		}
		return t;
	}

	/** Um texto que pode faltar (nulo: veio vazio). */
	static String opcional(String bruto, String campo, int maximo) {
		String t = TextoEscrito.limpo(bruto);
		if (t.isEmpty()) {
			return null;
		}
		if (t.length() > maximo) {
			throw ErrosDoSuporte.invalido("Use até " + Numeros.milhar(maximo) + " caracteres.", campo);
		}
		return t;
	}

	/** Uma linha só, cortada no tamanho da coluna (nulo: veio vazia). Para o que o aparelho manda sozinho: nunca vira um erro na tela. */
	static String curto(String bruto, int maximo) {
		String t = TextoEscrito.numaLinha(bruto);
		if (t.isEmpty()) {
			return null;
		}
		return TextoEscrito.cortado(t, maximo);
	}

	/** O id que o aparelho deu ao que está mandando: a mesma chave de novo não grava duas vezes. */
	static UUID chave(String bruta) {
		try {
			return UUID.fromString(bruta == null ? "" : bruta.strip());
		}
		catch (IllegalArgumentException e) {
			throw ErrosDoSuporte.invalido("A mensagem veio sem a chave dela. Atualize a página e tente de novo.", "chave");
		}
	}

}
