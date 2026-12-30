package br.com.diagnosticolider.pagamentos;

import java.time.Instant;
import java.util.List;

/**
 * Uma assinatura como o provedor a vê agora. É só isto que muda alguma coisa aqui: um aviso apenas diz que vale a pena olhar de novo, e por
 * isso um aviso repetido, atrasado ou fora de ordem não estraga nada.
 *
 * @param assinatura o código dela no provedor (nulo: ainda não nasceu)
 * @param renova falso: a pessoa cancelou, e ela acaba no fim do período já pago
 * @param comecouEm o dia do primeiro pagamento, de onde se contam os períodos e os 7 dias para desistir (nulo: ainda não houve, ou ele não diz)
 * @param valeAte o fim do período já pago, e nunca o de uma carência (nulo: o provedor não diz, e a conta sai das cobranças: só serve para quem cobra
 * sempre no mesmo dia do mês)
 * @param pagamento como a próxima cobrança será feita, no máximo "Visa final 4242"
 * @param cobrancas as mais recentes, na ordem em que venceram: ao menos as que mudaram desde a última leitura, a última paga e as que a pessoa ainda
 * deve. A que ela devia e que deixa de vir foi cancelada lá
 * @param centavos quanto ela custa por período, onde quem marca o preço é o provedor (nulo: vale o que a pessoa aceitou aqui)
 * @param deTeste foi feita no ambiente de testes dele: nenhum dinheiro mudou de mão
 * @param aEntregar a loja de aplicativos ainda espera a confirmação da entrega ({@link LojaDeAplicativos#entregar})
 */
public record Retrato(Situacao situacao, String assinatura, String cliente, boolean renova, Instant comecouEm, Instant valeAte, String pagamento,
		List<CobrancaNoProvedor> cobrancas, Integer centavos, boolean deTeste, boolean aEntregar) {

	public enum Situacao {
		/** A primeira cobrança ainda não foi paga (o Pix e o boleto levam um tempo). */
		AGUARDANDO,
		/** O período de agora está pago. Uma renovação que não passou é {@link #ATRASADA}, mesmo que ele ainda vá tentar. */
		EM_DIA,
		/** A renovação não passou. O provedor ainda tenta, ou espera um pagamento que a traga de volta. */
		ATRASADA,
		/** Acabou lá: não volta. */
		ENCERRADA
	}

	public Retrato {
		cobrancas = cobrancas == null ? List.of() : List.copyOf(cobrancas);
	}

	/** De um provedor que cobra o preço daqui. */
	public Retrato(Situacao situacao, String assinatura, String cliente, boolean renova, Instant comecouEm, Instant valeAte, String pagamento,
			List<CobrancaNoProvedor> cobrancas) {
		this(situacao, assinatura, cliente, renova, comecouEm, valeAte, pagamento, cobrancas, null, false, false);
	}

	/** O mesmo retrato, sem a próxima renovação: já pedimos o cancelamento, e o provedor ainda não sabe. */
	public Retrato semRenovar() {
		return new Retrato(situacao, assinatura, cliente, false, comecouEm, valeAte, pagamento, cobrancas, centavos, deTeste, aEntregar);
	}

}
