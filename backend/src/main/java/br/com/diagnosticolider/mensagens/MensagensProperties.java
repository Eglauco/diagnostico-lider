package br.com.diagnosticolider.mensagens;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * As Mensagens entre líderes (app.mensagens). chave: a que cifra o texto das conversas no banco (32 bytes em base64); sem ela a
 * aplicação não sobe, e perdê-la é perder as conversas. emails: o e-mail de quem ficou horas sem abrir uma mensagem (no máximo um
 * por dia, só com os nomes); desligado até o dono ligar.
 */
@ConfigurationProperties("app.mensagens")
record MensagensProperties(String chave, boolean emails) {

	@Override
	public String toString() {
		// A chave nunca vai para um log.
		return "MensagensProperties[emails=" + emails + "]";
	}

}
