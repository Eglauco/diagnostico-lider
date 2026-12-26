package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

/**
 * Quem está com a tela do Suporte aberta agora. O aparelho conta de 20 em 20 segundos (pela linha, ou na própria consulta quando não há
 * linha). Só em memória: nunca é gravado, e só quem atende vê.
 */
@Component
class PresencaDoLider {

	private static final Duration VALE = Duration.ofSeconds(50);

	private static final int LIMPAR_ACIMA_DE = 10_000;

	private final Map<Long, Instant> vistos = new ConcurrentHashMap<>();

	private final Clock clock;

	PresencaDoLider(Clock clock) {
		this.clock = clock;
	}

	/** Verdadeiro: acabou de chegar (não estava na tela até agora). */
	boolean aqui(long conta) {
		Instant agora = clock.instant();
		if (vistos.size() > LIMPAR_ACIMA_DE) {
			vistos.values().removeIf(v -> v.plus(VALE).isBefore(agora));
		}
		Instant antes = vistos.put(conta, agora);
		return antes == null || antes.plus(VALE).isBefore(agora);
	}

	void saiu(long conta) {
		vistos.remove(conta);
	}

	boolean naTela(Long conta) {
		Instant visto = conta == null ? null : vistos.get(conta);
		return visto != null && visto.plus(VALE).isAfter(clock.instant());
	}

}
