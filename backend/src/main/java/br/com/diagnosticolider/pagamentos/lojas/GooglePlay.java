package br.com.diagnosticolider.pagamentos.lojas;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.PrivateKey;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import br.com.diagnosticolider.pagamentos.AvisoLido;
import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.Compra;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * O Google Play, pela Google Play Developer API. O comprovante é o código da compra (purchase token): cada compra nova ganha um, e as
 * renovações ficam no mesmo. Daqui dá para cancelar e devolver. Voltar atrás de um cancelamento é só com a pessoa, na página dela no Google.
 */
class GooglePlay implements LojaDeAplicativos {

	static final String CODIGO = "google";

	private static final String NOME = "Google Play";

	private static final String ACESSO = "https://www.googleapis.com/auth/androidpublisher";

	/** Só entra na página da assinatura o que cabe nela: o código do produto e o do app. */
	private static final String PAGINA = "https://play.google.com/store/account/subscriptions?sku=%s&package=%s";

	private final LojasProperties propriedades;

	private final RestClient rede;

	private final JsonMapper json;

	private final Clock clock;

	private final String conta;

	private final PrivateKey chave;

	/** O acesso que o Google deu à conta de serviço: vale por uma hora. */
	private record Acesso(String token, Instant ate) {
	}

	private volatile Acesso acesso;

	GooglePlay(LojasProperties propriedades, RestClient rede, JsonMapper json, Clock clock) {
		this.propriedades = propriedades;
		this.rede = rede;
		this.json = json;
		this.clock = clock;
		JsonNode arquivo;
		try {
			arquivo = json.readTree(propriedades.google().conta());
		}
		catch (JacksonException e) {
			// Sem a causa: a mensagem dela pode mostrar um pedaço da chave.
			throw new IllegalStateException("A conta de serviço do Google não abriu: cole o arquivo JSON inteiro.");
		}
		this.conta = arquivo.path("client_email").asString();
		this.chave = PedidoAssinado.chave("RSA", arquivo.path("private_key").asString());
	}

	@Override
	public String codigo() {
		return CODIGO;
	}

	@Override
	public String nome() {
		return NOME;
	}

	@Override
	public Set<Recurso> recursos() {
		return Set.of(Recurso.CANCELAR, Recurso.DEVOLVER);
	}

	@Override
	public String produto(Periodo periodo) {
		return propriedades.produto(periodo);
	}

	@Override
	public String gerenciar(Referencias r, Periodo periodo) {
		return PAGINA.formatted(no(produto(periodo)), no(propriedades.pacote()));
	}

	@Override
	public Optional<Compra> comprovar(String comprovante) {
		return achar(comprovante).flatMap(a -> propriedades.periodo(item(a).path("productId").asString()).map(periodo -> {
			String codigo = a.path("externalAccountIdentifiers").path("obfuscatedExternalAccountId").asString("");
			// Quem volta a assinar pela página do Google não passa pelo app: a compra diz qual ela continua.
			String anterior = a.path("linkedPurchaseToken").asString(a.path("outOfAppPurchaseContext").path("expiredPurchaseToken").asString(null));
			return new Compra(new Referencias(codigo(codigo), null, comprovante, null), anterior, periodo);
		}));
	}

	@Override
	public Optional<Retrato> consultar(Referencias r) {
		return achar(r.assinatura()).map(a -> retrato(r.assinatura(), a));
	}

	@Override
	public void entregar(Referencias r) {
		JsonNode a = achar(r.assinatura()).orElse(null);
		if (a != null && esperaEntrega(a)) {
			mandar("purchases/subscriptions/" + no(item(a).path("productId").asString()) + "/tokens/" + no(r.assinatura()) + ":acknowledge", Map.of());
		}
	}

	@Override
	public void cancelar(Referencias r) {
		if (r.assinatura() == null) {
			// A pessoa abriu a janela do Google e não comprou: não há o que cancelar.
			return;
		}
		try {
			mandar("purchases/subscriptionsv2/tokens/" + no(r.assinatura()) + ":cancel",
					Map.of("cancellationContext", Map.of("cancellationType", "USER_REQUESTED_STOP_RENEWALS")));
		}
		catch (FalhaNoProvedor e) {
			// Cancelar de novo é recusado por ele. Se já não renova, está feito.
			if (e.isPassageira() || consultar(r).filter(x -> x.renova() && x.situacao() != Retrato.Situacao.ENCERRADA).isPresent()) {
				throw e;
			}
		}
	}

	/** Devolve o pedido inteiro e encerra na hora. */
	@Override
	public void devolver(Referencias r, String cobranca) {
		if (pedido(cobranca).filter(p -> situacao(p) == CobrancaNoProvedor.Situacao.DEVOLVIDA).isEmpty()) {
			mandar("orders/" + no(cobranca) + ":refund?revoke=true", Map.of());
		}
	}

