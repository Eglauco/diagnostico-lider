package br.com.diagnosticolider.portal;

import java.time.Duration;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration(proxyBeanMethods = false)
class PushConfig {

	@Bean
	ServicoDePush servicoDePush(PushProperties propriedades) {
		return switch (propriedades.provedor()) {
			case LOG -> new LogPush();
			case EXPO -> {
				var fabrica = new SimpleClientHttpRequestFactory();
				fabrica.setConnectTimeout(Duration.ofSeconds(5));
				fabrica.setReadTimeout(Duration.ofSeconds(30));
				yield new ExpoPush(RestClient.builder().requestFactory(fabrica), propriedades.url(), propriedades.tokenDeAcesso());
			}
		};
	}

}
