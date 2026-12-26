package br.com.diagnosticolider.portal;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * O serviço de push da Expo (https://docs.expo.dev/push-notifications/sending-notifications/). O envio devolve um ticket
 * por mensagem ("a Expo aceitou"); uns 15 minutos depois, o recibo diz se a Apple ou o Google aceitou. É no recibo que
 * aparecem o app desinstalado e a credencial errada.
 * <p>
 * Uma mensagem com problema recusa o pedido inteiro (400): aí o lote é dividido até sobrar só ela, e as outras saem. O
 * que é passageiro (limite por segundo, serviço fora, rede) volta para a fila.
 */
class ExpoPush implements ServicoDePush {

	private static final Logger log = LoggerFactory.getLogger(ExpoPush.class);

	/** Um dia: depois disso o aviso continua no sino, mas já não é notícia para o celular. */
	private static final int VALE_POR = 86_400;

	private final RestClient http;

	ExpoPush(RestClient.Builder builder, String url, String tokenDeAcesso) {
		builder.baseUrl(url);
		if (tokenDeAcesso != null) {
			builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + tokenDeAcesso);
		}
		this.http = builder.build();
	}

	/**
	 * Uma mensagem no formato da Expo. channelId e tag são do Android; sound, badge, collapseId e threadId, do iOS. No
	 * Android, o FCM ignora o collapseId nas notificações: com o aparelho sem rede, ele guarda só uma, e as outras ficam no
	 * sino (visto num tablet em 22/12/2026).
	 * priority high: é uma notificação que a pessoa vê (a normal espera o celular parado acordar).
	 * <p>
	 * Nas conversas, o iPhone empilha os avisos da mesma pessoa (threadId) em vez de trocar um pelo outro (o collapseId junto
	 * com o threadId esconde o anterior). As que chegam à noite não têm som, nem acendem a tela (interruptionLevel).
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Corpo(String to, String title, String body, Map<String, String> data, int ttl, String priority, String sound,
			Integer badge, String channelId, String tag, String collapseId, String threadId, String interruptionLevel) {

		static Corpo de(Envio e) {
			Map<String, String> dados = new LinkedHashMap<>();
			dados.put("url", e.mensagem().url());
			if (e.avisoId() != null) {
				dados.put("aviso", String.valueOf(e.avisoId()));
			}
			if (e.conversa() != null) {
				dados.put("conversa", e.conversa());
				return new Corpo(e.token(), e.mensagem().titulo(), e.mensagem().texto(), dados, VALE_POR, e.semSom() ? "normal" : "high",
						e.semSom() ? null : "default", e.numero(), e.mensagem().canal(), e.agrupar(), null, e.agrupar(),
						e.semSom() ? "passive" : null);
			}
			return new Corpo(e.token(), e.mensagem().titulo(), e.mensagem().texto(), dados, VALE_POR, "high", "default",
					e.numero(), e.mensagem().canal(), e.agrupar(), e.agrupar(), e.mensagem().canal(), null);
		}

	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Detalhes(String error) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Ticket(String status, String id, String message, Detalhes details) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Tickets(List<Ticket> data) {
	}

	record PedirRecibos(Collection<String> ids) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Recibos(Map<String, Ticket> data) {
	}

	@Override
	public List<Resposta> enviar(List<Envio> envios) {
		if (envios.isEmpty()) {
			return List.of();
		}
		try {
			Tickets lidos = http.post()
				.uri("/send")
				.contentType(MediaType.APPLICATION_JSON)
				.accept(MediaType.APPLICATION_JSON)
				.body(envios.stream().map(Corpo::de).toList())
				.retrieve()
				.body(Tickets.class);
			List<Ticket> tickets = lidos == null || lidos.data() == null ? List.of() : lidos.data();
			if (tickets.size() != envios.size()) {
				// Sem saber qual ticket é de qual mensagem, repetir tocaria duas vezes quem já recebeu.
				log.error("O serviço de push devolveu {} tickets para {} mensagens", tickets.size(), envios.size());
				return Collections.nCopies(envios.size(), new Resposta(Resultado.RECUSADO, null, "resposta sem os tickets"));
			}
			return tickets.stream().map(ExpoPush::traduzir).toList();
		}
		catch (RestClientResponseException e) {
			int status = e.getStatusCode().value();
			if (status == 429 || status >= 500) {
				log.warn("O serviço de push respondeu {}; {} mensagens voltam para a fila", status, envios.size());
				return Collections.nCopies(envios.size(), new Resposta(Resultado.TENTAR_DE_NOVO, null, "HTTP " + status));
			}
			if (status == 401 || status == 403) {
				log.error("O serviço de push recusou a credencial ({}): confira EXPO_ACCESS_TOKEN", status);
				return Collections.nCopies(envios.size(), new Resposta(Resultado.TENTAR_DE_NOVO, null, "HTTP " + status));
			}
			if (envios.size() == 1) {
				log.warn("O serviço de push recusou uma mensagem ({}): {}", status, comeco(e.getResponseBodyAsString()));
				return List.of(new Resposta(Resultado.RECUSADO, null, "HTTP " + status));
			}
			// Nada saiu: divide para achar a mensagem com problema (ou os aparelhos de outro projeto da Expo).
			int meio = envios.size() / 2;
			List<Resposta> respostas = new ArrayList<>(enviar(envios.subList(0, meio)));
			respostas.addAll(enviar(envios.subList(meio, envios.size())));
			return respostas;
		}
		catch (RestClientException e) {
			log.warn("Sem resposta do serviço de push ({}); {} mensagens voltam para a fila", e.getMessage(), envios.size());
			return Collections.nCopies(envios.size(), new Resposta(Resultado.TENTAR_DE_NOVO, null, "sem resposta"));
		}
	}

	@Override
	public Map<String, Resposta> recibos(Collection<String> tickets) {
		if (tickets.isEmpty()) {
			return Map.of();
		}
		try {
			Recibos lidos = http.post()
				.uri("/getReceipts")
				.contentType(MediaType.APPLICATION_JSON)
				.accept(MediaType.APPLICATION_JSON)
				.body(new PedirRecibos(tickets))
				.retrieve()
				.body(Recibos.class);
			Map<String, Resposta> respostas = new LinkedHashMap<>();
			if (lidos != null && lidos.data() != null) {
				lidos.data().forEach((id, recibo) -> respostas.put(id, traduzir(recibo)));
			}
			return respostas;
		}
		catch (RestClientException e) {
			log.warn("Não deu para ler os recibos do push agora: {}", e.getMessage());
			return Map.of();
		}
	}

	@Override
	public boolean deVerdade() {
		return true;
	}

	private static Resposta traduzir(Ticket t) {
		if ("ok".equals(t.status())) {
			return Resposta.aceito(t.id());
		}
		String erro = t.details() == null || t.details().error() == null ? "sem código" : t.details().error();
		return switch (erro) {
			case "DeviceNotRegistered" -> new Resposta(Resultado.APARELHO_SAIU, null, erro);
			case "MessageRateExceeded" -> new Resposta(Resultado.TENTAR_DE_NOVO, null, erro);
			case "InvalidCredentials", "MismatchSenderId" -> {
				log.error("As credenciais do push estão erradas ({}): confira a chave da Apple ou do Firebase no projeto da Expo", erro);
				yield new Resposta(Resultado.RECUSADO, null, erro);
			}
			default -> {
				log.warn("O push foi recusado ({}): {}", erro, comeco(t.message()));
				yield new Resposta(Resultado.RECUSADO, null, erro);
			}
		};
	}

	/** O começo da mensagem de erro, sem o token do aparelho (ele aparece no texto da Expo). */
	private static String comeco(String texto) {
		if (texto == null) {
			return "";
		}
		String limpo = texto.replaceAll("Expo(nent)?PushToken\\[[^\\]]*]", "ExpoPushToken[…]");
		return limpo.length() <= 300 ? limpo : limpo.substring(0, 300) + "…";
	}

}
