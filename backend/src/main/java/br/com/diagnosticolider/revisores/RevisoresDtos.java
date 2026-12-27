package br.com.diagnosticolider.revisores;

import java.time.Instant;
import java.util.List;

/** O que o painel mostra e envia da conta dos revisores das lojas. */
final class RevisoresDtos {

	private RevisoresDtos() {
	}

	/** NAO_CRIADA: a equipe ainda não criou. PRONTA: dá para entrar. VOLTA: o revisor excluiu a conta, e ela volta em voltaEm. */
	enum Situacao {
		NAO_CRIADA, PRONTA, VOLTA
	}

	/**
	 * A conta no painel. codigo: os 6 números que confirmam a exclusão (nulo antes de criar). feitaEm: quando os dados foram feitos. resumo: o
	 * que ela tem agora. aviso: o que a equipe precisa saber (nulo: nada).
	 */
	record NoPainel(Situacao situacao, String nome, String email, String codigo, Instant voltaEm, Instant ultimoAcesso, Instant feitaEm,
			List<String> resumo, String aviso) {
	}

	record Senha(String senha) {
	}

}
