package br.com.diagnosticolider.pagamentos;

import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;

/**
 * O contrato de quem cobra. Cada provedor de pagamentos é uma classe que o cumpre, e nada fora deste pacote sabe qual é: para plugar um,
 * trocar de um para outro ou manter dois ao mesmo tempo, só entra uma classe nova aqui ("Planos e assinaturas" no README).
 * <p>
 * O que vale para todos:
 * <ul>
 * <li>o cartão nunca passa por aqui: a pessoa paga na página do provedor;</li>
 * <li>{@link #consultar} é a verdade, e um aviso é só um "olhe de novo";</li>
 * <li>o que fala com a rede lança {@link FalhaNoProvedor}, tem prazo para responder e pode ser repetido sem fazer duas vezes;</li>
 * <li>quem chama não segura uma transação do banco enquanto espera.</li>
 * </ul>
 * Um provedor novo precisa passar no {@code ContratoDoProvedor}, dos testes. Quem vende dentro do app é uma {@link LojaDeAplicativos}, com o
 * {@code ContratoDaLoja}.
 */
public interface ProvedorDePagamentos {

	/** O nome curto, em minúsculas: fica nas tabelas e no endereço dos avisos ({@code /api/public/webhooks/pagamentos/<codigo>}). */
	String codigo();

	/** O nome que a equipe lê no painel e a pessoa lê na política de privacidade. */
	String nome();

	Set<Recurso> recursos();

	/** É só para testar: nenhum dinheiro de verdade passa por ele, e o painel avisa. */
	default boolean deMentira() {
		return false;
	}

	/** Abre o pagamento de uma assinatura nova. A página vale, pelo menos, até o fim do dia: quem volta a ela no mesmo dia não abre outra. */
	Checkout iniciar(PedidoDeAssinatura pedido);

	/** Como a assinatura está agora. Vazio: o provedor não conhece nenhum destes códigos. */
	Optional<Retrato> consultar(Referencias r);

	/**
	 * Para de cobrar. O período já pago continua valendo aqui mesmo que o provedor encerre na hora: quem conta isso é o nosso lado. A que
	 * ninguém pagou ainda também para: a página dela não pode começar a cobrar depois. Cancelar de novo, ou uma que ele não conhece, não é
	 * erro.
	 */
	void cancelar(Referencias r);

	/** Volta a renovar uma assinatura que ia acabar ({@link Recurso#DESFAZER_CANCELAMENTO}). */
	default void desfazerCancelamento(Referencias r) {
		throw FalhaNoProvedor.definitiva("Este provedor não desfaz um cancelamento.");
	}

	/** Devolve uma cobrança inteira ({@link Recurso#DEVOLVER}). Pedir de novo a que já voltou não é erro. */
	default void devolver(Referencias r, String cobranca) {
		throw FalhaNoProvedor.definitiva("Este provedor não devolve por aqui.");
	}

	/**
	 * A página em que a pessoa troca a forma de pagamento ({@link Recurso#PAGINA_DA_ASSINATURA}). Vazio: agora não há uma.
	 *
	 * @param aoTrocar para onde ela volta com a forma de pagamento nova
	 */
	default Optional<String> paginaDaAssinatura(Referencias r, String aoTrocar) {
		return Optional.empty();
	}

	/**
	 * Nessa página, quem está em dia troca pagando já a próxima cobrança: a tela avisa antes, e a data das seguintes não muda. O número é quantos dias
	 * antes do vencimento essa cobrança abre. Vazio: a troca não cobra nada.
	 */
	default OptionalInt trocaPagandoAProxima() {
		return OptionalInt.empty();
	}

	/**
	 * Pede a ele que avise neste endereço quando algo mudar. Repetido sempre que o servidor sobe e toda madrugada, refaz o que estiver diferente
	 * lá. Quem se liga à mão, no painel do provedor, não faz nada aqui.
	 */
	default void ligarOsAvisos(String endereco) {
	}

	/** Lê um aviso, conferindo que veio mesmo do provedor. */
	AvisoLido ler(AvisoRecebido aviso) throws AvisoRecusado;

}
