package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.List;

/** Mesma aula, dois olhares: a pergunta fica na mensagem (seq); as respostas, aqui, e abrem quando as duas existem (abertoEm). */
record Olhares(long id, long conversaId, long seq, long criadoPor, Instant criadoEm, Instant abertoEm, List<Resposta> respostas) {

	/** texto: cifrado. */
	record Resposta(long olharesId, long contaId, byte[] texto, Instant criadaEm) {
	}

	Resposta de(long conta) {
		return respostas.stream().filter(r -> r.contaId() == conta).findFirst().orElse(null);
	}

	Resposta daOutra(long conta) {
		return respostas.stream().filter(r -> r.contaId() != conta).findFirst().orElse(null);
	}

}
