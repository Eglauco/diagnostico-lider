package br.com.diagnosticolider.portal;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * O push do app Liderança Adulta (app.push). provedor: LOG só registra no console (desenvolvimento); EXPO envia pelo
 * serviço da Expo, que entrega à Apple e ao Google. tokenDeAcesso: com a "Enhanced Security for Push Notifications"
 * ligada na conta da Expo, só quem tem este token envia. silencio: das 21h às 8h nada toca (desligar só para testar).
 */
@ConfigurationProperties("app.push")
record PushProperties(Provedor provedor, String url, String tokenDeAcesso, Boolean silencio) {

	enum Provedor {
		LOG, EXPO
	}

	PushProperties {
		provedor = provedor == null ? Provedor.LOG : provedor;
		url = url == null || url.isBlank() ? "https://exp.host/--/api/v2/push" : url.strip().replaceAll("/+$", "");
		tokenDeAcesso = tokenDeAcesso == null || tokenDeAcesso.isBlank() ? null : tokenDeAcesso.strip();
		silencio = silencio == null || silencio;
	}

}