	@Override
	public AvisoLido ler(AvisoRecebido aviso) throws AvisoRecusado {
		PedidoAssinado.conferirAChave(propriedades, aviso);
		try {
			JsonNode mensagem = json.readTree(aviso.corpo()).path("message");
			JsonNode corpo = json.readTree(Base64.getDecoder().decode(mensagem.path("data").asString()));
			if (!propriedades.pacote().equals(corpo.path("packageName").asString())) {
				throw new AvisoRecusado("é de outro app");
			}
			String numero = mensagem.path("messageId").asString();
			JsonNode assinatura = corpo.path("subscriptionNotification");
			if (assinatura.hasNonNull("purchaseToken")) {
				return new AvisoLido(numero, "assinatura." + assinatura.path("notificationType").asInt(), daCompra(assinatura));
			}
			JsonNode devolvida = corpo.path("voidedPurchaseNotification");
			return devolvida.hasNonNull("purchaseToken") ? new AvisoLido(numero, "devolvida", daCompra(devolvida)) : new AvisoLido(numero, "teste", null);
		}
		catch (JacksonException | IllegalArgumentException e) {
			throw new AvisoRecusado("o corpo não é um aviso do Google Play");
		}
	}

	private static Referencias daCompra(JsonNode aviso) {
		return new Referencias(null, null, aviso.path("purchaseToken").asString(), null);
	}

	// ------------------------------------------------------------------ o que o Google conta

	private Retrato retrato(String compra, JsonNode a) {
		String estado = a.path("subscriptionState").asString("").replace("SUBSCRIPTION_STATE_", "");
		JsonNode item = item(a);
		JsonNode pedido = item.hasNonNull("latestSuccessfulOrderId") ? pedido(item.path("latestSuccessfulOrderId").asString()).orElse(null) : null;
		Instant ate = "ACTIVE".equals(estado) ? quando(item, "expiryTime") : fimDoPago(item, pedido);
		JsonNode renovacao = item.path("autoRenewingPlan");
		boolean valendo = ate != null && ate.isAfter(clock.instant());
		Retrato.Situacao situacao = switch (estado) {
			case "PENDING" -> Retrato.Situacao.AGUARDANDO;
			case "ACTIVE" -> Retrato.Situacao.EM_DIA;
			case "IN_GRACE_PERIOD", "ON_HOLD" -> Retrato.Situacao.ATRASADA;
			// Cancelada, ainda vale até o fim do que foi pago. Em pausa, quem pausou volta depois: até lá, acabou.
			case "CANCELED" -> valendo ? Retrato.Situacao.EM_DIA : Retrato.Situacao.ENCERRADA;
			default -> Retrato.Situacao.ENCERRADA;
		};
		boolean renova = renovacao.path("autoRenewEnabled").asBoolean(false) && situacao != Retrato.Situacao.ENCERRADA;
		Integer preco = renovacao.hasNonNull("recurringPrice") ? centavos(renovacao.path("recurringPrice")) : null;
		return new Retrato(situacao, compra, null, renova, quando(a, "startTime"), ate, NOME,
				pedido == null ? List.of() : List.of(cobranca(item.path("latestSuccessfulOrderId").asString(), pedido, preco)), preco, a.hasNonNull("testPurchase"),
				situacao == Retrato.Situacao.EM_DIA && esperaEntrega(a));
	}

	/**
	 * Na carência, o Google estica a data de fim dia a dia, e quem cancela nela pode ficar com essa data: o pedido é que diz até quando foi pago. Sem
	 * isto, cancelar com o cartão recusado pareceria um pagamento novo.
	 */
	private static Instant fimDoPago(JsonNode item, JsonNode pedido) {
		Instant ate = quando(item, "expiryTime");
		Instant pago = pedido == null ? null : quando(pedido.path("lineItems").path(0).path("subscriptionDetails"), "servicePeriodEndTime");
		return pago != null && ate != null && pago.isBefore(ate) ? pago : ate;
	}

	/** O último pedido que ele cobrou. */
	private static CobrancaNoProvedor cobranca(String numero, JsonNode pedido, Integer preco) {
		CobrancaNoProvedor.Situacao situacao = situacao(pedido);
		Instant feito = quando(pedido, "createTime");
		return new CobrancaNoProvedor(numero, pedido.hasNonNull("total") ? centavos(pedido.path("total")) : preco == null ? 0 : preco, situacao, NOME, feito,
				situacao.foiPaga() ? feito : null, situacao == CobrancaNoProvedor.Situacao.DEVOLVIDA ? quando(pedido, "lastEventTime") : null, null);
	}

	private static CobrancaNoProvedor.Situacao situacao(JsonNode pedido) {
		return switch (pedido.path("state").asString("")) {
			// Uma parte devolvida não encerra nada: a assinatura continua paga.
			case "PROCESSED", "PARTIALLY_REFUNDED" -> CobrancaNoProvedor.Situacao.PAGA;
			case "PENDING_REFUND", "REFUNDED" -> CobrancaNoProvedor.Situacao.DEVOLVIDA;
			case "CANCELED" -> CobrancaNoProvedor.Situacao.CANCELADA;
			default -> CobrancaNoProvedor.Situacao.ABERTA;
		};
	}

