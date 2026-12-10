package br.com.diagnosticolider.portal;

/**
 * O e-mail que a equipe do painel recebe quando pede um código do portal (para criar o acesso ou
 * trocar a senha): ela não precisa dele, porque entra com o e-mail e a senha do painel.
 * nome: o primeiro nome (null se o painel não tiver); portal e painel: os endereços completos.
 */
public record AvisoEquipeEmail(String nome, boolean cadastro, String portal, String painel) {
}
