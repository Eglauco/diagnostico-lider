package br.com.diagnosticolider.loja;

import java.util.List;

/**
 * O que o e-mail de um pedido da Store mostra (email/loja-pedido.html). Público: o Thymeleaf lê os campos.
 * linhas: os detalhes do pedido (a turma, o rastreio, o motivo). botao e link: a ação principal.
 */
public record EmailDaLoja(String resumo, String nome, String titulo, String texto, String item, String numero,
		List<String> linhas, String botao, String link, String portal) {
}
