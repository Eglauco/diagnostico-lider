package br.com.diagnosticolider.mensagens;

import java.time.Instant;

/**
 * Uma conversa entre duas pessoas, como está no banco. A conta nula é a que foi excluída. RECUSADA: quem recebeu o pedido
 * recusou; para quem pediu, ele continua só esperando.
 */
record Conversa(long id, Long contaA, Long contaB, Long iniciadaPor, Situacao situacao, String tema, Long postId, long ultimaSeq,
		long versao, long recarregarDesde, Instant criadaEm, Instant respondidaEm, Instant pedidoApagadoEm, Instant ultimaEm,
		Long saiuConta) {

	enum Situacao {
		PEDIDO, ACEITA, RECUSADA
	}

	/** A outra pessoa (nula: excluiu a conta). */
	Long outra(long eu) {
		return Long.valueOf(eu).equals(contaA) ? contaB : contaA;
	}

	/** Foi esta pessoa que pediu para conversar. */
	boolean pedidaPor(long conta) {
		return Long.valueOf(conta).equals(iniciadaPor);
	}

	boolean aceita() {
		return situacao == Situacao.ACEITA;
	}

	/** Um pedido que os dois ainda veem: não foi apagado por quem pediu nem ficou sem mensagem. */
	boolean pedidoDePe() {
		return !aceita() && pedidoApagadoEm == null && ultimaSeq > 0 && iniciadaPor != null;
	}

}
