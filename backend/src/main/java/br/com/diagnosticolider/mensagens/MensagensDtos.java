package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import br.com.diagnosticolider.comunidade.LideresDaComunidade.Lider;

/**
 * O que as Mensagens trocam com o site e o app (/api/portal/mensagens). A conversa é sempre o código do perfil da outra pessoa. Os
 * tipos se repetem em frontend/src/app/portal/mensagens/tipos-das-mensagens.ts e em app/src/dominio/mensagens.ts: mude os três
 * juntos.
 */
final class MensagensDtos {

	private MensagensDtos() {
	}

	// ------------------------------------------------------------------ o que o servidor manda

	/** O número do ícone. disponivel falso: a pessoa não vê o ícone nem as entradas (a equipe, ou as mensagens fora do ar). */
	record Contador(int conversas, int pedidos, int total, boolean disponivel) {

		static final Contador NAO_USA = new Contador(0, 0, 0, false);

		static Contador de(int conversas, int pedidos) {
			return new Contador(conversas, pedidos, conversas + pedidos, true);
		}
	}

	/**
	 * ligadas nulo: ainda não escolheu. suspensaAte: a equipe pausou as mensagens da pessoa (o ano 9999 é "até a equipe liberar").
	 * decisao: a página /comunidade/moderacao/{id} com o motivo. Uma denúncia em revisão não aparece aqui: a pessoa só fica sabendo
	 * da decisão.
	 */
	record Ajustes(Boolean ligadas, boolean mostrarLeitura, boolean textoNoAviso, boolean porEmail, boolean aceitouRegras,
			Instant suspensaAte, String decisao) {
	}

	/** De onde veio o pedido. tipo: "tema" (do perfil) ou "post" (uma conversa do mural; texto é o começo dela). */
	record Sobre(String tipo, String texto, String post) {
	}

	/** lida: a outra pessoa já leu a minha última (só se os dois mostram; senão nulo). */
	record Ultima(long seq, boolean minha, String tipo, String resumo, Instant em, boolean apagada, Boolean lida) {
	}

	/** Uma linha da lista. pessoa nula: a conta foi excluída. novidade: "aceitou" ou "olhares". bloqueada: eu bloqueei esta pessoa. */
	record Item(String codigo, Lider pessoa, String nome, String situacao, Sobre sobre, Ultima ultima, String novidade, int naoLidas,
			boolean marcadaNaoLida, boolean silenciada, boolean fixada, boolean arquivada, String rascunho, int combinadosAbertos,
			Instant em, long versao, boolean bloqueada) {
	}

	record Eu(String codigo, String nome, boolean mentor) {
	}

	/** O cartão "É hoje": um combinado meu para contar como foi, ou de um colega para perguntar. */
	record Hoje(String codigo, Lider pessoa, String nome, CombinadoNaTela combinado) {
	}

	record Inicio(Eu eu, Ajustes ajustes, Contador contador, List<Item> conversas, List<Hoje> hoje) {
	}

	record ConteudoEmComum(String slug, String nome) {
	}

	/** O que os dois já mostram no perfil e têm igual. */
	record EmComumNaTela(List<String> temas, List<ConteudoEmComum> conteudos, String momento, boolean conversaramNoMural) {
	}

	/**
	 * A conversa aberta. mensagens: em ordem, sempre até o fim. lidaAte: até onde eu tinha lido antes de abrir. recebe: a outra pessoa
	 * está recebendo mensagens (falso: o perfil dela não se abre por aqui, qualquer que seja o motivo).
	 */
	record ConversaAberta(String codigo, Lider pessoa, String nome, String situacao, Sobre sobre, String impedimento, String frase,
			boolean recebe, long versao, List<MensagemNaTela> mensagens, boolean temAntes, long lidaAte, Long lidaPelaOutra, boolean silenciada,
			boolean fixada, boolean arquivada, String rascunho, boolean bloqueada, List<CombinadoNaTela> combinados,
			List<TrechoNaTela> aulas, List<String> temas, EmComumNaTela emComum, Instant naComunidadeDesde, int ajudou) {
	}

	/** O começo de uma mensagem citada. */
	record Citada(long seq, boolean minha, String tipo, String resumo, boolean apagada) {
	}

	record ReacaoNaTela(String reacao, boolean minha) {
	}

	/** nome nulo: a aula saiu do ar. segundos nulo: a aula toda. aula nula: o conteúdo todo. */
	record TrechoNaTela(String conteudo, String conteudoNome, String aula, Integer numero, String nome, Integer segundos) {
	}

	/** seq: a mensagem em que ele foi combinado (para voltar a ela). */
	record CombinadoNaTela(String id, boolean meu, String texto, LocalDate dia, Instant criadoEm, TrechoNaTela trecho, String situacao,
			boolean junto, int remarcado, Instant respondidoEm, long seq) {
	}

