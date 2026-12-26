package br.com.diagnosticolider.comunidade;

import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * O relógio dos e-mails das perguntas ({@link EmailsDasPerguntas}): as novas são conferidas a cada minuto e o lembrete das
 * paradas sai às 9h dos dias úteis. Cada passo tem a sua trava; entre instâncias, quem evita o dobro é o banco.
 */
@Component
class AgendadorDasPerguntas {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDasPerguntas.class);

	private final EmailsDasPerguntas emails;

	private final AtomicBoolean mandando = new AtomicBoolean();

	private final AtomicBoolean lembrando = new AtomicBoolean();

	AgendadorDasPerguntas(EmailsDasPerguntas emails) {
		this.emails = emails;
	}

	@Scheduled(cron = "25 * * * * *", zone = "America/Sao_Paulo")
	void novas() {
		umaPorVez(mandando, "O e-mail das perguntas novas", emails::mandarAsNovas);
	}

	@Scheduled(cron = "0 0 9 * * MON-FRI", zone = "America/Sao_Paulo")
	void lembrete() {
		umaPorVez(lembrando, "O lembrete das perguntas paradas", emails::lembrar);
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
