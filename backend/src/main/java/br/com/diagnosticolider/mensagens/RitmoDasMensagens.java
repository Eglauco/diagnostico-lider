package br.com.diagnosticolider.mensagens;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

/**
 * O freio de quem escreve rápido demais (um script, ou um aparelho com defeito). Largo para a pessoa de verdade. Em memória: com uma
 * instância só (Railway), basta.
 */
@Component
class RitmoDasMensagens {

	/** Reagir, marcar, ajustar: mexe mais do que escreve. */
	static final int MEXIDAS = 80;

	/** Abrir uma conversa, ou uma página dela: cada uma decifra dezenas de mensagens. */
	static final int LEITURAS = 60;

	/** Procurar: a busca decifra as mensagens da pessoa na memória. */
	static final int BUSCAS = 40;

	private static final int LIMPAR_ACIMA_DE = 10_000;

	private record Contagem(int quantas, Instant desde) {
	}

	private final Map<Long, Contagem> escritas = new ConcurrentHashMap<>();

	private final Map<Long, Contagem> mexidas = new ConcurrentHashMap<>();

	private final Map<Long, Contagem> leituras = new ConcurrentHashMap<>();

	private final Map<Long, Contagem> buscas = new ConcurrentHashMap<>();

	private final Clock clock;

	RitmoDasMensagens(Clock clock) {
		this.clock = clock;
	}

	void escrever(long conta) {
		conferir(escritas, conta, RegrasDasMensagens.RAJADA, "Você está escrevendo rápido demais. Espere alguns segundos e tente de novo.");
	}

	void mexer(long conta) {
		conferir(mexidas, conta, MEXIDAS, "Muitas mudanças de uma vez. Espere alguns segundos e tente de novo.");
	}

	void ler(long conta) {
		conferir(leituras, conta, LEITURAS, "Muitas conversas abertas de uma vez. Espere alguns segundos e tente de novo.");
	}

	void procurar(long conta) {
		conferir(buscas, conta, BUSCAS, "Muitas buscas de uma vez. Espere alguns segundos e tente de novo.");
	}

	private void conferir(Map<Long, Contagem> contagens, long conta, int limite, String frase) {
		Duration janela = RegrasDasMensagens.JANELA_DA_RAJADA;
		Instant agora = clock.instant();
		Contagem c = contagens.merge(conta, new Contagem(1, agora),
				(atual, nova) -> atual.desde().plus(janela).isBefore(agora) ? nova : new Contagem(atual.quantas() + 1, atual.desde()));
		if (contagens.size() > LIMPAR_ACIMA_DE) {
			contagens.values().removeIf(x -> x.desde().plus(janela).isBefore(agora));
		}
		if (c.quantas() > limite) {
			throw ErrosDasMensagens.demais(frase);
		}
	}

}
