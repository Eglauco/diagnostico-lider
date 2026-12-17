package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.List;

/**
 * O que as perguntas ao mentor trocam com o portal (/api/portal/comunidade/perguntas) e com o painel
 * (/api/admin/comunidade). Os ids saem sempre como texto e as datas em ISO-8601 (UTC).
 */
final class PerguntasDtos {

	private PerguntasDtos() {
	}

	// ------------------------------------------------------------------ portal

	/** A resposta do mentor como a aula mostra. */
	record RespostaNaAula(String texto, Instant respondidaEm) {
	}

	/**
	 * Uma pergunta na aula, sem nome e sem empresa. noVideo: o ponto do vídeo em segundos (nulo: nenhum). marquei: você
	 * marcou "Eu também". sua: você perguntou ("Sua pergunta · só você sabe que é sua"). resposta: nula sem resposta.
	 */
	record PerguntaAoMentor(String id, String texto, Instant criadoEm, Integer noVideo, int euTambem, boolean marquei, boolean sua,
			RespostaNaAula resposta) {
	}

	record PerguntasDaAula(List<PerguntaAoMentor> perguntas) {
	}

	/** noVideo: o ponto do vídeo em segundos (nulo: sem ponto). */
	record NovaPergunta(String conteudo, String aula, String texto, Integer noVideo) {
	}

	record EuTambem(boolean marcado) {
	}

	record EuTambemFeito(int euTambem, boolean marquei) {
	}

	/** Uma pergunta sua, com a aula em que você perguntou. */
	record MinhaPergunta(String id, String texto, Instant criadoEm, Integer noVideo, int euTambem, boolean marquei, boolean sua,
			RespostaNaAula resposta, String conteudo, String aula, String conteudoNome, String aulaNome) {
	}

	record MinhasPerguntas(List<MinhaPergunta> perguntas) {
	}

	// ------------------------------------------------------------------ painel

	/** A aula de um item da fila. conteudo: o endereço; numero: a posição da aula no conteúdo; id: o id da aula ("a12"). */
	record AulaDaFila(String conteudo, String conteudoNome, int numero, String nome, String id) {
	}

	/** Uma pergunta na fila. comunidade: o título da comunidade de quem perguntou. */
	record PerguntaNaFila(String id, String texto, String comunidade, Instant criadoEm, Integer noVideo, int euTambem) {
	}

	/** A resposta dada. respondidaPor: o nome de quem da equipe respondeu. */
	record RespostaNaFila(String id, String texto, Instant respondidaEm, String respondidaPor) {
	}

	/** Uma aula com as perguntas sem resposta, ou uma resposta com as perguntas que ela cobre. */
	record ItemDaFila(AulaDaFila aula, List<PerguntaNaFila> perguntas, RespostaNaFila resposta) {
	}

	record Fila(List<ItemDaFila> itens) {
	}

	/** perguntas: os ids (todas da mesma aula). */
	record Responder(List<String> perguntas, String texto) {
	}

	record Corrigir(String texto) {
	}

	/** Os números das abas do painel da comunidade. */
	record Contagens(int perguntasAbertas, int denunciasAbertas, int contestacoesAbertas) {
	}

}
