package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * A cada 10 minutos, confere os pontos do ranking de quem teve atividade no portal depois da última
 * conferência (o tempo assistido, uma avaliação, um certificado, o progresso salvo): o Top 10 que os
 * outros veem fica no máximo uns minutos atrás. Quem abre o próprio ranking é conferido na hora.
 */
@Component
class AgendadorDosPontos {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDosPontos.class);

	/** Quantas contas cada consulta traz. */
	static final int LOTE = 100;

	/** Uma rodada para quando passa deste tempo; o resto fica para a próxima. */
	static final Duration TEMPO_DA_RODADA = Duration.ofMinutes(8);

	private final PontoPortalRepository pontos;

	private final PontosDoLider pontosDoLider;

	private final Clock clock;

	private final AtomicBoolean rodando = new AtomicBoolean();

	AgendadorDosPontos(PontoPortalRepository pontos, PontosDoLider pontosDoLider, Clock clock) {
		this.pontos = pontos;
		this.pontosDoLider = pontosDoLider;
		this.clock = clock;
	}

	@Scheduled(cron = "0 */10 * * * *", zone = "America/Sao_Paulo")
	void conferir() {
		if (!rodando.compareAndSet(false, true)) {
			return;
		}
		try {
			rodada();
		}
		finally {
			rodando.set(false);
		}
	}

	/**
	 * Uma rodada: os lotes de quem teve atividade, até acabar. Quem está assistindo nesta hora volta na
	 * consulta seguinte (a hora ainda não acabou); cada conta é conferida uma vez por rodada.
	 */
	void rodada() {
		Instant desde = ContasDosPontos.INICIO.atStartOfDay(Datas.FUSO).toInstant();
		Instant fim = clock.instant().plus(TEMPO_DA_RODADA);
		Map<String, ContasDosPontos.ConteudoDoCatalogo> catalogo = null;
		Set<Long> vistas = new HashSet<>();
		int conferidas = 0;
		int falhas = 0;
		while (clock.instant().isBefore(fim)) {
			List<Long> lote = pontos.paraConferir(desde, LOTE).stream().filter(vistas::add).toList();
			if (lote.isEmpty()) {
				break;
			}
			if (catalogo == null) {
				catalogo = pontosDoLider.catalogo();
			}
			for (Long conta : lote) {
				try {
					pontosDoLider.conferir(conta, catalogo);
					conferidas++;
				}
				catch (RuntimeException e) {
					falhas++;
					log.warn("Pontos do ranking: não deu para conferir a conta {}", conta, e);
				}
			}
		}
		if (conferidas > 0 || falhas > 0) {
			log.info("Pontos do ranking: {} contas conferidas, {} falhas", conferidas, falhas);
		}
	}

}
