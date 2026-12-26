package br.com.diagnosticolider.mensagens;

import java.time.Instant;

/**
 * As escolhas de uma pessoa nas Mensagens. ligadas nulo: ainda não escolheu. contidaEm: denúncia em revisão, não começa conversa
 * nova. suspensaAte: a equipe pausou as mensagens dela até esta data.
 */
record Ajuste(Boolean ligadas, boolean mostrarLeitura, boolean textoNoAviso, boolean porEmail, Instant contidaEm, Instant suspensaAte) {

	static final Ajuste SEM_ESCOLHA = new Ajuste(null, false, false, true, null, null);

	boolean ligou() {
		return Boolean.TRUE.equals(ligadas);
	}

	boolean desligou() {
		return Boolean.FALSE.equals(ligadas);
	}

	boolean escolheu() {
		return ligadas != null;
	}

	boolean suspensa(Instant agora) {
		return suspensaAte != null && suspensaAte.isAfter(agora);
	}

	boolean contida() {
		return contidaEm != null;
	}

}
