package br.com.diagnosticolider.pagamentos;

/**
 * O que a loja de aplicativos diz de um comprovante.
 *
 * @param de o código daqui (nulo: a pessoa assinou direto na loja, sem passar pelo app) e o da assinatura lá
 * @param anterior o código lá da assinatura que esta continua, onde cada compra ganha um novo (nulo: nenhuma)
 * @param periodo o do produto comprado
 */
public record Compra(Referencias de, String anterior, Periodo periodo) {
}
