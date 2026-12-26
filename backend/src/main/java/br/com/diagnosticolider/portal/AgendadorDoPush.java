package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.portal.MensagensNoCelular.Origem;

/**
 * O relógio do push ({@link PushDoPortal}). A resposta na comunidade chega ao celular em até 20 segundos; o que nasce com
 * o app fechado é conferido a cada 10 minutos, e os recibos, a cada 5. As threads virtuais deixam duas rodadas se
 * sobreporem: cada passo tem a sua trava (entre instâncias, quem evita o dobro é o banco).
 */
@Component
class AgendadorDoPush {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDoPush.class);

	/** Quem estudou até 10 minutos atrás ainda pode estar no app: espera a pessoa parar. */
	private static final Duration PAROU_HA = Duration.ofMinutes(10);

	private final PushDoPortal push;

	private final PushDasConversas conversas;

	private final Clock clock;

	private final AtomicBoolean enviando = new AtomicBoolean();

	private final AtomicBoolean conversando = new AtomicBoolean();

	private final AtomicBoolean atendendo = new AtomicBoolean();

	private final AtomicBoolean sincronizando = new AtomicBoolean();

	private final AtomicBoolean conferindo = new AtomicBoolean();

	private volatile Instant sincronizadoAte;

	AgendadorDoPush(PushDoPortal push, PushDasConversas conversas, Clock clock) {
		this.push = push;
		this.conversas = conversas;
		this.clock = clock;
	}

	@Scheduled(cron = "*/20 * * * * *", zone = "America/Sao_Paulo")
	void enviar() {
		umaPorVez(enviando, "O envio do push", () -> {
			push.colher();
			push.enviar();
		});
	}

	/**
	 * As mensagens entre líderes têm pressa: a fila delas é olhada a cada 3 segundos (vazia, é uma consulta num índice). fixedRate, e
	 * não fixedDelay: com as threads virtuais, as de fixedDelay dividem uma thread só e uma atrasa as outras.
	 */
	@Scheduled(fixedRate = 3000, initialDelay = 10_000)
	void enviarAsConversas() {
		umaPorVez(conversando, "O push das conversas", () -> conversas.enviar(Origem.MENSAGENS));
	}

	/** O Suporte tem a mesma pressa e a própria vez: a pessoa pode estar com o celular na mão, esperando. */
	@Scheduled(fixedRate = 3000, initialDelay = 11_500)
	void enviarOSuporte() {
		umaPorVez(atendendo, "O push do Suporte", () -> conversas.enviar(Origem.SUPORTE));
	}

	@Scheduled(cron = "40 2/10 * * * *", zone = "America/Sao_Paulo")
	void sincronizar() {
		umaPorVez(sincronizando, "O sino de quem está fora do app", () -> {
			Instant ate = clock.instant().minus(PAROU_HA);
			Instant de = sincronizadoAte == null ? ate.minus(Duration.ofMinutes(30)) : sincronizadoAte;
			push.sincronizarQuemEstaFora(de, ate);
			sincronizadoAte = ate;
		});
	}

	@Scheduled(cron = "10 1/5 * * * *", zone = "America/Sao_Paulo")
	void conferirRecibos() {
		umaPorVez(conferindo, "Os recibos do push", push::conferirRecibos);
	}

	@Scheduled(cron = "0 35 3 * * *", zone = "America/Sao_Paulo")
	void faxina() {
		try {
			int apagadas = push.faxina();
			if (apagadas > 0) {
				log.info("Faxina do push: {} linhas antigas apagadas", apagadas);
			}
		}
		catch (RuntimeException e) {
			log.warn("A faxina do push falhou", e);
		}
	}

	private static void umaPorVez(AtomicBoolean trava, String nome, Runnable passo) {
		if (!trava.compareAndSet(false, true)) {
			return;
		}
		try {
			passo.run();
		}
		catch (RuntimeException e) {
			log.warn("{} falhou; tenta de novo na próxima rodada", nome, e);
		}
		finally {
			trava.set(false);
		}
	}

}
