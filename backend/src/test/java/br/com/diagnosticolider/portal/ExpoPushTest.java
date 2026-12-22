package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.headerDoesNotExist;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import br.com.diagnosticolider.portal.ServicoDePush.Envio;
import br.com.diagnosticolider.portal.ServicoDePush.Resposta;
import br.com.diagnosticolider.portal.ServicoDePush.Resultado;

/** Garante o contrato com o serviço de push da Expo sem enviar nada de verdade. */
class ExpoPushTest {

	private static final String URL = "https://exp.host/--/api/v2/push";

	private final RestClient.Builder builder = RestClient.builder();

	private final MockRestServiceServer expo = MockRestServiceServer.bindTo(builder).build();

	private static Envio envio(int n) {
		return new Envio("ExponentPushToken[aparelho-numero-" + n + "]",
				new RegrasDoPush.Mensagem("comunidade", "Título " + n, "Texto", "/portal-lider/comunidade?post=" + n, false), (long) n, 3,
				"aviso-" + n);
	}

	private static String json(String corpo) {
		return corpo.replace('\'', '"');
	}

	@Test
	void mandaCadaCampoComoAExpoPede() {
		expo.expect(requestTo(URL + "/send"))
			.andExpect(header("Authorization", "Bearer segredo"))
			.andExpect(jsonPath("$[0].to").value("ExponentPushToken[aparelho-numero-1]"))
			.andExpect(jsonPath("$[0].title").value("Título 1"))
			.andExpect(jsonPath("$[0].data.url").value("/portal-lider/comunidade?post=1"))
			.andExpect(jsonPath("$[0].data.aviso").value("1"))
			.andExpect(jsonPath("$[0].channelId").value("comunidade"))
			.andExpect(jsonPath("$[0].threadId").value("comunidade"))
			.andExpect(jsonPath("$[0].tag").value("aviso-1"))
			.andExpect(jsonPath("$[0].collapseId").value("aviso-1"))
			.andExpect(jsonPath("$[0].priority").value("high"))
			.andExpect(jsonPath("$[0].ttl").value(86400))
			.andExpect(jsonPath("$[0].badge").value(3))
			.andRespond(withSuccess(json("{'data':[{'status':'ok','id':'t1'}]}"), MediaType.APPLICATION_JSON));

		assertThat(new ExpoPush(builder, URL, "segredo").enviar(List.of(envio(1)))).containsExactly(Resposta.aceito("t1"));
		expo.verify();
	}

	@Test
	void cadaTicketViraARespostaDaSuaMensagem() {
		expo.expect(requestTo(URL + "/send"))
			.andExpect(headerDoesNotExist("Authorization"))
			.andRespond(withSuccess(json("""
					{'data':[{'status':'ok','id':'t1'},
					 {'status':'error','message':'x','details':{'error':'DeviceNotRegistered'}},
					 {'status':'error','message':'x','details':{'error':'MessageTooBig'}},
					 {'status':'error','message':'x','details':{'error':'MessageRateExceeded'}},
					 {'status':'error','message':'x','details':{'error':'InvalidCredentials','fault':'developer'}},
					 {'status':'error','message':'x'}]}"""), MediaType.APPLICATION_JSON));

		assertThat(new ExpoPush(builder, URL, null).enviar(Stream.of(1, 2, 3, 4, 5, 6).map(ExpoPushTest::envio).toList()))
			.extracting(Resposta::resultado)
			.containsExactly(Resultado.ACEITO, Resultado.APARELHO_SAIU, Resultado.RECUSADO, Resultado.TENTAR_DE_NOVO,
					Resultado.RECUSADO, Resultado.RECUSADO);
	}

	@Test
	void umaMensagemComProblemaNaoDerrubaAsOutras() {
		String recusa = json("{'errors':[{'code':'VALIDATION_ERROR','message':'x'}]}");
		expo.expect(jsonPath("$.length()").value(4)).andRespond(withStatus(HttpStatus.BAD_REQUEST).body(recusa));
		expo.expect(jsonPath("$.length()").value(2))
			.andRespond(withSuccess(json("{'data':[{'status':'ok','id':'t1'},{'status':'ok','id':'t2'}]}"), MediaType.APPLICATION_JSON));
		expo.expect(jsonPath("$.length()").value(2)).andRespond(withStatus(HttpStatus.BAD_REQUEST).body(recusa));
		expo.expect(jsonPath("$[0].data.aviso").value("3")).andRespond(withStatus(HttpStatus.BAD_REQUEST).body(recusa));
		expo.expect(jsonPath("$[0].data.aviso").value("4"))
			.andRespond(withSuccess(json("{'data':[{'status':'ok','id':'t4'}]}"), MediaType.APPLICATION_JSON));

		assertThat(new ExpoPush(builder, URL, null).enviar(Stream.of(1, 2, 3, 4).map(ExpoPushTest::envio).toList()))
			.containsExactly(Resposta.aceito("t1"), Resposta.aceito("t2"), new Resposta(Resultado.RECUSADO, null, "HTTP 400"),
					Resposta.aceito("t4"));
		expo.verify();
	}

	@Test
	void servicoForaLimiteECredencialVoltamParaAFila() {
		for (HttpStatus status : List.of(HttpStatus.TOO_MANY_REQUESTS, HttpStatus.SERVICE_UNAVAILABLE, HttpStatus.UNAUTHORIZED)) {
			expo.reset();
			expo.expect(requestTo(URL + "/send")).andRespond(withStatus(status));
			assertThat(new ExpoPush(builder, URL, null).enviar(List.of(envio(1), envio(2)))).as(status.toString())
				.hasSize(2)
				.allMatch(r -> r.resultado() == Resultado.TENTAR_DE_NOVO);
		}
		expo.reset();
		expo.expect(requestTo(URL + "/send")).andRespond(withException(new IOException("sem rede")));
		assertThat(new ExpoPush(builder, URL, null).enviar(List.of(envio(1)))).allMatch(r -> r.resultado() == Resultado.TENTAR_DE_NOVO);
	}

	@Test
	void osRecibosVemPeloTicketEOQueFaltaFicaDeFora() {
		expo.expect(requestTo(URL + "/getReceipts"))
			.andExpect(jsonPath("$.ids.length()").value(3))
			.andRespond(withSuccess(json("""
					{'data':{'a':{'status':'ok'},'b':{'status':'error','message':'x','details':{'error':'DeviceNotRegistered'}}}}"""),
					MediaType.APPLICATION_JSON));
		Map<String, Resposta> recibos = new ExpoPush(builder, URL, null).recibos(List.of("a", "b", "c"));
		assertThat(recibos).containsOnlyKeys("a", "b");
		assertThat(recibos.get("a").resultado()).isEqualTo(Resultado.ACEITO);
		assertThat(recibos.get("b").resultado()).isEqualTo(Resultado.APARELHO_SAIU);
	}

	@Test
	void semResposta_osRecibosFicamParaDepois() {
		expo.expect(requestTo(URL + "/getReceipts")).andRespond(withStatus(HttpStatus.BAD_GATEWAY));
		assertThat(new ExpoPush(builder, URL, null).recibos(List.of("a"))).isEmpty();
	}

}
