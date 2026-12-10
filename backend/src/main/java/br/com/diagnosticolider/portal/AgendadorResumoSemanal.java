package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.notificacao.Correio;

/**
 * A hora do resumo semanal: a cada 10 minutos, da segunda às 7h (horário de Brasília; segunda de feriado
 * nacional passa para o dia útil seguinte) ao fim do dia seguinte,
 * manda os resumos que faltam em lotes, com uma pausa entre um e-mail e outro (o provedor tem limite por
 * segundo e a reputação do domínio agradece o envio espaçado). Só roda com RESUMO_SEMANAL_ATIVO=true e o
 * e-mail ligado: em desenvolvimento, nada sai sozinho. No dia seguinte, só a partir da mesma hora (nada de
 * resumo de madrugada).
 *
 * <p>
 * Com teto (RESUMO_SEMANAL_TETO), o dia para quando ele chega e o resto sai no dia seguinte. Se o provedor
 * recusa por um motivo que vale para todos (a cota acabou, a chave caiu), a rodada para, a tentativa não
 * conta e o agendador espera 1 hora para tentar de novo.
 *
 * <p>
 * As threads virtuais deixam duas rodadas se sobreporem; a trava em memória evita isso numa instância, e a
 * reserva no banco (uma linha por conta e semana), entre instâncias.
 */
@Component
class AgendadorResumoSemanal {

	private static final Logger log = LoggerFactory.getLogger(AgendadorResumoSemanal.class);

	private final AvisosProperties propriedades;

	private final Correio correio;

	private final ResumoSemanalPortalRepository resumos;

	private final EnvioResumoSemanal envio;

	private final AvisosDoPortal avisos;

	private final Clock clock;

	/** Depois de o provedor recusar por cota ou chave: quanto esperar antes de tentar de novo. */
	static final Duration ESPERA_DO_PROVEDOR = Duration.ofHours(1);

	private final AtomicBoolean rodando = new AtomicBoolean();

	/** Até quando o envio espera o provedor voltar a aceitar (nulo: não espera). */
	private volatile Instant esperarAte;

	AgendadorResumoSemanal(AvisosProperties propriedades, Correio correio, ResumoSemanalPortalRepository resumos,
			EnvioResumoSemanal envio, AvisosDoPortal avisos, Clock clock) {
		this.propriedades = propriedades;
		this.correio = correio;
		this.resumos = resumos;
		this.envio = envio;
		this.avisos = avisos;
		this.clock = clock;
	}

	@Scheduled(cron = "0 */10 * * * *", zone = "America/Sao_Paulo")
	void enviar() {
		AvisosProperties.ResumoSemanal config = propriedades.resumoSemanal();
		if (!config.ativo() || !correio.ativo()) {
			return;
		}
		ZonedDateTime agora = clock.instant().atZone(Datas.FUSO);
		LocalDate semana = agora.toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
		ZonedDateTime inicio = DiaDoResumo.da(semana, config.dia()).atTime(config.hora(), 0).atZone(Datas.FUSO);
		ZonedDateTime fim = inicio.toLocalDate().plusDays(2).atStartOfDay(Datas.FUSO);
		if (agora.isBefore(inicio) || !agora.isBefore(fim)) {
			return;
		}
		if (agora.toLocalDate().isAfter(inicio.toLocalDate()) && agora.getHour() < config.hora()) {
			return;
		}
		Instant espera = esperarAte;
		if (espera != null && agora.toInstant().isBefore(espera)) {
			return;
		}
		if (!rodando.compareAndSet(false, true)) {
			return;
		}
		try {
			rodada(semana, fim.toInstant(), config);
		}
		finally {
			rodando.set(false);
		}
	}

	/** Uma rodada: os lotes de quem espera o resumo da semana, até acabar (ou acabar a janela). */
	void rodada(LocalDate semana, Instant fim, AvisosProperties.ResumoSemanal config) {
		Instant criadasAntes = semana.atStartOfDay(Datas.FUSO).toInstant();
		Set<Long> vistas = new HashSet<>();
		int enviados = 0;
		int pulados = 0;
		int falhas = 0;
		long restam = restamHoje(semana, config);
		while (restam > 0 && clock.instant().isBefore(fim)) {
			List<Long> lote = resumos
				.esperando(semana, criadasAntes, ResumoSemanalPortal.TENTATIVAS, clock.instant().minus(EnvioResumoSemanal.ESPERA),
						config.lote())
				.stream()
				.filter(vistas::add)
				.toList();
			if (lote.isEmpty()) {
				break;
			}
			for (Long conta : lote) {
				if (restam <= 0) {
					log.info("Resumo semanal de {}: o teto de {} por dia chegou; o resto sai amanhã", semana, config.teto());
					break;
				}
				switch (envio.processar(conta, semana)) {
					case ENVIADO -> {
						enviados++;
						restam--;
						if (!esperar(config)) {
							return;
						}
					}
					case PULADO -> pulados++;
					case FALHOU -> falhas++;
					case PAROU -> {
						esperarAte = clock.instant().plus(ESPERA_DO_PROVEDOR);
						log.warn("Resumo semanal de {}: o provedor parou de aceitar e-mails; {} enviados até aqui, nova tentativa em 1 h",
								semana, enviados);
						return;
					}
					case NADA -> {
					}
				}
			}
		}
		if (enviados + pulados + falhas > 0) {
			log.info("Resumo semanal de {}: {} enviados, {} pulados, {} com falha (tentam de novo em 30 min)", semana, enviados,
					pulados, falhas);
		}
	}

	/** Quantos resumos ainda podem sair hoje (sem teto: sem limite). */
	private long restamHoje(LocalDate semana, AvisosProperties.ResumoSemanal config) {
		if (config.teto() <= 0) {
			return Long.MAX_VALUE;
		}
		Instant inicioDoDia = clock.instant().atZone(Datas.FUSO).toLocalDate().atStartOfDay(Datas.FUSO).toInstant();
		return config.teto() - resumos.countBySemanaAndSituacaoAndAtualizadoEmGreaterThanEqual(semana,
				ResumoSemanalPortal.Situacao.ENVIADO, inicioDoDia);
	}

	/** A faxina do sino, de madrugada: o que saiu ou venceu há mais de 90 dias. */
	@Scheduled(cron = "0 20 3 * * *", zone = "America/Sao_Paulo")
	void faxina() {
		try {
			int apagados = avisos.faxina();
			if (apagados > 0) {
				log.info("Faxina do sino: {} avisos antigos apagados", apagados);
			}
		}
		catch (RuntimeException e) {
			log.warn("A faxina do sino falhou", e);
		}
	}

	private static boolean esperar(AvisosProperties.ResumoSemanal config) {
		try {
			Thread.sleep(config.pausa());
			return true;
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			return false;
		}
	}

}
