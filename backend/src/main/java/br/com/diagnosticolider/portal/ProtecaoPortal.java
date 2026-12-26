package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

/**
 * Freia o uso abusivo do Portal do Líder, nos mesmos números do painel, numa
 * janela de 15 minutos:
 * <ul>
 * <li>pedir código manda e-mail (gasta a cota e a reputação do domínio): 3 por e-mail e 10 por IP;</li>
 * <li>errar a senha: 5 por e-mail e 20 por IP;</li>
 * <li>errar o código: 5 por código (no banco) e 20 por IP.</li>
 * </ul>
 * Sem o e-mail (nulo), só o IP conta: o acesso dos revisores das lojas é de várias pessoas, e o erro de uma não pode trancar as outras.
 * Em memória: com uma instância só (Railway), é suficiente.
 */
@Component
class ProtecaoPortal {

	static final Duration JANELA = Duration.ofMinutes(15);

	static final int PEDIDOS_POR_EMAIL = 3;

	static final int PEDIDOS_POR_IP = 10;

	static final int ERROS_POR_EMAIL = 5;

	static final int ERROS_POR_IP = 20;

	private static final int LIMPAR_ACIMA_DE = 10_000;

	private record Contagem(int quantidade, Instant inicio) {
	}

	private final Map<String, Contagem> contagens = new ConcurrentHashMap<>();

	private final Clock clock;

	ProtecaoPortal(Clock clock) {
		this.clock = clock;
	}

	/** Quanto falta para poder pedir outro código, se passou do limite. */
	Optional<Duration> bloqueioDePedido(String email, String ip) {
		Instant agora = clock.instant();
		return restante("pedido-email:" + email, PEDIDOS_POR_EMAIL, agora)
			.or(() -> restante("pedido-ip:" + ip, PEDIDOS_POR_IP, agora));
	}

	void pediu(String email, String ip) {
		Instant agora = clock.instant();
		contar("pedido-email:" + email, agora);
		contar("pedido-ip:" + ip, agora);
	}

	/** Quanto falta para poder tentar de novo (senha ou código), se passou do limite. */
	Optional<Duration> bloqueioDeTentativa(String email, String ip) {
		Instant agora = clock.instant();
		Optional<Duration> peloEmail = email == null ? Optional.empty() : restante("erro-email:" + email, ERROS_POR_EMAIL, agora);
		return peloEmail.or(() -> restante("erro-ip:" + ip, ERROS_POR_IP, agora));
	}

	void errou(String email, String ip) {
		Instant agora = clock.instant();
		if (email != null) {
			contar("erro-email:" + email, agora);
		}
		contar("erro-ip:" + ip, agora);
	}

	/** Acertou a senha: os erros daquele e-mail são esquecidos. */
	void acertou(String email) {
		contagens.remove("erro-email:" + email);
	}

	private void contar(String chave, Instant agora) {
		contagens.merge(chave, new Contagem(1, agora), (atual, nova) -> atual.inicio().plus(JANELA).isBefore(agora) ? nova
				: new Contagem(atual.quantidade() + 1, atual.inicio()));
		if (contagens.size() > LIMPAR_ACIMA_DE) {
			contagens.values().removeIf(c -> c.inicio().plus(JANELA).isBefore(agora));
		}
	}

	private Optional<Duration> restante(String chave, int limite, Instant agora) {
		Contagem c = contagens.get(chave);
		if (c == null || c.quantidade() < limite) {
			return Optional.empty();
		}
		Instant libera = c.inicio().plus(JANELA);
		return agora.isBefore(libera) ? Optional.of(Duration.between(agora, libera)) : Optional.empty();
	}

}
