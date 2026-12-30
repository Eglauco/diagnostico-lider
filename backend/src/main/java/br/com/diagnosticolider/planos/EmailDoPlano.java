package br.com.diagnosticolider.planos;

import java.util.List;

/**
 * O e-mail do plano (email/plano.html).
 *
 * @param resumo o que aparece ao lado do assunto, na caixa de entrada
 * @param quadro o título do quadro (nulo: sem quadro)
 * @param linhas uma por linha, dentro do quadro
 * @param botao nulo: sem botão (a conta suspensa não entra)
 * @param rodape por que a pessoa recebeu
 * @param meuPlano o endereço do Meu plano (nulo: a pessoa não entra)
 */
record EmailDoPlano(String resumo, String nome, String titulo, String texto, String quadro, List<String> linhas, String botao, String link,
		String rodape, String meuPlano, String termos) {
}
