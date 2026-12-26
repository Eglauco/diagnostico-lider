package br.com.diagnosticolider.suporte;

import java.time.Instant;
import java.util.UUID;

import br.com.diagnosticolider.suporte.Atendimento.Quem;

/**
 * Uma mensagem de um atendimento, como está no banco (o texto cifrado). Nunca muda nem some enquanto o atendimento existir: o que um
 * leu, o outro também leu, e o registro para auditoria aponta para ela.
 */
record MensagemDoSuporte(long atendimentoId, long seq, UUID chave, Quem autor, Long usuarioId, String autorNome, Tipo tipo, byte[] texto,
		Imagem imagem, Aviso aviso, Instant criadaEm) {

	enum Tipo {

		TEXTO, IMAGEM,

		/** Uma linha no meio da conversa: o que aconteceu ({@link Aviso}). */
		AVISO

	}

	/** chave: o nome do arquivo na S3 (nula: a imagem já foi apagada). */
	record Imagem(String chave, int largura, int altura) {
	}

	/** O que aconteceu, com a frase de cada lado. %s: o nome de quem atende (ou "às 14h35", em VAI_ENCERRAR). */
	enum Aviso {

		ENTROU("%s entrou na conversa", "%s assumiu"),
		TROCOU("%s assumiu a conversa e já tem o histórico", "%s assumiu a conversa"),
		VOLTOU("Você voltou para a fila, com prioridade. Quem assumir já vê tudo o que você escreveu", "Voltou para a fila"),
		REABRIU("Você continuou a conversa", "O líder continuou a conversa"),
		CONTINUOU("%s voltou a falar com você", "%s voltou a falar com o líder"),
		PERGUNTOU("%s perguntou se resolveu", "%s perguntou se resolveu"),
		AINDA_NAO("Você ainda precisa de ajuda", "O líder ainda precisa de ajuda"),
		VAI_ENCERRAR("Sem a sua resposta, esta conversa encerra %s. Escreva para continuar", "Avisado: encerra %s sem resposta"),
		RESOLVIDO("Atendimento encerrado", "Encerrado como resolvido"),
		NAO_RESOLVIDO("Atendimento encerrado", "Encerrado sem resolver"),
		INATIVIDADE("Encerramos porque ficamos sem a sua resposta", "Encerrado por falta de resposta"),
		DESISTENCIA("Você saiu da fila", "O líder saiu da fila");

		private final String paraOLider;

		private final String paraAEquipe;

		Aviso(String paraOLider, String paraAEquipe) {
			this.paraOLider = paraOLider;
			this.paraAEquipe = paraAEquipe;
		}

		String paraOLider(String nome) {
			return frase(paraOLider, nome);
		}

		String paraAEquipe(String nome) {
			return frase(paraAEquipe, nome);
		}

		private static String frase(String modelo, String nome) {
			return modelo.contains("%s") ? modelo.formatted(nome == null ? "A equipe" : nome) : modelo;
		}

	}

	/** Conta como novidade para o líder e toca o celular dele (a mesma regra está em {@link BancoDoSuporte#novasParaOLider}). */
	boolean chamaOLider() {
		return switch (autor) {
			case EQUIPE -> aviso != Aviso.VOLTOU;
			case SISTEMA -> aviso == Aviso.VAI_ENCERRAR || aviso == Aviso.INATIVIDADE;
			case LIDER -> false;
		};
	}

	/** De qual atendimento e lugar é o texto: um texto copiado para outra linha não abre. */
	static String contexto(long atendimento, long seq) {
		return "suporte:" + atendimento + ":" + seq;
	}

	static String contextoDaNota(long atendimento, long nota) {
		return "suporte-nota:" + atendimento + ":" + nota;
	}

	static String contextoDaAvaliacao(long atendimento, int numero) {
		return "suporte-avaliacao:" + atendimento + ":" + numero;
	}

	@Override
	public String toString() {
		return "MensagemDoSuporte[" + atendimentoId + ":" + seq + " " + autor + " " + tipo + "]";
	}

}
