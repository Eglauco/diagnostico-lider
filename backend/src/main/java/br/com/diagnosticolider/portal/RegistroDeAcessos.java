package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * O registro de acesso ao portal que o Marco Civil da Internet pede (Lei 12.965/2014, art. 15): a conta, a data, a hora e o IP, por
 * 6 meses, e depois sai. No máximo uma linha por hora de cada conta em cada endereço. Só diz que a pessoa entrou, nunca o que fez,
 * e só sai daqui por ordem de um juiz.
 */
@Component
class RegistroDeAcessos {

	private static final Logger log = LoggerFactory.getLogger(RegistroDeAcessos.class);

	private static final Duration UMA_POR = Duration.ofHours(1);

	/** Seis meses, com folga para o mês mais comprido. */
	static final Duration GUARDA = Duration.ofDays(184);

	private static final int LIMPAR_ACIMA_DE = 20_000;

	private record Quem(long conta, String ip, boolean peloApp) {
	}

	private final Map<Quem, Instant> anotados = new ConcurrentHashMap<>();

	private final JdbcClient banco;

	private final Clock clock;

	RegistroDeAcessos(JdbcClient banco, Clock clock) {
		this.banco = banco;
		this.clock = clock;
	}

	/** Nunca atrapalha a chamada: se o banco recusar, a próxima tenta de novo. */
	void registrar(long conta, String ip, boolean peloApp) {
		String de = ip == null || ip.isBlank() ? "desconhecido" : ip.length() > 45 ? ip.substring(0, 45) : ip;
		Quem quem = new Quem(conta, de, peloApp);
		Instant agora = clock.instant();
		Instant antes = anotados.get(quem);
		if (antes != null && antes.plus(UMA_POR).isAfter(agora)) {
			return;
		}
		if (anotados.size() > LIMPAR_ACIMA_DE) {
			anotados.values().removeIf(q -> q.plus(UMA_POR).isBefore(agora));
		}
		anotados.put(quem, agora);
		try {
			banco.sql("insert into portal_registro (conta_id, quando, ip, pelo_app) values (:conta, :quando, :ip, :app)")
				.param("conta", conta)
				.param("quando", agora.atOffset(ZoneOffset.UTC))
				.param("ip", de)
				.param("app", peloApp)
				.update();
		}
		catch (RuntimeException e) {
			anotados.remove(quem);
			log.warn("O registro de acesso não foi gravado", e);
		}
	}

	@Scheduled(cron = "0 45 3 * * *", zone = "America/Sao_Paulo")
	void faxina() {
		int apagados = banco.sql("delete from portal_registro where quando < :antes")
			.param("antes", clock.instant().minus(GUARDA).atOffset(ZoneOffset.UTC))
			.update();
		if (apagados > 0) {
			log.info("Registro de acessos: {} linhas com mais de 6 meses apagadas", apagados);
		}
	}

}
