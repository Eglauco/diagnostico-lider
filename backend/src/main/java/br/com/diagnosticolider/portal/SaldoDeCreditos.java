package br.com.diagnosticolider.portal;

/**
 * O saldo de créditos da Store (os créditos dos pontos, as boas-vindas, as trocas, as devoluções e os
 * ajustes), para a página do ranking mostrar o mesmo número da Store. Quem responde é o pacote da Store.
 */
public interface SaldoDeCreditos {

	int saldo(Long contaId);

}
