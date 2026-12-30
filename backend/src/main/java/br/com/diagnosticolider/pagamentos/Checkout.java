package br.com.diagnosticolider.pagamentos;

/**
 * A página do provedor em que a pessoa paga. O cartão é digitado lá, nunca aqui.
 *
 * @param endereco para onde o navegador vai
 * @param referencia o código desta página, ou da assinatura que ela paga, no provedor (nulo: ele não dá um)
 * @param cliente o da pessoa, se ele já o criou
 */
public record Checkout(String endereco, String referencia, String cliente) {
}
