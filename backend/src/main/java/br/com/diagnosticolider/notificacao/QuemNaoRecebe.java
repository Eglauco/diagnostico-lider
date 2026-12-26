package br.com.diagnosticolider.notificacao;

/** Os endereços que não recebem e-mail nenhum: os das contas de teste, que não existem de verdade. */
public interface QuemNaoRecebe {

	boolean naoRecebe(String email);

}
