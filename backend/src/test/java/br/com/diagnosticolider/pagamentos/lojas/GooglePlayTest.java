package br.com.diagnosticolider.pagamentos.lojas;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.pagamentos.AvisoLido;
import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.ContratoDaLoja;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Retrato;
import tools.jackson.databind.JsonNode;

/** A conversa com a Google Play Developer API, com um Google que responde neste computador. */
class GooglePlayTest extends ContratoDaLoja {

	private static final String CONTA = "servidor@projeto.iam.gserviceaccount.com";

	/** Uma compra no Google: os campos do jeito que a documentação dele descreve. */
	private static final class NoGoogle {

		final Map<String, Object> compra = new LinkedHashMap<>();

		final Map<String, Object> item = new LinkedHashMap<>();

		final Map<String, Object> plano = new LinkedHashMap<>();

		final Map<String, Object> pedido = new LinkedHashMap<>();

	}

	private static final class GoogleNaRede extends LojaNaRede {

		private final KeyPair chaves = chaves("RSA", 2048);

		private final Map<String, NoGoogle> compras = new HashMap<>();

		private final List<String> pedidos = new ArrayList<>();

		private byte[] ultimoAviso;

		private int entradas;

		@Override
		Resposta responder(String metodo, String caminho, String busca, String autorizacao, byte[] corpo) {
			if ("/token".equals(caminho)) {
				return entrar(new String(corpo, StandardCharsets.UTF_8));
			}
			if (!"Bearer o-acesso".equals(autorizacao)) {
				return new Resposta(401, null);
			}
			String onde = caminho.replace("/androidpublisher/v3/applications/" + PACOTE + "/", "");
			pedidos.add(metodo + " " + onde + (busca == null ? "" : "?" + busca));
			if (onde.startsWith("orders/")) {
				return doPedido(onde.substring("orders/".length()));
			}
			String acao = onde.contains(":") ? onde.substring(onde.indexOf(':')) : "";
			NoGoogle g = compras.get(onde.replaceAll(".*/tokens/", "").replace(acao, ""));
			if (g == null) {
				return new Resposta(400, Map.of("error", Map.of("code", 400, "message", "The purchase token does not match the package name.")));
			}
			return switch (acao) {
				case "" -> new Resposta(200, g.compra);
				case ":acknowledge" -> {
					g.compra.put("acknowledgementState", "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED");
					yield new Resposta(204, null);
				}
				case ":cancel" -> {
					boolean jaEra = "SUBSCRIPTION_STATE_CANCELED".equals(g.compra.get("subscriptionState"));
					parar(g);
					yield jaEra ? new Resposta(400, Map.of("error", Map.of("code", 400))) : new Resposta(200, Map.of());
				}
				default -> new Resposta(404, null);
			};
		}

		private Resposta entrar(String corpo) {
			entradas++;
			String jwt = URLDecoder.decode(corpo.replaceAll(".*assertion=", ""), StandardCharsets.UTF_8);
			JsonNode quem = conferir(jwt, chaves.getPublic());
			boolean certo = quem != null && CONTA.equals(quem.path("iss").asString()) && (ENDERECO + "/token").equals(quem.path("aud").asString())
					&& "https://www.googleapis.com/auth/androidpublisher".equals(quem.path("scope").asString())
					&& corpo.startsWith("grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&");
			return certo ? new Resposta(200, Map.of("access_token", "o-acesso", "expires_in", 3599, "token_type", "Bearer"))
					: new Resposta(400, Map.of("error", "invalid_grant"));
		}

		private Resposta doPedido(String numero) {
			boolean devolve = numero.endsWith(":refund");
			String qual = numero.replace(":refund", "");
			NoGoogle g = compras.values().stream().filter(x -> qual.equals(x.pedido.get("orderId"))).findFirst().orElse(null);
			if (g == null) {
				return new Resposta(404, null);
			}
			if (!devolve) {
				return new Resposta(200, g.pedido);
			}
			g.pedido.put("state", "REFUNDED");
			g.pedido.put("lastEventTime", Instant.now().toString());
			g.compra.put("subscriptionState", "SUBSCRIPTION_STATE_EXPIRED");
			g.item.put("expiryTime", Instant.now().toString());
			g.plano.remove("autoRenewEnabled");
			return new Resposta(200, null);
		}

