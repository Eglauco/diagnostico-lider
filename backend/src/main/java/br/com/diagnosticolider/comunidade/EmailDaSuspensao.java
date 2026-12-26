package br.com.diagnosticolider.comunidade;

/**
 * O que o e-mail da conta suspensa diz (email/conta-suspensa). nome: o primeiro; voltou: a suspensão foi desfeita (sem regra nem explicação);
 * excluirConta: quem não entra mais ainda pode excluir a conta por ali.
 */
public record EmailDaSuspensao(String nome, boolean voltou, String regra, String explicacao, String excluirConta, String portal) {
}
