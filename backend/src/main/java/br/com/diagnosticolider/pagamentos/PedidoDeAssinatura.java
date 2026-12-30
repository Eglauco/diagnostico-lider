package br.com.diagnosticolider.pagamentos;

import java.util.UUID;

/**
 * O que a pessoa quer assinar.
 *
 * @param codigo o nosso, para o provedor guardar e devolver nos avisos
 * @param plano o nome que aparece para ela na página do pagamento
 * @param precoNoProvedor o código deste preço no provedor (nulo: ele não pede cadastro, ou a equipe ainda não preencheu)
 * @param cliente o da pessoa no provedor, se ela já pagou por ele antes
 * @param aoPagar para onde ela volta depois de pagar
 * @param aoDesistir para onde ela volta se desistir
 */
public record PedidoDeAssinatura(UUID codigo, String email, String nome, String plano, Periodo periodo, int centavos, String precoNoProvedor,
		String cliente, String aoPagar, String aoDesistir) {
}
