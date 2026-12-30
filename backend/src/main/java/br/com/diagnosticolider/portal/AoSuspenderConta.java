package br.com.diagnosticolider.portal;

import java.time.Instant;

/**
 * O que outro pedaço do portal precisa acertar quando a equipe suspende uma conta ({@link ContasSuspensas}) ou desfaz a suspensão. Os dois são
 * chamados na mesma transação da decisão, e o que eles devolvem vai no e-mail que a pessoa recebe (nulo: nada a contar).
 */
public interface AoSuspenderConta {

	/** A pessoa não entra mais. */
	String aoSuspender(long contaId, Instant agora);

	/** A pessoa voltou a entrar. */
	String aoVoltar(long contaId, Instant agora);

}
