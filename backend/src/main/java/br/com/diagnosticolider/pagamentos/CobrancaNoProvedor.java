package br.com.diagnosticolider.pagamentos;

import java.time.Instant;

/**
 * Uma cobrança como o provedor a vê agora.
 *
 * @param referencia o código dela lá (o mesmo em toda leitura)
 * @param pagamento como a pessoa pagou, no máximo "Visa final 4242" ou "Pix"
 * @param venceEm o vencimento, que diz de que período ela é (nulo: só de quem informa até quando a assinatura vale)
 * @param pagaEm quando a pessoa pagou: sempre vem na que foi paga. De quem só informa o dia, a meia-noite de Brasília
 * @param recibo o endereço do comprovante ou, enquanto ela não foi paga, da página em que se paga (nulo: não há)
 */
public record CobrancaNoProvedor(String referencia, int centavos, Situacao situacao, String pagamento, Instant venceEm, Instant pagaEm,
		Instant devolvidaEm, String recibo) {

	public enum Situacao {
		/** Ainda não venceu ou ainda não foi paga. */
		ABERTA,
		PAGA,
		/** O cartão recusou. O provedor pode tentar de novo. */
		FALHOU,
		DEVOLVIDA,
		/** A pessoa contestou no banco. */
		CONTESTADA,
		CANCELADA;

		/** O dinheiro chegou a sair da pessoa, mesmo que depois tenha voltado. */
		public boolean foiPaga() {
			return this == PAGA || this == DEVOLVIDA || this == CONTESTADA;
		}
	}

}