		private static void parar(NoGoogle g) {
			g.compra.put("subscriptionState", "SUBSCRIPTION_STATE_CANCELED");
			// Ele não manda o campo quando é falso.
			g.plano.remove("autoRenewEnabled");
		}

		private void avisar(Map<String, Object> oQue) {
			Map<String, Object> dados = new LinkedHashMap<>(Map.of("version", "1.0", "packageName", PACOTE, "eventTimeMillis", "1800000000000"));
			dados.putAll(oQue);
			ultimoAviso = json.writeValueAsBytes(Map.of("message", Map.of("data", Base64.getEncoder().encodeToString(json.writeValueAsBytes(dados)), "messageId",
					"136969346945"), "subscription", "projects/projeto/subscriptions/compras"));
		}

	}

	private final GoogleNaRede google = new GoogleNaRede();

	private final GooglePlay loja = new GooglePlay(propriedades(google.chaves), google.rede(), google.json, Clock.systemUTC());

	private LojasProperties propriedades(KeyPair chaves) {
		String arquivo = google.json.writeValueAsString(Map.of("type", "service_account", "client_email", CONTA, "private_key", LojaNaRede.pem(chaves)));
		return new LojasProperties(LojaNaRede.PACOTE, "premium_mensal", "premium_anual", LojaNaRede.CHAVE, new LojasProperties.Apple(null, null, null, null, null),
				new LojasProperties.Google(arquivo, LojaNaRede.ENDERECO, LojaNaRede.ENDERECO + "/token"));
	}

	@Override
	protected LojaDeAplicativos loja() {
		return loja;
	}

	@Override
	protected String comprar(UUID codigo) {
		String token = "compra." + UUID.randomUUID().toString().replace("-", "") + "-AO_J1OxT";
		String pedido = "GPA.3372-4150-8203-" + (10000 + google.compras.size());
		NoGoogle g = new NoGoogle();
		Instant agora = Instant.now();
		g.plano.putAll(Map.of("autoRenewEnabled", true, "recurringPrice", Map.of("currencyCode", "BRL", "units", "49", "nanos", 900_000_000)));
		g.item.putAll(Map.of("productId", "premium_mensal", "expiryTime", agora.plus(Duration.ofDays(30)).toString(), "autoRenewingPlan", g.plano,
				"latestSuccessfulOrderId", pedido, "offerDetails", Map.of("basePlanId", "mensal")));
		g.compra.putAll(Map.of("kind", "androidpublisher#subscriptionPurchaseV2", "startTime", agora.toString(), "regionCode", "BR", "subscriptionState",
				"SUBSCRIPTION_STATE_ACTIVE", "acknowledgementState", "ACKNOWLEDGEMENT_STATE_PENDING", "lineItems", List.of(g.item)));
		if (codigo != null) {
			g.compra.put("externalAccountIdentifiers", Map.of("obfuscatedExternalAccountId", codigo.toString()));
		}
		g.pedido.putAll(Map.of("orderId", pedido, "purchaseToken", token, "state", "PROCESSED", "createTime", agora.toString(), "lastEventTime", agora.toString(),
				"total", Map.of("currencyCode", "BRL", "units", "49", "nanos", 900_000_000)));
		google.compras.put(token, g);
		google.avisar(Map.of("subscriptionNotification", Map.of("version", "1.0", "notificationType", 4, "purchaseToken", token)));
		return token;
	}

	@Override
	protected void cancelarNaLoja(String comprovante) {
		GoogleNaRede.parar(google.compras.get(comprovante));
	}

