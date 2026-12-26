package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

/**
 * Uma mensagem como está no banco (texto cifrado). autorId nulo: a conta de quem escreveu foi excluída. ligadaA: o combinado que
 * um "Como foi?" responde. soAutor: só quem escreveu vê (o "Como foi?" quando a outra pessoa não recebe mais mensagens).
 */
record Guardada(long conversaId, long seq, UUID chave, Long autorId, Tipo tipo, byte[] texto, Long respondeSeq, String conteudo,
		String aula, Integer segundos, Long ligadaA, Instant criadaEm, Instant editadaEm, Instant apagadaEm, Instant guardadaAte,
		boolean soAutor, long versao) {

	enum Tipo {
		TEXTO, TRECHO, COMBINADO, COMO_FOI, OLHARES;

		/** Como a API escreve: "texto", "como-foi". */
		String naApi() {
			return name().toLowerCase(Locale.ROOT).replace('_', '-');
		}
	}

	boolean apagada() {
		return apagadaEm != null;
	}

	boolean de(long conta) {
		return Long.valueOf(conta).equals(autorId);
	}

	/** Tem o que mostrar à equipe: um texto ou uma aula. */
	boolean temConteudo() {
		return texto != null || conteudo != null;
	}

	/** Apagada há pouco: não aparece mais para ninguém, mas ainda pode entrar numa denúncia de quem a recebeu. */
	boolean guardadaParaDenuncia(Instant agora) {
		return apagada() && temConteudo() && guardadaAte != null && guardadaAte.isAfter(agora);
	}

}
