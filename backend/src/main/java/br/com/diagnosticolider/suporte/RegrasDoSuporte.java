package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.OptionalLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * Os números e os nomes do Suporte que o servidor, o site, o app e o painel precisam dizer igual. Os limites que a tela também mostra
 * estão em frontend/src/app/portal/suporte/regras-do-suporte.ts e em app/src/dominio/suporte.ts: mude os três juntos.
 */
final class RegrasDoSuporte {

	/** Uma mensagem, dos dois lados. */
	static final int TEXTO = 4_000;

	static final int NOTA = 2_000;

	static final int COMENTARIO = 1_000;

	/** O líder reabre o mesmo atendimento, e avalia, por este tempo depois do fim. */
	static final Duration REABRIR_ATE = Duration.ofDays(7);

	/** "Vamos encerrar": quanto tempo o líder tem para responder depois do aviso de quem atende. */
	static final Duration AVISO_DE_FIM = Duration.ofMinutes(5);

	/** O aviso do sistema, quando ninguém encerrou uma conversa parada há dias, dá mais tempo. */
	static final Duration AVISO_DE_FIM_DO_SISTEMA = Duration.ofHours(1);

	/** Um recado que já esperou isto de expediente passa a valer como quem espera na tela. */
	static final Duration RECADO_ATRASADO = Duration.ofHours(2);

	/** Quem atende assumiu e não escreveu: a conversa volta para o começo da fila. */
	static final Duration SEM_PRIMEIRA_RESPOSTA = Duration.ofMinutes(10);

	/** No tempo de conversa, um silêncio conta até aqui: a noite entre uma pergunta e a resposta não é atendimento. */
	static final Duration SILENCIO_QUE_CONTA = Duration.ofMinutes(10);

	/** A partir daqui, a nota pede a atenção da equipe. */
	static final int NOTA_BAIXA = 6;

	/** O NPS só aparece com pelo menos estas notas; o de uma pessoa, com estas. */
	static final int NOTAS_PARA_O_NPS = 10;

	static final int NOTAS_PARA_O_DA_PESSOA = 30;

	/** Atendimentos que uma conta abre por dia: mais do que isto é engano ou abuso. */
	static final int ABERTOS_POR_DIA = 15;

	/** "2026-000123", "2026.000123", "#123" e "123" são o mesmo atendimento. */
	private static final Pattern PROTOCOLO = Pattern.compile("#?\\s*(?:20\\d{2}\\s*[-./ ]\\s*|20\\d{2}(?=\\d{6}))?0*(\\d{1,12})");

	private RegrasDoSuporte() {
	}

	/** A hora com a precisão do banco (microssegundos): o que se grava e o que se relê dão a mesma marca no registro. */
	static Instant agora(Clock clock) {
		return clock.instant().truncatedTo(ChronoUnit.MICROS);
	}

	/** O número que o líder anota: o ano em que abriu e o id. */
	static String protocolo(long id, Instant abertoEm) {
		return String.format(Locale.ROOT, "%d-%06d", abertoEm.atZone(Datas.FUSO).getYear(), id);
	}

	/** O atendimento que a pessoa digitou, de qualquer jeito que ela escreva o protocolo. */
	static OptionalLong doProtocolo(String digitado) {
		Matcher m = PROTOCOLO.matcher(digitado == null ? "" : digitado.strip());
		return m.matches() ? OptionalLong.of(Long.parseLong(m.group(1))) : OptionalLong.empty();
	}

}
