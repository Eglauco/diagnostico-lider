package br.com.diagnosticolider.revisores;

import java.time.Instant;
import java.util.List;

/** O que o painel mostra e envia das contas dos revisores das lojas. */
final class RevisoresDtos {

	private RevisoresDtos() {
	}

	/** NAO_CRIADA: a equipe ainda não criou. PRONTA: dá para entrar. VOLTA: o revisor excluiu a conta, e ela volta em voltaEm. */
	enum Situacao {
		NAO_CRIADA, PRONTA, VOLTA
	}

	/** codigo: os 6 números que confirmam a exclusão (nulo antes de criar). aviso: o que a equipe precisa saber (nulo: nada). */
	record Revisores(boolean criadas, String codigo, List<ContaDoRevisor> contas, String aviso) {
	}

	record ContaDoRevisor(Papel papel, String titulo, String nome, String email, Situacao situacao, Instant voltaEm, Instant ultimoAcesso,
			Instant feitaEm, List<String> resumo) {
	}

	record Senha(String senha) {
	}

}
