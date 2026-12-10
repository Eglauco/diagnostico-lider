package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * Freia quem tenta adivinhar códigos de certificado por script (com 12 letras, já seria inútil) e quem
 * pede PDF sem parar (cada um abre o Chrome). Largo para a pessoa de verdade: um RH conferindo uma pilha
 * de currículos não chega perto. Em memória: com uma instância só (Railway), basta.
 */
@Component
class ProtecaoCertificados {

	static final Duration JANELA = Duration.ofMinutes(10);

	static final int CONSULTAS_POR_IP = 300;

	static final int PDFS_POR_IP = 40;

	private static final int LIMPAR_ACIMA_DE = 10_000;

	private record Contagem(int quantidade, Instant inicio) {
	}

	private final Map<String, Contagem> consultas = new ConcurrentHashMap<>();

	private final Map<String, Contagem> pdfs = new ConcurrentHashMap<>();

	private final Clock clock;

	ProtecaoCertificados(Clock clock) {
		this.clock = clock;
	}

	/** Conta mais uma consulta (ou um PDF) deste IP, ou recusa (429) se passou do limite na janela. */
	void conferir(String ip, boolean pdf) {
		int quantidade = contar(pdf ? pdfs : consultas, ip);
		if (quantidade > (pdf ? PDFS_POR_IP : CONSULTAS_POR_IP)) {
			throw RegraNegocioException.comStatus(HttpStatus.TOO_MANY_REQUESTS,
					"Muitas consultas de certificado saindo desta rede agora. Espere alguns minutos e tente de novo.");
		}
	}

	private int contar(Map<String, Contagem> contagens, String ip) {
		Instant agora = clock.instant();
		Contagem c = contagens.merge(ip, new Contagem(1, agora),
				(atual, nova) -> atual.inicio().plus(JANELA).isBefore(agora) ? nova
						: new Contagem(atual.quantidade() + 1, atual.inicio()));
		if (contagens.size() > LIMPAR_ACIMA_DE) {
			contagens.values().removeIf(x -> x.inicio().plus(JANELA).isBefore(agora));
		}
		return c.quantidade();
	}

}
