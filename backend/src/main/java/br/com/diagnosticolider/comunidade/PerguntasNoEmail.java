package br.com.diagnosticolider.comunidade;

import java.util.List;

/**
 * O que o template email/perguntas-das-aulas.html usa (o e-mail do mentor e o da equipe). Público porque o Thymeleaf lê
 * os campos por reflexão.
 *
 * @param titulo      "2 perguntas novas nas suas aulas"
 * @param abertura    a frase embaixo do título
 * @param perguntas   as primeiras perguntas (o resto fica em mais)
 * @param mais        quantas não couberam no e-mail (0: nenhuma)
 * @param link        a tela de responder
 * @param rodape      por que a pessoa recebe
 * @param preferencia o link para mudar a frequência
 */
public record PerguntasNoEmail(String titulo, String abertura, List<Linha> perguntas, int mais, String link, String rodape,
		String preferencia) {

	/** Uma pergunta: onde ("Feedback que move, Situação e impacto"), o texto e a nota ("continua uma conversa"; nula). */
	public record Linha(String onde, String texto, String nota) {
	}

}
