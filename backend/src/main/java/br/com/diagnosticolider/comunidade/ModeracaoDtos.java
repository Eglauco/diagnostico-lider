package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.List;

/**
 * O que as denúncias e a moderação trocam com o portal (/api/portal/comunidade) e com o painel
 * (/api/admin/comunidade). Os ids saem sempre como texto e as datas em ISO-8601 (UTC).
 */
final class ModeracaoDtos {

	private ModeracaoDtos() {
	}

	// ------------------------------------------------------------------ portal

	/** alvo: "post", "resposta", "perfil" ou "pergunta"; id: o dele, ou o código do perfil. nota: opcional. */
	record Denunciar(String alvo, String id, String motivo, String nota) {
	}

	/** denuncia: o id da decisão (o do link do aviso). */
	record Contestar(String denuncia, String argumento) {
	}

	/** O pedido de revisão do autor. situacao: "ABERTA", "RESTAURADO" ou "MANTIDO". decididaEm: nulo enquanto aberta. */
	record ContestacaoDoAutor(String argumento, Instant criadaEm, String situacao, Instant decididaEm) {
	}

	/**
	 * A página da denúncia de uma publicação sua (só para quem escreveu). alvo: "post", "resposta", "perfil", "pergunta" ou "mensagens"
	 * (a equipe pausou as mensagens da pessoa: pausadaAte diz até quando, e o ano 9999 é "até a equipe liberar"). motivo:
	 * o id ("assedio"). situacao: "ABERTA", "MANTIDO" ou "REMOVIDO"; decisao: o mesmo em minúsculas ("removido",
	 * "mantido"; nulo enquanto aberta). contestavelAte: só nas removidas. podeContestar: ainda dá para pedir a revisão
	 * (removida, dentro do prazo e sem pedido feito). liberadaEm: a equipe acabou com a pausa antes do prazo.
	 * outraPausaAte: outra decisão deixa as mensagens pausadas depois desta (nulo: nenhuma). explicacao: o que a equipe contou, além
	 * do motivo (nulo: nada).
	 */
	record Moderacao(String id, String alvo, String trecho, String motivo, String motivoNome, String situacao, String decisao,
			Instant decididaEm, Instant contestavelAte, boolean podeContestar, ContestacaoDoAutor contestacao, Instant pausadaAte,
			Instant liberadaEm, Instant outraPausaAte, String explicacao) {
	}

	// ------------------------------------------------------------------ painel

	/** Quem escreveu o que foi denunciado (codigo: o do perfil na comunidade; nulo se a pessoa saiu). suspensa: a conta está suspensa. */
	record AutorDenunciado(String nome, String codigo, boolean suspensa) {
	}

	/**
	 * Uma denúncia no painel. tipo: "post", "comentario" (uma resposta), "perfil", "pergunta" ou "mensagens". onde: "no mural", "em
	 * Delegar sem medo", "na aula 2 de Delegar sem medo", "no perfil" ou "nas mensagens". mensagens: quantas foram marcadas (só em "mensagens"; o texto a equipe abre à
	 * parte, e cada leitura fica registrada). pausa: por quanto tempo as mensagens foram pausadas ("7", "30" ou "sem-prazo");
	 * liberadaEm e liberadaPor: a equipe acabou com a pausa antes. notas: o que quem denunciou escreveu. recebida: a primeira; prazo:
	 * até quando rever. ocultoNaHora: o motivo escondeu o alvo de todos na hora (nas mensagens, a pessoa não começa conversas novas
	 * até a decisão). situacao: "aberta", "mantido", "removido" ou "restaurado"
	 * (removido e desfeito pela contestação). decididaEm, decididaPor (o nome de quem decidiu no painel) e notaDaDecisao
	 * (só para a equipe): nulos enquanto aberta. explicacao: o que a equipe contou a quem publicou ou a quem denunciou. teste: é na
	 * comunidade das contas de teste.
	 */
	record DenunciaNoPainel(String id, String motivo, String motivoNome, String comunidade, AutorDenunciado autor, String tipo,
			String onde, String trecho, List<String> notas, int pessoas, Instant recebida, Instant prazo, boolean ocultoNaHora,
			String situacao, Instant decididaEm, String decididaPor, String notaDaDecisao, String explicacao, int mensagens, String pausa,
			Instant liberadaEm, String liberadaPor, boolean teste) {
	}

	record Denuncias(List<DenunciaNoPainel> denuncias) {
	}

	/**
	 * decisao: "manter" ou "remover". nota: opcional, só para a equipe. prazo: só ao remover mensagens, por quanto tempo a pessoa
	 * fica sem trocar mensagens ("7", "30" ou "sem-prazo"). explicacao: opcional; ao remover, vai para quem publicou; ao manter, para
	 * quem denunciou.
	 */
	record Decisao(String decisao, String nota, String prazo, String explicacao) {
	}

	/**
	 * Uma contestação no painel. denuncia: o id da denúncia; decisao: a que está sendo contestada ("removido"). prazo:
	 * até quando a equipe decide (24 horas). situacao: "aberta", "restaurado" ou "mantido". tipo, pausa e teste: como na denúncia.
	 */
	record ContestacaoNoPainel(String id, String denuncia, String comunidade, AutorDenunciado autor, String tipo, String decisao,
			String motivoNome, String trecho, String argumento, Instant recebida, Instant prazo, String situacao, int mensagens, String pausa,
			boolean teste) {
	}

	record Contestacoes(List<ContestacaoNoPainel> contestacoes) {
	}

	/** decisao: "restaurar" ou "manter". */
	record DecisaoDaContestacao(String decisao) {
	}

	/**
	 * Quem foi bloqueado por outros líderes nos últimos 90 dias. codigo: o do perfil; pessoas: quantas bloquearam (nunca quem);
	 * novos: os bloqueios que a equipe ainda não viu.
	 */
	record PessoaBloqueada(String codigo, String nome, int pessoas, Instant ultimoEm, int novos, boolean suspensa, boolean teste) {
	}

	record Bloqueios(List<PessoaBloqueada> pessoas) {
	}

	/** motivo: o id da regra descumprida ("assedio"). explicacao: o que a pessoa fez; vai no e-mail que ela recebe. */
	record Suspender(String motivo, String explicacao) {
	}

	/** Uma conta suspensa hoje. id: o da suspensão (para desfazer); por: quem da equipe decidiu. */
	record ContaSuspensa(String id, String codigo, String nome, String email, String motivoNome, String explicacao, Instant em, String por,
			boolean teste) {
	}

	record Suspensas(List<ContaSuspensa> contas) {
	}

	/** Os e-mails do plantão (de usuários ativos do painel). substituta: opcional. */
	record Plantao(String titular, String substituta) {
	}

}
