package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.portal.DiaDoResumo;
import br.com.diagnosticolider.suporte.HorarioDoSuporte.Intervalo;

/**
 * As escolhas da equipe para o Suporte inteiro e o horário de atendimento. Lidos a cada chamada, valem alguns segundos na memória. Quem
 * muda é o {@link PainelDosAjustes}.
 */
@Component
class AjustesDoSuporte {

	/** Os prazos de inatividade em minutos (encerraSozinhoEm 0: nunca); as guardas, em meses. */
	record Geral(boolean ligado, Instant fechadoDesde, Instant fechadoAte, Instant abertoDesde, Instant abertoAte, String aviso, boolean fechaNosFeriados,
			int lembrarEm, int podeEncerrarEm, int encerraSozinhoEm, int porPessoa, boolean emailAoLider, boolean emailAEquipe, int guardaDaConversa,
			int guardaDasImagens, Instant alteradoEm, String alteradoPor) {
	}

	/** Um dia diferente dos outros. semana: um feriado em que a equipe atende no horário de sempre. Sem isso, abre nulo é um dia fechado. */
	record DiaDiferente(LocalDate dia, Integer abre, Integer fecha, String motivo, boolean semana) {
	}

	record DeAgora(Geral geral, HorarioDoSuporte horario, List<DiaDiferente> dias) {
	}

	private static final Duration VALE = Duration.ofSeconds(5);

	private record Lido(DeAgora deAgora, Instant quando) {
	}

	private final JdbcClient banco;

	private final Clock clock;

	private volatile Lido lido;

	AjustesDoSuporte(JdbcClient banco, Clock clock) {
		this.banco = banco;
		this.clock = clock;
	}

	DeAgora agora() {
		Instant agora = clock.instant();
		Lido l = lido;
		if (l == null || l.quando().plus(VALE).isBefore(agora)) {
			l = new Lido(ler(), agora);
			lido = l;
		}
		return l.deAgora();
	}

	Geral geral() {
		return agora().geral();
	}

	HorarioDoSuporte horario() {
		return agora().horario();
	}

	/** Agora e de novo depois do commit: quem leu no meio tempo guardou na memória o que valia antes. */
	void esquecer() {
		lido = null;
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					lido = null;
				}
			});
		}
	}

	/** Direto do banco, sem a memória. */
	DeAgora ler() {
		Geral g = banco.sql("select * from suporte_geral where id = 1")
			.query((rs, n) -> new Geral(rs.getBoolean("ligado"), BancoDoSuporte.instante(rs, "fechado_desde"), BancoDoSuporte.instante(rs, "fechado_ate"),
					BancoDoSuporte.instante(rs, "aberto_desde"), BancoDoSuporte.instante(rs, "aberto_ate"), rs.getString("aviso"), rs.getBoolean("fecha_nos_feriados"), rs.getInt("lembrar_em"), rs.getInt("pode_encerrar_em"),
					rs.getInt("encerra_sozinho_em"), rs.getInt("por_pessoa"), rs.getBoolean("email_ao_lider"), rs.getBoolean("email_a_equipe"),
					rs.getInt("guarda_da_conversa"), rs.getInt("guarda_das_imagens"), BancoDoSuporte.instante(rs, "alterado_em"),
					rs.getString("alterado_por")))
			.single();
		Map<DayOfWeek, List<Intervalo>> semana = new EnumMap<>(DayOfWeek.class);
		banco.sql("select dia, abre, fecha from suporte_horario order by dia, abre").query((rs, n) -> {
			semana.computeIfAbsent(DayOfWeek.of(rs.getInt("dia")), k -> new ArrayList<>()).add(new Intervalo(rs.getInt("abre"), rs.getInt("fecha")));
			return n;
		}).list();
		List<DiaDiferente> diferentes = banco.sql("select * from suporte_dia where dia >= current_date - 60 order by dia")
			.query((rs, n) -> new DiaDiferente(rs.getObject("dia", LocalDate.class), BancoDoSuporte.inteiro(rs, "abre"), BancoDoSuporte.inteiro(rs, "fecha"),
					rs.getString("motivo"), rs.getBoolean("semana")))
			.list();
		Map<LocalDate, List<Intervalo>> dias = new HashMap<>();
		diferentes.forEach(x -> dias.put(x.dia(), x.semana() ? semana.getOrDefault(x.dia().getDayOfWeek(), List.of())
				: x.abre() == null ? List.of() : List.of(new Intervalo(x.abre(), x.fecha()))));
		var horario = new HorarioDoSuporte(g.ligado(), semana, dias, g.fechaNosFeriados() ? DiaDoResumo::feriado : dia -> false, g.fechadoDesde(),
				g.fechadoAte(), g.abertoDesde(), g.abertoAte());
		return new DeAgora(g, horario, diferentes);
	}

}