	private static boolean esperaEntrega(JsonNode assinatura) {
		return "ACKNOWLEDGEMENT_STATE_PENDING".equals(assinatura.path("acknowledgementState").asString(""));
	}

	/** Cada assinatura daqui tem um produto só. */
	private static JsonNode item(JsonNode assinatura) {
		return assinatura.path("lineItems").path(0);
	}

	private static UUID codigo(String texto) {
		try {
			return texto.isEmpty() ? null : UUID.fromString(texto);
		}
		catch (IllegalArgumentException e) {
			return null;
		}
	}

	private static Instant quando(JsonNode onde, String campo) {
		return onde.hasNonNull(campo) ? Instant.parse(onde.path(campo).asString()) : null;
	}

	/** Ele conta em unidades e em bilionésimos: units 49 e nanos 900000000 são R$ 49,90. */
	private static int centavos(JsonNode valor) {
		return Math.toIntExact(valor.path("units").asLong(0) * 100 + Math.round(valor.path("nanos").asLong(0) / 10_000_000.0));
	}

	// ------------------------------------------------------------------ a conversa com o Google

	/** A compra (vazio: o Google não a conhece). A que acabou há mais de 60 dias ele já não conta. */
	private Optional<JsonNode> achar(String compra) {
		return compra == null || compra.isBlank() || compra.length() > 1000 ? Optional.empty()
				: Optional.ofNullable(pedir(HttpMethod.GET, "purchases/subscriptionsv2/tokens/" + no(compra), null));
	}

	private Optional<JsonNode> pedido(String numero) {
		return Optional.ofNullable(pedir(HttpMethod.GET, "orders/" + no(numero), null));
	}

	private void mandar(String caminho, Map<String, Object> corpo) {
		if (pedir(HttpMethod.POST, caminho, corpo) == null) {
			throw FalhaNoProvedor.definitiva("O Google Play não aceitou o pedido (" + caminho.replaceAll(".*:|\\?.*", "") + ").");
		}
	}

	/** O que ele respondeu (nulo: não conhece o que foi pedido, ou não aceita). */
	private JsonNode pedir(HttpMethod metodo, String caminho, Map<String, Object> corpo) {
		URI endereco = URI.create(propriedades.google().api() + "/androidpublisher/v3/applications/" + no(propriedades.pacote()) + "/" + caminho);
		try {
			var pedido = rede.method(metodo).uri(endereco).header(HttpHeaders.AUTHORIZATION, "Bearer " + acesso());
			if (corpo != null) {
				pedido.contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsBytes(corpo));
			}
			return pedido.exchange((p, resposta) -> lerResposta(resposta));
		}
		catch (ResourceAccessException e) {
			throw FalhaNoProvedor.passageira("O Google Play não respondeu.", e);
		}
	}

	private JsonNode lerResposta(ClientHttpResponse resposta) throws IOException {
		int estado = resposta.getStatusCode().value();
		if (estado >= 200 && estado < 300) {
			byte[] corpo = resposta.getBody().readAllBytes();
			return corpo.length == 0 ? json.createObjectNode() : json.readTree(corpo);
		}
		if (estado == 400 || estado == 404 || estado == 410) {
			return null;
		}
		if (estado == 401 || estado == 403) {
			acesso = null;
			throw FalhaNoProvedor.definitiva("O Google Play recusou a conta de serviço: confira as permissões dela no Play Console.");
		}
		throw FalhaNoProvedor.passageira("O Google Play respondeu " + estado + ".", null);
	}

	private String acesso() {
		Acesso atual = acesso;
		Instant agora = clock.instant();
		if (atual != null && atual.ate().isAfter(agora)) {
			return atual.token();
		}
		String entrada = propriedades.google().entrada();
		String pedido = PedidoAssinado.assinar(json, Map.of("alg", "RS256", "typ", "JWT"),
				Map.of("iss", conta, "scope", ACESSO, "aud", entrada, "iat", agora.getEpochSecond(), "exp", agora.plus(Duration.ofMinutes(30)).getEpochSecond()),
				chave);
		JsonNode resposta = rede.post()
			.uri(URI.create(entrada))
			.contentType(MediaType.APPLICATION_FORM_URLENCODED)
			.body("grant_type=" + no("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + pedido)
			.exchange((p, r) -> r.getStatusCode().is2xxSuccessful() ? json.readTree(r.getBody().readAllBytes()) : null);
		if (resposta == null) {
			throw FalhaNoProvedor.passageira("O Google não deixou a conta de serviço entrar.", null);
		}
		// Troca uns minutos antes de vencer.
		acesso = new Acesso(resposta.path("access_token").asString(), agora.plusSeconds(resposta.path("expires_in").asLong(600)).minusSeconds(300));
		return acesso.token();
	}

	private static String no(String texto) {
		return URLEncoder.encode(texto, StandardCharsets.UTF_8);
	}

}
