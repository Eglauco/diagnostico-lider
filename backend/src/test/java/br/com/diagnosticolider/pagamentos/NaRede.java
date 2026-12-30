package br.com.diagnosticolider.pagamentos;

import java.io.IOException;
import java.net.URI;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.client.ClientHttpRequest;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.mock.http.client.MockClientHttpResponse;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

/** Um serviço de fora que responde neste computador, no lugar da rede, com o formato que a documentação dele descreve. */
public abstract class NaRede implements ClientHttpRequestFactory {

	/** corpo nulo: resposta sem corpo. */
	public record Resposta(int estado, Object corpo) {
	}

	/** Um pedido como chegou. busca: o que vem depois do "?" (nulo: nada). */
	public record Pedido(String metodo, String caminho, String busca, HttpHeaders cabecalhos, byte[] corpo) {
	}

	public final JsonMapper json = JsonMapper.builder().build();

	/** O próximo pedido recebe esta resposta (nula: a de sempre). */
	public Resposta aProxima;

	public boolean foraDoAr;

	public final RestClient rede() {
		return RestClient.builder().requestFactory(this).build();
	}

	protected abstract Resposta responder(Pedido p);

	@Override
	public final ClientHttpRequest createRequest(URI endereco, HttpMethod metodo) {
		return new MockClientHttpRequest(metodo, endereco) {

			@Override
			protected ClientHttpResponse executeInternal() throws IOException {
				if (foraDoAr) {
					throw new IOException("sem rede");
				}
				Resposta r = aProxima;
				aProxima = null;
				if (r == null) {
					r = responder(new Pedido(metodo.name(), endereco.getPath(), endereco.getQuery(), getHeaders(), getBodyAsBytes()));
				}
				return new MockClientHttpResponse(r.corpo() == null ? new byte[0] : json.writeValueAsBytes(r.corpo()), HttpStatusCode.valueOf(r.estado()));
			}

		};
	}

}
