package br.com.diagnosticolider.compartilhado;

/** O nome de um conteúdo onde há pouco espaço, como no sino: do comprido, fica só o que vem antes dos dois-pontos. */
public final class NomeDeConteudo {

	private NomeDeConteudo() {
	}

	/** A mesma regra de nomeEmPartes, no catalogo.ts do site e do app. */
	public static String curto(String nome) {
		int corte = nome.indexOf(": ");
		return nome.length() > 40 && corte >= 10 ? nome.substring(0, corte) : nome;
	}
}
