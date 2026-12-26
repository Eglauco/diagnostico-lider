package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

/**
 * O freio de quem manda rápido demais (um script, ou um aparelho com defeito). Largo para a pessoa de verdade. Em memória: com uma
 * instância só (Railway), basta.
 */
@Component
class RitmoDoSuporte {

	private static final int LIMPAR_ACIMA_DE = 10_000;

	/** quantas: no máximo, em cada janela. */
	private enum Freio {

		ESCREVER(20, Duration.ofSeconds(30), "Você está escrevendo rápido demais. Espere alguns segundos e tente de novo."),
		IMAGEM(10, Duration.ofMinutes(5), "Muitas imagens de uma vez. Espere alguns minutos e tente de novo."),
		MEXER(60, Duration.ofSeconds(30), "Muitas mudanças de uma vez. Espere alguns segundos e tente de novo."),
		COPIA(3, Duration.ofHours(1), "Você já pediu a cópia. Veja no seu e-mail, também na pasta de spam.");

		private final int quantas;

		private final Duration janela;

		private final String frase;

		Freio(int quantas, Duration janela, String frase) {
			this.quantas = quantas;
			this.janela = janela;
			this.frase = frase;
		}

	}

	private record Chave(Freio freio, long conta) {
	}

	private record Contagem(int quantas, Instant desde) {
	}

	private final Map<Chave, Contagem> contagens = new ConcurrentHashMap<>();

	private final Clock clock;

	RitmoDoSuporte(Clock clock) {
		this.clock = clock;
	}

	void escrever(long conta) {
		conferir(Freio.ESCREVER, conta);
	}

	void imagem(long conta) {
		conferir(Freio.IMAGEM, conta);
	}

	void mexer(long conta) {
		conferir(Freio.MEXER, conta);
	}

	void copia(long conta) {
		conferir(Freio.COPIA, conta);
	}

	/** A cópia não saiu: quem pediu pode pedir de novo. */
	void devolverCopia(long conta) {
		contagens.computeIfPresent(new Chave(Freio.COPIA, conta), (chave, c) -> c.quantas() <= 1 ? null : new Contagem(c.quantas() - 1, c.desde()));
	}

	private void conferir(Freio freio, long conta) {
		Instant agora = clock.instant();
		Contagem c = contagens.merge(new Chave(freio, conta), new Contagem(1, agora),
				(atual, nova) -> atual.desde().plus(freio.janela).isBefore(agora) ? nova : new Contagem(atual.quantas() + 1, atual.desde()));
		if (contagens.size() > LIMPAR_ACIMA_DE) {
			contagens.entrySet().removeIf(e -> e.getValue().desde().plus(e.getKey().freio().janela).isBefore(agora));
		}
		if (c.quantas() > freio.quantas) {
			throw ErrosDoSuporte.demais(freio.frase);
		}
	}

}
