package br.com.diagnosticolider.mensagens;

import java.time.Instant;

/**
 * A conversa vista por uma das duas pessoas. outroCodigo: o endereço dela para esta pessoa (o código do perfil da outra).
 * novidade: algo que não é uma mensagem ("ACEITOU" o pedido, ou "OLHARES": as duas respostas abriram). rascunho: cifrado.
 */
record Lado(long conversaId, long contaId, String outroCodigo, long lidaAte, long limpaAte, boolean naoLida, String novidade,
		boolean silenciada, Instant fixadaEm, boolean arquivada, byte[] rascunho) {

	static final String ACEITOU = "ACEITOU";

	static final String OLHARES = "OLHARES";

}
