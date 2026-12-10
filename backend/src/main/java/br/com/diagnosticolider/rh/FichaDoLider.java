package br.com.diagnosticolider.rh;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A ficha de um líder no painel do administrador (aba Desenvolvimento da empresa), tudo de verdade:
 * o resultado individual do diagnóstico e o que ele já fez no Portal do Líder. O gestor nunca vê
 * (o resultado é do líder). O id é o mesmo do líder na participação ao vivo.
 */
public record FichaDoLider(Long id, Resultado resultado, NoPortal portal) {

	/** O diagnóstico concluído: a faixa, a nota de 0 a 100 e a nota de cada dimensão, na ordem do questionário. */
	public record Resultado(UUID diagnostico, String faixa, String faixaTitulo, int pontuacao, Instant concluidoEm,
			List<Nota> dimensoes) {
	}

	public record Nota(String nome, int pontuacao) {
	}

	/**
	 * A conta no portal (nula: ainda não criou): desde quando, o último acesso, os títulos em que mexeu
	 * (o mais recente primeiro), os que pôs na Minha lista e os que avaliou bem.
	 */
	public record NoPortal(Instant contaDesde, Instant ultimoAcesso, List<ConteudoFeito> conteudos, List<String> naLista,
			List<String> gostou) {
	}

	/**
	 * Um título em que mexeu: a categoria (o nome de um item, "Palestra"), a aula onde parou (aulaNumero começa em 1; zero se só fez o
	 * desafio), a parte feita (0 a 100, contando as aulas anteriores como vistas), quando concluiu (a
	 * primeira vez: rever não muda), a última atividade e quando marcou o desafio prático como feito. As
	 * notas das avaliações dos módulos ficam na aba Avaliações, das tentativas que o servidor corrigiu.
	 */
	public record ConteudoFeito(String nome, String categoria, String aula, int aulaNumero, int aulas, int parte,
			boolean concluido, Instant concluidoEm, Instant quando, Instant desafioEm) {
	}

}
