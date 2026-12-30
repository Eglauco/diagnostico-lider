package br.com.diagnosticolider.pagamentos;

import java.util.Optional;

/**
 * Uma loja de aplicativos. Dentro do app, quem vende e quem recebe é ela: não há página de pagamento para abrir. A compra acontece no
 * aparelho, o app traz o comprovante, e a loja diz o que ele vale. Cada compra leva o código da assinatura daqui, que volta em tudo o que a
 * loja conta dela.
 */
public interface LojaDeAplicativos extends ProvedorDePagamentos {

	/** O que o comprovante vale, dito pela loja, e nunca pelo aparelho (vazio: ela não o conhece, ou é de outro produto). */
	Optional<Compra> comprovar(String comprovante);

	/** Conta à loja que a pessoa recebeu o que comprou. O Google devolve o dinheiro de quem fica 3 dias sem isto. Repetir não é erro. */
	default void entregar(Referencias r) {
		// A App Store não espera por isto.
	}

	/** O código do produto, como está cadastrado na loja. */
	String produto(Periodo periodo);

	/** Onde a pessoa vê a assinatura, cancela e volta atrás. */
	String gerenciar(Referencias r, Periodo periodo);

	/** Onde ela pede o dinheiro de volta à loja (vazio: a devolução sai daqui). */
	default Optional<String> pedirDeVolta() {
		return Optional.empty();
	}

	@Override
	default Checkout iniciar(PedidoDeAssinatura pedido) {
		throw FalhaNoProvedor.definitiva("Na loja de aplicativos, a compra acontece no aparelho.");
	}

}
