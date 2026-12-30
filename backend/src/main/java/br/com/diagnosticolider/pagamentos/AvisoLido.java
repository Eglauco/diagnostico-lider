package br.com.diagnosticolider.pagamentos;

/**
 * Um aviso do provedor, já com a assinatura conferida.
 *
 * @param referencia o código do aviso: o mesmo quando ele repete
 * @param tipo como o provedor chama o que aconteceu ("invoice.paid"), só para o registro
 * @param de de qual assinatura fala, pelos códigos que vieram nele (nulo: não fala de nenhuma, e só fica registrado)
 */
public record AvisoLido(String referencia, String tipo, Referencias de) {
}
