package br.com.diagnosticolider.comunidade;

/**
 * O que o e-mail ao plantão mostra (email/comunidade-plantao.html): só o motivo, a comunidade, o prazo e o link do
 * painel, nunca o texto denunciado. Público: o Thymeleaf lê os campos.
 */
public record EmailDoPlantao(String resumo, String titulo, String explicacao, String motivo, String comunidade, String prazo, String link) {
}
