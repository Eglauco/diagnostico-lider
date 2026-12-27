package br.com.diagnosticolider.revisores;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** De minuto em minuto, traz de volta a conta que um revisor excluiu, quando chega a hora. */
@Component
class AgendadorDosRevisores {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDosRevisores.class);

	private final ContaDosRevisores conta;

	AgendadorDosRevisores(ContaDosRevisores conta) {
		this.conta = conta;
	}

	@Scheduled(cron = "50 * * * * *", zone = "America/Sao_Paulo")
	void rodada() {
		try {
			conta.trazerDeVolta();
		}
		catch (RuntimeException e) {
			log.warn("A conta dos revisores não voltou agora; tenta de novo no próximo minuto", e);
		}
	}

}
