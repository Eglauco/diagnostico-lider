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
 * @param responderAte até quando a empresa responde a uma contestação, no painel do provedor (nulo: não há o que responder, ou ele não diz)
 */
public record CobrancaNoProvedor(String referencia, int centavos, Situacao situacao, String pagamento, Instant venceEm, Instant pagaEm,
		Instant devolvidaEm, String recibo, Instant responderAte) {

	/** Uma sem contestação a responder. */
	public CobrancaNoProvedor(String referencia, int centavos, Situacao situacao, String pagamento, Instant venceEm, Instant pagaEm, Instant devolvidaEm,
			String recibo) {
		this(referencia, centavos, situacao, pagamento, venceEm, pagaEm, devolvidaEm, recibo, null);
	}

	public enum Situacao {
		/** Ainda não venceu ou ainda não foi paga. */
		ABERTA,
		/** A pessoa pagou, e o provedor segurou o pagamento para conferir. Ainda não vale, e ela só tem de esperar. */
		EM_ANALISE,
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
