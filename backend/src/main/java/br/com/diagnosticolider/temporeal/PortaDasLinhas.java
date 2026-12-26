package br.com.diagnosticolider.temporeal;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Stream;

import org.springframework.http.HttpHeaders;
import org.springframework.http.server.ServerHttpRequest;

/**
 * O que toda linha confere antes de abrir: a página é da casa (o navegador manda o cookie sozinho até de outro site, e o WebSocket não
 * passa pelo CORS nem pelo token CSRF) e o aparelho não está num laço de aberturas.
 */
class PortaDasLinhas {

	/** Uma linha que cai volta poucas vezes: mais do que isto num minuto, da mesma pessoa, é um laço. */
	static final int ABERTURAS_POR_MINUTO = 30;

	private static final Duration MINUTO = Duration.ofMinutes(1);

	private static final int LIMPAR_ACIMA_DE = 10_000;

	private record Aberturas(int quantas, Instant desde) {
	}

	private final Map<Long, Aberturas> aberturas = new ConcurrentHashMap<>();

	private final List<String> origens;

	private final Clock clock;

	/** cors: as origens de desenvolvimento, separadas por vírgula. */
	PortaDasLinhas(String urlPublica, String cors, Clock clock) {
		this.clock = clock;
		this.origens = Stream.concat(Stream.of(urlPublica), Stream.of(cors.split(",")))
			.map(PortaDasLinhas::origem)
			.filter(Objects::nonNull)
			.distinct()
			.toList();
	}

	boolean demais(long quem) {
		Instant agora = clock.instant();
		Aberturas a = aberturas.merge(quem, new Aberturas(1, agora),
				(atual, nova) -> atual.desde().plus(MINUTO).isBefore(agora) ? nova : new Aberturas(atual.quantas() + 1, atual.desde()));
		if (aberturas.size() > LIMPAR_ACIMA_DE) {
			aberturas.values().removeIf(x -> x.desde().plus(MINUTO).isBefore(agora));
		}
		return a.quantas() > ABERTURAS_POR_MINUTO;
	}

	/** A página que abriu a linha é do próprio portal: a mesma origem do pedido, a pública ou uma de desenvolvimento. */
	boolean daCasa(ServerHttpRequest pedido) {
		String origem = origem(pedido.getHeaders().getFirst(HttpHeaders.ORIGIN));
		if (origem == null) {
			return false;
		}
		URI aqui = pedido.getURI();
		String desta = origem(aqui.getScheme().replace("ws", "http") + "://" + aqui.getAuthority());
		return origem.equals(desta) || origens.contains(origem);
	}

	/** "https://exemplo.com" (sem a porta padrão nem o caminho); nulo: não é uma origem. */
	static String origem(String endereco) {
		if (endereco == null || endereco.isBlank()) {
			return null;
		}
		try {
			URI u = URI.create(endereco.strip());
			if (u.getScheme() == null || u.getHost() == null) {
				return null;
			}
			String esquema = u.getScheme().toLowerCase(Locale.ROOT);
			boolean padrao = u.getPort() < 0 || (esquema.equals("https") && u.getPort() == 443) || (esquema.equals("http") && u.getPort() == 80);
			return esquema + "://" + u.getHost().toLowerCase(Locale.ROOT) + (padrao ? "" : ":" + u.getPort());
		}
		catch (IllegalArgumentException e) {
			return null;
		}
	}

}