	/** O que a pessoa contou naquele momento: fica na mensagem, mesmo que o combinado mude depois. */
	record ComoFoi(String como, String aconteceu, String diferente, LocalDate dia) {
	}

	record RespostaDosOlhares(String texto, Instant em) {
	}

	/** outraResposta com o texto nulo: ela já respondeu, e abre quando eu responder. */
	record OlharesNaTela(String id, boolean meu, String pergunta, TrechoNaTela trecho, Instant abertoEm, RespostaDosOlhares minhaResposta,
			RespostaDosOlhares outraResposta) {
	}

	/**
	 * Uma mensagem. texto: só nas de texto e nos trechos (os cartões trazem o deles). combinado: também na "como-foi", com o
	 * combinado como ele está agora. guardada: apagada há pouco, ainda pode entrar numa denúncia. alerta: só nas que recebi
	 * ("link", "pix", "fora" ou "ofensa").
	 */
	record MensagemNaTela(long seq, String chave, boolean minha, String tipo, String texto, Instant em, boolean editada, boolean apagada,
			boolean contaExcluida, boolean guardada, Instant editavelAte, Citada responde, List<ReacaoNaTela> reacoes, TrechoNaTela trecho,
			CombinadoNaTela combinado, ComoFoi comoFoi, OlharesNaTela olhares, String alerta) {
	}

	/**
	 * A resposta de tudo o que grava. item nulo: a conversa não está (mais) na lista. versao: a da conversa depois desta gravação ou,
	 * numa repetida, a da mensagem.
	 */
	record Gravada(long versao, String situacao, MensagemNaTela mensagem, Item item) {
	}

	record PaginaDeMensagens(List<MensagemNaTela> mensagens, boolean temAntes) {
	}

	record SituacaoNaTela(String situacao, String impedimento, String frase, boolean recebe) {
	}

	/** O que mudou desde uma versão. recarregar: mudou demais; peça a conversa de novo. */
	record Mudancas(long versao, boolean recarregar, String situacao, String impedimento, String frase, boolean recebe, Long lidaPelaOutra,
			List<MensagemNaTela> mensagens) {
	}

	record TemaComGente(String nome, int lideres) {
	}

	record Alguem(Lider pessoa, String motivo, String situacao) {
	}

	/**
	 * Com quem começar uma conversa. impedimento e frase: por que não dá para começar nenhuma agora (as listas vêm vazias) ou, com
	 * "so-conhecidos", por que só aparece quem já se falou no mural.
	 */
	record ParaQuem(String impedimento, String frase, List<TemaComGente> temas, String tema, List<Alguem> doTema, List<Alguem> jaConversaram,
			List<Alguem> achadas) {

		static ParaQuem de(QuemPodeEscrever.Parada p, List<Alguem> jaConversaram, List<Alguem> achadas) {
			return new ParaQuem(p.impedimento().naApi(), p.frase(), List.of(), null, List.of(), jaConversaram, achadas);
		}
	}

	/** Uma mensagem achada. texto: o pedaço em volta do que a pessoa procurou. */
	record Achada(String codigo, Lider pessoa, String nome, long seq, boolean minha, String texto, Instant em) {
	}

	record Busca(List<Item> pessoas, List<Achada> mensagens) {
	}

	record PerguntaSugerida(String pergunta) {
	}

	// ------------------------------------------------------------------ o que o servidor recebe

	/** Só o que veio muda. aceitoAsRegras: "Ao ativar, você aceita as regras da comunidade". */
	record Ajustar(Boolean ligadas, Boolean mostrarLeitura, Boolean textoNoAviso, Boolean porEmail, Boolean aceitoAsRegras) {
	}

	/**
	 * Uma mensagem nova. chave: o id que o aparelho deu (mandar de novo devolve a mesma). tipo: "texto", "trecho", "combinado" ou
	 * "olhares". tema e post: só no pedido. dia e fuso: o combinado. resposta: a minha, nos dois olhares.
	 */
	record Escrever(String chave, String tipo, String texto, Long respondeA, String tema, String post, String conteudo, String aula,
			Integer segundos, String dia, String fuso, String resposta) {
	}

	record Editar(String texto) {
	}

	record Reagir(String reacao) {
	}

	record Leitura(Long ate) {
	}

	record Opcoes(Boolean silenciada, Boolean fixada, Boolean arquivada, Boolean naoLida) {
	}

	record Rascunho(String texto) {
	}

	record Junto(Boolean junto) {
	}

	/** como: "feito", "ainda-nao", "remarcado" (com o dia novo) ou "desfeito". */
	record ContarComoFoi(String chave, String como, String aconteceu, String diferente, String dia, String fuso) {
	}

	record ResponderOlhares(String texto) {
	}

	/** mensagens: as que a pessoa marcou (a equipe só vê estas). bloquear: também bloqueia quem mandou. */
	record DenunciarMensagens(String motivo, String nota, List<Long> mensagens, Boolean bloquear) {
	}

}
