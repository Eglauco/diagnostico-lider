package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.List;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.Membro;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PerfilDoLider;

/**
 * O que as perguntas das aulas trocam com o portal e o app (/api/portal/comunidade/perguntas), com a tela do mentor
 * (/api/portal/mentor) e com o painel (/api/admin/comunidade). Os ids saem sempre como texto e as datas em ISO-8601 (UTC).
 */
final class PerguntasDtos {

	private PerguntasDtos() {
	}

	/**
	 * Quem assina uma resposta. tipo: "MENTOR" (com o nome, a foto de 240 px, o foco dela e o id da página dele) ou
	 * "EQUIPE" (só o nome, "Equipe da plataforma").
	 */
	record Assinatura(String tipo, String nome, String foto, String foco, String mentor) {
	}

	// ------------------------------------------------------------------ portal

	/** A resposta como a aula mostra. resolveu: quantos marcaram "Resolveu minha dúvida"; marquei: você marcou. */
	record RespostaNaAula(String id, String texto, Instant respondidaEm, Assinatura autor, int resolveu, boolean marquei) {
	}

	/**
	 * Uma pergunta na aula. noVideo: o ponto do vídeo em segundos (nulo: nenhum). marquei: você marcou "Eu também". sua:
	 * você perguntou. resposta: nula sem resposta. para: quem responde ("MENTOR" ou "EQUIPE"). particular: só você e quem
	 * responde veem (as feitas à equipe). passada: foi passada adiante. quemVeONome: a sua escolha (nulo nas dos colegas).
	 * autor: quem perguntou, só quando a pessoa mostra o nome a todos. continuacoes: "Perguntar de novo", em ordem.
	 */
	record PerguntaAoMentor(String id, String texto, Instant criadoEm, Integer noVideo, int euTambem, boolean marquei, boolean sua,
			RespostaNaAula resposta, String para, boolean particular, boolean passada, String quemVeONome, Membro autor,
			List<PerguntaAoMentor> continuacoes) {
	}

	/**
	 * mentorResponde: algum mentor deste conteúdo tem acesso (sem isso, a equipe responde por ele). suaAula: quem lê é um
	 * mentor deste conteúdo (ele responde na tela dele, não pergunta aqui).
	 */
	record PerguntasDaAula(List<PerguntaAoMentor> perguntas, boolean mentorResponde, boolean suaAula) {
	}

	/**
	 * Uma pergunta ao mentor da aula (falar com a equipe é no Suporte). noVideo: o ponto do vídeo em segundos (nulo: sem
	 * ponto). quemVeONome: "NINGUEM" (o padrão), "MENTOR" ou "TODOS".
	 */
	record NovaPergunta(String conteudo, String aula, String texto, Integer noVideo, String quemVeONome) {

		NovaPergunta(String conteudo, String aula, String texto, Integer noVideo) {
			this(conteudo, aula, texto, noVideo, null);
		}

	}

	record DeNovo(String texto, Integer noVideo) {
	}

	record MostrarNome(String quemVeONome) {
	}

	record EuTambem(boolean marcado) {
	}

	record EuTambemFeito(int euTambem, boolean marquei) {
	}

	record Resolveu(boolean marcado) {
	}

	record ResolveuFeito(int resolveu, boolean marquei) {
	}

	/** Uma pergunta sua, com a aula em que você perguntou (nula, com o conteúdo, nas feitas à equipe fora de uma aula). */
	record MinhaPergunta(String id, String texto, Instant criadoEm, Integer noVideo, int euTambem, boolean marquei, boolean sua,
			RespostaNaAula resposta, String para, boolean particular, boolean passada, String quemVeONome, Membro autor,
			List<PerguntaAoMentor> continuacoes, String conteudo, String aula, String conteudoNome, String aulaNome) {
	}

	record MinhasPerguntas(List<MinhaPergunta> perguntas) {
	}

	/**
	 * Uma dúvida que o mentor respondeu numa aula, na página dele. id: o da pergunta (o link abre a aula nela). Sem o nome
	 * de quem perguntou. resolveu: quantos marcaram "Resolveu minha dúvida".
	 */
	record DuvidaRespondida(String id, String pergunta, String resposta, Instant respondidaEm, int resolveu, String conteudo,
			String conteudoNome, String aula, String aulaNome) {
	}

