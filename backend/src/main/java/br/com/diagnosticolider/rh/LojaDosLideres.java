package br.com.diagnosticolider.rh;

import java.util.Map;

/**
 * Os créditos e os pedidos na Loja de cada líder de uma empresa, pelo id do convite (o mesmo das fichas e
 * da lista de líderes), para a aba Líderes do painel. Quem responde é o pacote da Loja, que já sabe ligar
 * o líder à conta do portal; quem não tem conta, crédito nem pedido fica de fora.
 */
public interface LojaDosLideres {

	Map<Long, Creditos> creditosDosLideres(long empresaId);

	/** saldo: os créditos para usar agora; pedidos: os pedidos que valem (sem os desfeitos). */
	record Creditos(int saldo, int pedidos) {
	}

}
