package br.com.diagnosticolider.palco;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * Freia quem tenta encher o telão por script. O limite por endereço IP é largo de propósito: no
 * Wi-Fi do evento, a plateia inteira pode sair pelo mesmo IP. Em memória: com uma instância só
 * (Railway), basta.
 */
@Component
class ProtecaoPalco {

	static final Duration JANELA = Duration.ofMinutes(10);

	static final int RESPOSTAS_POR_IP = 600;

	private static final int LIMPAR_ACIMA_DE = 10_000;

	private record Contagem(int quantidade, Instant inicio) {
	}

	private final Map<String, Contagem> contagens = new ConcurrentHashMap<>();

	private final Clock clock;

	ProtecaoPalco(Clock clock) {
		this.clock = clock;
	}

	/** Conta mais uma resposta deste IP, ou recusa (429) se passou do limite na janela. */
	void conferir(String ip) {
		Instant agora = clock.instant();
		Contagem c = contagens.merge(ip, new Contagem(1, agora),
				(atual, nova) -> atual.inicio().plus(JANELA).isBefore(agora) ? nova
						: new Contagem(atual.quantidade() + 1, atual.inicio()));
		if (contagens.size() > LIMPAR_ACIMA_DE) {
			contagens.values().removeIf(x -> x.inicio().plus(JANELA).isBefore(agora));
		}
		if (c.quantidade() > RESPOSTAS_POR_IP) {
			throw RegraNegocioException.comStatus(HttpStatus.TOO_MANY_REQUESTS,
					"Muitas respostas saindo desta rede agora. Espere um minuto e tente de novo.");
		}
	}

}