	@Override
	protected AvisoRecebido ultimoAviso() {
		return new AvisoRecebido(Map.of(), LojaNaRede.CHAVE, google.ultimoAviso);
	}

	private NoGoogle compra(String comprovante) {
		return google.compras.get(comprovante);
	}

	/** Sem a confirmação em 3 dias, o Google devolve o dinheiro e tira o acesso. */
	@Test
	void aCompraNovaEsperaAEntrega() {
		String comprovante = comprar(codigo);
		assertThat(agora(comprovante).aEntregar()).isTrue();

		loja.entregar(de(comprovante));

		assertThat(google.pedidos).contains("POST purchases/subscriptions/premium_mensal/tokens/" + comprovante + ":acknowledge");
	}

	/** O Pix e o boleto do Google Play levam um tempo: não há o que entregar ainda. */
	@Test
	void aQueEsperaOPagamentoFicaAguardando() {
		String comprovante = comprar(codigo);
		compra(comprovante).compra.put("subscriptionState", "SUBSCRIPTION_STATE_PENDING");
		compra(comprovante).item.remove("latestSuccessfulOrderId");
		compra(comprovante).item.remove("expiryTime");

		assertThat(agora(comprovante)).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.AGUARDANDO);
			assertThat(r.aEntregar()).isFalse();
			assertThat(r.cobrancas()).isEmpty();
		});
	}

	@Test
	void enquantoOGoogleTentaCobrarFicaEmAtraso() {
		String comprovante = comprar(codigo);
		for (String tentando : List.of("SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_ON_HOLD")) {
			compra(comprovante).compra.put("subscriptionState", tentando);
			assertThat(agora(comprovante).situacao()).isEqualTo(Retrato.Situacao.ATRASADA);
		}
	}

	@Test
	void aCanceladaQueJaVenceuEAPausadaAcabaram() {
		String comprovante = comprar(codigo);
		compra(comprovante).compra.put("subscriptionState", "SUBSCRIPTION_STATE_PAUSED");
		assertThat(agora(comprovante).situacao()).isEqualTo(Retrato.Situacao.ENCERRADA);

		cancelarNaLoja(comprovante);
		compra(comprovante).item.put("expiryTime", Instant.now().minusSeconds(60).toString());
		assertThat(agora(comprovante).situacao()).isEqualTo(Retrato.Situacao.ENCERRADA);
	}

	/** Na carência ele estica a data de fim, e quem cancela nela fica com a data esticada: até quando foi pago, quem diz é o pedido. */
	@Test
	void aDataEsticadaPelaCarenciaNaoContaComoPaga() {
		String comprovante = comprar(codigo);
		Instant pago = Instant.now().minusSeconds(3600).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
		pagoAte(comprovante, pago);
		compra(comprovante).item.put("expiryTime", Instant.now().plus(Duration.ofDays(6)).toString());

		compra(comprovante).compra.put("subscriptionState", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD");
		assertThat(agora(comprovante)).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.ATRASADA);
			assertThat(r.valeAte()).isEqualTo(pago);
		});

		cancelarNaLoja(comprovante);
		assertThat(agora(comprovante)).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.ENCERRADA);
			assertThat(r.valeAte()).isEqualTo(pago);
		});
	}

	/** Quem cancela em dia tem o resto do período. */
	@Test
	void aCanceladaValeAteOFimDoQueFoiPago() {
		String comprovante = comprar(codigo);
		Instant pago = Instant.now().plus(Duration.ofDays(20)).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
		pagoAte(comprovante, pago);

		cancelarNaLoja(comprovante);

		assertThat(agora(comprovante)).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
			assertThat(r.renova()).isFalse();
			assertThat(r.valeAte()).isEqualTo(pago);
		});
	}

	/** O período que o pedido pagou, no lugar em que o Google o escreve. */
	private void pagoAte(String comprovante, Instant fim) {
		compra(comprovante).pedido.put("lineItems", List.of(Map.of("productId", "premium_mensal", "subscriptionDetails",
				Map.of("basePlanId", "mensal", "servicePeriodStartTime", fim.minus(Duration.ofDays(30)).toString(), "servicePeriodEndTime", fim.toString()))));
	}

	/** Quem volta a assinar pela página do Google ganha outra compra, que diz qual ela continua. */
	@Test
	void aCompraNovaDizQualContinua() {
		String comprovante = comprar(null);
		compra(comprovante).compra.put("linkedPurchaseToken", "a-de-antes");

		assertThat(loja.comprovar(comprovante).orElseThrow().anterior()).isEqualTo("a-de-antes");
		assertThat(loja.comprovar(comprar(codigo)).orElseThrow().anterior()).isNull();
	}

	@Test
	void aCompraDeQuemTestaOAppEDeTeste() {
		String comprovante = comprar(codigo);
		assertThat(agora(comprovante).deTeste()).isFalse();

		compra(comprovante).compra.put("testPurchase", Map.of());

		assertThat(agora(comprovante).deTeste()).isTrue();
	}

	/** Uma parte do valor de volta não encerra nada. */
	@Test
	void aDevolucaoDeUmaParteContinuaPaga() {
		String comprovante = comprar(codigo);
		compra(comprovante).pedido.put("state", "PARTIALLY_REFUNDED");

		assertThat(agora(comprovante).cobrancas()).singleElement().extracting(CobrancaNoProvedor::situacao).isEqualTo(CobrancaNoProvedor.Situacao.PAGA);
	}

	@Test
	void devolverEncerraNaHora() {
		String comprovante = comprar(codigo);
		String pedido = (String) compra(comprovante).pedido.get("orderId");

		loja.devolver(de(comprovante), pedido);

		assertThat(google.pedidos).contains("POST orders/" + pedido + ":refund?revoke=true");
	}

	@Test
	void oAvisoDeDevolucaoEODeTeste() throws AvisoRecusado {
		String comprovante = comprar(codigo);
		google.avisar(Map.of("voidedPurchaseNotification", Map.of("purchaseToken", comprovante, "orderId", "GPA.1", "productType", 1, "refundType", 1)));
		assertThat(loja.ler(ultimoAviso()).de().assinatura()).isEqualTo(comprovante);

		google.avisar(Map.of("testNotification", Map.of("version", "1.0")));
		AvisoLido teste = loja.ler(ultimoAviso());
		assertThat(teste.de()).isNull();
	}

	@Test
	void recusaOAvisoDeOutroApp() {
		google.avisar(Map.of("packageName", "com.outro.app", "testNotification", Map.of()));

		assertThatThrownBy(() -> loja.ler(ultimoAviso())).isInstanceOf(AvisoRecusado.class);
	}

	/** O acesso vale por uma hora: não entra de novo a cada pergunta. */
	@Test
	void entraUmaVezSo() {
		String comprovante = comprar(codigo);
		agora(comprovante);
		agora(comprovante);

		assertThat(google.entradas).isEqualTo(1);
	}

	@Test
	void umaContaSemPermissaoNaoEOMesmoQueUmaCompraQueNaoExiste() {
		String comprovante = comprar(codigo);
		agora(comprovante);
		google.aProxima = new LojaNaRede.Resposta(403, null);

		assertThatThrownBy(() -> loja.comprovar(comprovante)).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isFalse());
		assertThat(loja.comprovar(comprovante)).isPresent();
	}

	@Test
	void umArquivoErradoNaoSobe() {
		var errada = new LojasProperties(LojaNaRede.PACOTE, "a", "b", LojaNaRede.CHAVE, new LojasProperties.Apple(null, null, null, null, null),
				new LojasProperties.Google("isto não é o arquivo", null, null));

		assertThatThrownBy(() -> new GooglePlay(errada, google.rede(), google.json, Clock.systemUTC())).isInstanceOf(IllegalStateException.class);
	}

}
