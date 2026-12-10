package br.com.diagnosticolider.portal;

import java.time.DayOfWeek;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Os avisos do Portal do Líder (app.avisos). O resumo semanal por e-mail ("Sua semana") só sai com
 * {@code ativo} (RESUMO_SEMANAL_ATIVO=true, no Railway): localmente fica desligado, porque o e-mail de
 * desenvolvimento sai de verdade (desviado para o dono).
 */
@ConfigurationProperties("app.avisos")
record AvisosProperties(ResumoSemanal resumoSemanal) {

	AvisosProperties {
		resumoSemanal = resumoSemanal == null ? new ResumoSemanal(false, null, null, null, null, null) : resumoSemanal;
	}

	/**
	 * dia e hora: quando começa a sair (no horário de Brasília); vale até o fim do dia seguinte, para o
	 * servidor fora do ar na hora certa não perder a semana. lote: quantos e-mails por rodada (a cada 10
	 * minutos). pausa: entre um e-mail e outro (o Resend aceita poucos por segundo). teto: quantos resumos
	 * saem por dia, no máximo (0: sem teto), para sobrar cota para o código de acesso e os PDFs; o que passar
	 * fica para o dia seguinte, a partir da mesma hora.
	 */
	record ResumoSemanal(boolean ativo, DayOfWeek dia, Integer hora, Integer lote, Duration pausa, Integer teto) {

		ResumoSemanal {
			dia = dia == null ? DayOfWeek.MONDAY : dia;
			hora = hora == null ? 7 : Math.clamp(hora, 0, 23);
			lote = lote == null || lote <= 0 ? 100 : lote;
			pausa = pausa == null || pausa.isNegative() ? Duration.ofMillis(600) : pausa;
			teto = teto == null || teto < 0 ? 0 : teto;
		}

	}

}
