package br.com.diagnosticolider.relatorio;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Uma página que o navegador já montou para virar PDF aqui (o relatório do líder: a mesma página da
 * impressão). O HTML e o CSS chegam do navegador e passam por {@link HtmlSeguro} antes do Chrome; o
 * papel, as fontes e o rodapé de cada folha ficam com o servidor.
 *
 * @param titulo o título do PDF (aparece na aba ao abrir) e a base do nome do arquivo
 * @param rodape o texto do rodapé de cada folha, à esquerda (à direita vai "Página 1 de 3")
 * @param html o corpo da página
 * @param css o estilo da página
 */
public record PaginaParaPdf(
		@NotBlank @Size(max = 200) String titulo,
		@NotBlank @Size(max = 300) String rodape,
		@NotBlank @Size(max = 2_000_000) String html,
		@NotBlank @Size(max = 200_000) String css) {
}
