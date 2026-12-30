package br.com.diagnosticolider.pagamentos;

import java.util.UUID;

/**
 * Como achar uma assinatura no provedor.
 *
 * @param codigo o nosso: foi na criação e volta nos avisos. Não diz nada sobre a pessoa
 * @param checkout o que veio com a página de pagar, {@link Checkout#referencia} (nulo: nenhum)
 * @param assinatura o da assinatura (nulo: ela ainda não nasceu lá)
 * @param cliente o da pessoa no provedor (nulo: ele ainda não a conhece)
 */
public record Referencias(UUID codigo, String checkout, String assinatura, String cliente) {

	/** Com o que faltava aqui e veio nestas (nulas: nada). O que já se sabia não muda. */
	public Referencias comOQueFalta(Referencias outras) {
		return outras == null ? this
				: new Referencias(codigo == null ? outras.codigo : codigo, checkout == null ? outras.checkout : checkout,
						assinatura == null ? outras.assinatura : assinatura, cliente == null ? outras.cliente : cliente);
	}

}
