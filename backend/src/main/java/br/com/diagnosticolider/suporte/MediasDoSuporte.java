package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;

/** Os números de que a fila precisa: quanto dura uma conversa e quanto se esperou hoje. Refeitos no máximo uma vez por minuto. */
@Component
class MediasDoSuporte {

	/** A espera média só aparece com pelo menos estes atendimentos: a de um só não diz nada. */
	private static final int MINIMO = 3;

	private static final Duration VALE = Duration.ofMinutes(1);

	/** duracao: em segundos. espera: em segundos (nula: poucos atendimentos). deHoje: falso quando é a dos últimos 7 dias. */
	record Medias(double duracao, Integer espera, boolean deHoje) {
	}

	private record Soma(long soma, int quantas) {
	}

	private record Lida(Medias medias, Instant quando) {
	}

	private final JdbcClient banco;

	private final Clock clock;

	private volatile Lida lida;

	MediasDoSuporte(JdbcClient banco, Clock clock) {
		this.banco = banco;
		this.clock = clock;
	}

	Medias agora() {
		Instant agora = clock.instant();
		Lida l = lida;
		if (l == null || l.quando().plus(VALE).isBefore(agora)) {
			l = new Lida(ler(agora), agora);
			lida = l;
		}
		return l.medias();
	}

	/** Uma conversa conta até uma hora: uma só, muito comprida, não muda a espera de todo mundo. */
	private Medias ler(Instant agora) {
		Soma conversas = banco.sql("""
				select coalesce(sum(least(u.conversa, 3600)), 0) as soma, count(*) as quantas from (
				    select conversa from suporte_atendimento
				     where encerrado_em > :desde and conversa > 0 and not teste and fim <> 'DESISTENCIA' order by encerrado_em desc limit 100) u
				""").param("desde", BancoDoSuporte.data(agora.minus(Duration.ofDays(30)))).query((rs, n) -> new Soma(rs.getLong("soma"), rs.getInt("quantas"))).single();
		Instant hoje = LocalDate.ofInstant(agora, Datas.FUSO).atStartOfDay(Datas.FUSO).toInstant();
		Soma deHoje = esperas(hoje);
		Soma espera = deHoje.quantas() >= MINIMO ? deHoje : esperas(agora.minus(Duration.ofDays(7)));
		Integer media = espera.quantas() >= MINIMO ? (int) (espera.soma() / espera.quantas()) : null;
		return new Medias(ContaDaEspera.duracao(conversas.soma(), conversas.quantas()), media, deHoje.quantas() >= MINIMO);
	}

	/** Só de quem esperou na tela: um recado deixado à noite não diz quanto se espera na fila. */
	private Soma esperas(Instant desde) {
		return banco.sql("""
				select coalesce(sum(espera), 0) as soma, count(*) as quantas from suporte_atendimento
				 where assumido_em >= :desde and espera is not null and not recado and not teste
				""").param("desde", BancoDoSuporte.data(desde)).query((rs, n) -> new Soma(rs.getLong("soma"), rs.getInt("quantas"))).single();
	}

}
