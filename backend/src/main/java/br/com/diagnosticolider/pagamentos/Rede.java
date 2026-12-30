package br.com.diagnosticolider.pagamentos;

import java.net.http.HttpClient;
import java.time.Duration;

import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/** A conexão com quem cobra. Quem espera do outro lado é uma pessoa pagando: 5 segundos para ele atender e 15 para responder. */
public final class Rede {

	private Rede() {
	}

	public static RestClient nova() {
		var fabrica = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
		fabrica.setReadTimeout(Duration.ofSeconds(15));
		return RestClient.builder().requestFactory(fabrica).build();
	}

}
