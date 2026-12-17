package br.com.diagnosticolider.comunidade;

import java.util.List;

/**
 * O que o painel troca na "Pergunta de segunda" (/api/admin/comunidade/perguntas-de-segunda). Os ids saem como texto.
 */
final class RitualDtos {

	private RitualDtos() {
	}

	/** Uma pergunta do rodízio. ativa: entra no rodízio. */
	record Pergunta(String id, String texto, boolean ativa) {
	}

	/**
	 * A lista na ordem do rodízio. destaSemana: o id da pergunta desta semana (a que já saiu ou a que sai na segunda às
	 * 8h); nulo sem pergunta ativa.
	 */
	record Lista(List<Pergunta> perguntas, String destaSemana) {
	}

	/** Uma pergunta como o painel manda: sem id, é nova; ativa nula vale como ativa. */
	record PerguntaPedido(String id, String texto, Boolean ativa) {
	}

	/** A lista inteira, na ordem nova do rodízio. */
	record ListaPedido(List<PerguntaPedido> perguntas) {
	}

}
