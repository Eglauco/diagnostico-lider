package br.com.diagnosticolider.portal;

/**
 * O que outro pedaço do portal precisa acertar quando uma conta sai de vez ({@link PortalService#excluirConta}). O banco
 * apaga as linhas da pessoa em cascata, mas não refaz o que foi calculado a partir delas (os números guardados nos posts
 * dos colegas, por exemplo).
 */
public interface AoExcluirConta {

	/**
	 * Chamado antes de a conta sair, na mesma transação: anota o que vai mudar e devolve o acerto, que roda logo depois
	 * da exclusão (também na mesma transação: ou sai tudo certo, ou nada sai).
	 */
	Runnable preparar(long contaId);

	/** O que a confirmação por e-mail precisa contar disto (nulo: nada). Chamado antes de a conta sair, na mesma transação. */
	default String avisar(long contaId) {
		return null;
	}

}
