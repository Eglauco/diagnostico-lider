package br.com.diagnosticolider.pagamentos.asaas;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** A conversa com a API do Asaas: a chave, as listas em páginas e o que cada resposta quer dizer. */
class ApiDoAsaas {

	/** Ele exige um nome em toda chamada. */
	private static final String QUEM_CHAMA = "plataforma-de-assinaturas";

	private static final int POR_PAGINA = 100;

	/** Cobranças mensais levam oito anos para encher uma. */
	private static final int PAGINAS = 5;

	private final AsaasProperties propriedades;

	private final RestClient rede;

	private final JsonMapper json;

	ApiDoAsaas(AsaasProperties propriedades, RestClient rede, JsonMapper json) {
		this.propriedades = propriedades;
		this.rede = rede;
		this.json = json;
	}

	/** Um só (vazio: ele não conhece). */
	Optional<JsonNode> ler(String caminho) {
		return Optional.ofNullable(pedir(HttpMethod.GET, caminho, null));
	}

	/** Uma lista inteira. caminho: já com os filtros ("/payments?subscription=…"). */
	List<JsonNode> listar(String caminho) {
		String endereco = caminho + (caminho.contains("?") ? "&" : "?") + "limit=" + POR_PAGINA + "&offset=";
		List<JsonNode> todos = new ArrayList<>();
		for (int pagina = 0; pagina < PAGINAS; pagina++) {
			JsonNode lista = pedir(HttpMethod.GET, endereco + pagina * POR_PAGINA, null);
			if (lista == null) {
				break;
			}
			lista.path("data").forEach(todos::add);
			if (!lista.path("hasMore").asBoolean(false)) {
				break;
			}
		}
		return todos;
	}

	JsonNode mandar(HttpMethod metodo, String caminho, Map<String, Object> corpo) {
		JsonNode resposta = pedir(metodo, caminho, corpo);
		if (resposta == null) {
			throw FalhaNoProvedor.definitiva("O Asaas não conhece o que foi pedido (" + metodo + " " + caminho + ").");
		}
		return resposta;
	}

	/** Apaga. O que ele já não conhece está apagado. */
	void remover(String caminho) {
		pedir(HttpMethod.DELETE, caminho, null);
	}

	/** Um texto do jeito que vai no endereço. */
	static String no(String texto) {
		return URLEncoder.encode(texto, StandardCharsets.UTF_8);
	}

	/** O que ele respondeu (nulo: não conhece). */
	private JsonNode pedir(HttpMethod metodo, String caminho, Map<String, Object> corpo) {
		try {
			var pedido = rede.method(metodo)
				.uri(URI.create(propriedades.endereco() + caminho))
				.header("access_token", propriedades.chave())
				.header(HttpHeaders.USER_AGENT, QUEM_CHAMA);
			if (corpo != null) {
				pedido.contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsBytes(corpo));
			}
			return pedido.exchange((p, resposta) -> lerResposta(resposta));
		}
		catch (ResourceAccessException e) {
			throw FalhaNoProvedor.passageira("O Asaas não respondeu.", e);
		}
	}

	private JsonNode lerResposta(ClientHttpResponse resposta) throws IOException {
		int estado = resposta.getStatusCode().value();
		byte[] corpo = resposta.getBody().readAllBytes();
		if (estado == 404) {
			return null;
		}
		if (estado >= 200 && estado < 300) {
			try {
				return corpo.length == 0 ? json.createObjectNode() : json.readTree(corpo);
			}
			catch (JacksonException e) {
				throw FalhaNoProvedor.passageira("O Asaas respondeu algo que não dá para ler.", null);
			}
		}
		String motivo = motivo(corpo);
		if (estado == 400) {
			String recusou = "O Asaas recusou o pedido" + motivo;
			// Logo depois de um pagamento, ele ainda não deixa devolver: diz isso com um 400 e o conselho de esperar uns instantes.
			throw motivo.toLowerCase(Locale.ROOT).contains("tente novamente em") ? FalhaNoProvedor.passageira(recusou, null) : FalhaNoProvedor.definitiva(recusou);
		}
		if (estado == 401) {
			throw FalhaNoProvedor.definitiva("O Asaas não aceitou a chave deste servidor (ASAAS_CHAVE)" + motivo);
		}
		// 403: um bloqueio de uns minutos. 429: pedidos demais. 5xx: ele está fora do ar.
		throw FalhaNoProvedor.passageira("O Asaas respondeu " + estado + motivo, null);
	}

	/** ": O CPF informado é inválido.", do que ele explicou (só um ponto: não explicou). */
	private String motivo(byte[] corpo) {
		try {
			List<String> porques = new ArrayList<>();
			json.readTree(corpo).path("errors").forEach(e -> porques.add(e.path("description").asString("")));
			String todos = String.join(" ", porques).strip();
			return todos.isEmpty() ? "." : ": " + (todos.length() > 300 ? todos.substring(0, 299) + "…" : todos);
		}
		catch (JacksonException e) {
			return ".";
		}
	}

}