	/**
	 * O que a página do mentor mostra além do catálogo. responde: ele tem acesso e recebe as perguntas das aulas. suaPagina:
	 * quem lê é o próprio mentor. duvidas: as mais úteis primeiro. perfil: ele na comunidade (nulo: não entrou, ou quem lê
	 * não o vê, como depois de um bloqueio).
	 */
	record PaginaDoMentor(boolean responde, boolean suaPagina, List<DuvidaRespondida> duvidas, PerfilDoLider perfil) {
	}

	// ------------------------------------------------------------------ quem responde (o painel e a tela do mentor)

	/** A aula de um item da fila. conteudo: o endereço; numero: a posição da aula no conteúdo; id: o id da aula ("a12"). */
	record AulaDaFila(String conteudo, String conteudoNome, int numero, String nome, String id) {
	}

	/** Quem perguntou, quando quem responde pode saber. email: só para a equipe, nas perguntas feitas a ela. */
	record QuemPerguntou(String nome, String email, String codigo) {
	}

	/** O que já foi dito numa conversa continuada ("Perguntar de novo"). resposta: nula sem resposta. */
	record Anterior(String pergunta, Instant criadoEm, String resposta, Assinatura autor) {
	}

	/**
	 * Uma pergunta na fila. comunidade: o título da comunidade de quem perguntou. chegouEm: desde quando espera quem
	 * responde hoje. passadaPor: quem a passou adiante (nulo: ninguém). autor: nulo quando o nome não aparece. antes: a
	 * conversa até aqui (vazia na primeira pergunta). teste: quem perguntou é uma conta de teste.
	 */
	record PerguntaNaFila(String id, String texto, String comunidade, Instant criadoEm, Integer noVideo, int euTambem, Instant chegouEm,
			String passadaPor, QuemPerguntou autor, List<Anterior> antes, boolean teste) {
	}

	/**
	 * A resposta dada. respondidaPor: quem da equipe escreveu (só no painel; nulo na do mentor). podeCorrigir: quem lê
	 * assina esta resposta (ninguém mexe na do outro).
	 */
	record RespostaNaFila(String id, String texto, Instant respondidaEm, String respondidaPor, Instant editadaEm, Assinatura autor,
			int resolveu, boolean podeCorrigir) {
	}

	/**
	 * Uma aula com as perguntas sem resposta, ou uma resposta com as perguntas que ela cobre. aula: nula nas perguntas à
	 * equipe feitas fora de uma aula. daEquipe: espera a equipe (ou foi respondida por ela). particular: só quem perguntou
	 * vê a resposta. mentores: os mentores do conteúdo que têm acesso (só no painel).
	 */
	record ItemDaFila(AulaDaFila aula, List<PerguntaNaFila> perguntas, RespostaNaFila resposta, boolean daEquipe, boolean particular,
			List<String> mentores) {
	}

	record Fila(List<ItemDaFila> itens) {
	}

	/** Um conteúdo do mentor, para o filtro da tela dele. esperando: quantas perguntas sem resposta. */
	record ConteudoDoMentor(String id, String nome, int esperando) {
	}

	/** A tela do mentor. esperando: todas as perguntas sem resposta dos conteúdos dele (sem o filtro). */
	record FilaDoMentor(List<ItemDaFila> itens, List<ConteudoDoMentor> conteudos, int esperando) {
	}

	/** O número no menu do mentor. */
	record Esperando(int esperando) {
	}

	/** avisoPorEmail: "NA_HORA", "UMA_VEZ_POR_DIA" ou "DESLIGADO". */
	record AvisosDoMentor(String avisoPorEmail) {
	}

	/** perguntas: os ids (todas da mesma aula). */
	record Responder(List<String> perguntas, String texto) {
	}

	record Corrigir(String texto) {
	}

	/** O e-mail das perguntas à equipe. ligado: você recebe; alguemRecebe: pelo menos uma pessoa da equipe recebe. */
	record PerguntasPorEmail(boolean ligado, boolean alguemRecebe) {
	}

	record LigarPerguntasPorEmail(boolean ligado) {
	}

	/** Quantas perguntas esperam a equipe e quantas esperam os mentores. */
	record PerguntasEsperando(int equipe, int mentores) {
	}

	/**
	 * Os números das abas do painel da comunidade. perguntasAbertas: as que esperam a equipe; perguntasDosMentores: as que
	 * esperam um mentor; bloqueios: quantas pessoas têm bloqueio que a equipe ainda não viu.
	 */
	record Contagens(int perguntasAbertas, int denunciasAbertas, int contestacoesAbertas, int perguntasDosMentores, int bloqueios) {
	}

}
