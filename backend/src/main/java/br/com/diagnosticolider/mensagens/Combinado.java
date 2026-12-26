package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;

/** Um combinado: o que a pessoa disse a um colega que vai fazer, e até quando. O texto e a aula ficam na mensagem dele (seq). */
record Combinado(long id, long conversaId, long seq, long autorId, LocalDate dia, String fuso, Situacao situacao, Instant juntoEm,
		int remarcado, Instant respondidoEm, Instant perguntarEm, Instant perguntadoEm, Instant lembradoEm, Instant criadoEm) {

	enum Situacao {
		ABERTO, FEITO, AINDA_NAO, DESFEITO;

		/** Como a API escreve: "aberto", "ainda-nao". */
		String naApi() {
			return name().toLowerCase(Locale.ROOT).replace('_', '-');
		}
	}

	boolean aberto() {
		return situacao == Situacao.ABERTO;
	}

}
