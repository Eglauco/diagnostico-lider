package br.com.diagnosticolider.pagamentos.lojas;

import java.io.IOException;
import java.net.URI;
import java.security.PrivateKey;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.http.HttpHeaders;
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
 * A App Store, pela App Store Server API. O comprovante é o número da transação, e a assinatura leva o número da primeira
 * (originalTransactionId), que não muda enquanto a pessoa usa o mesmo ID Apple, nem quando ela volta a assinar meses depois. Cancelar e pedir
 * o dinheiro de volta é só com a pessoa: a Apple não deixa o app fazer isso por ela.
 */
class AppStore implements LojaDeAplicativos {

	static final String CODIGO = "apple";

	private static final String NOME = "App Store";

	private static final Pattern TRANSACAO = Pattern.compile("\\d{1,40}");

	/** Os estados de uma assinatura na App Store: 1 valendo, 2 acabou, 3 tentando cobrar, 4 no período de carência, 5 devolvida. */
	private static final int VALENDO = 1;

	private static final int TENTANDO_COBRAR = 3;

	private static final int NA_CARENCIA = 4;

	private final LojasProperties propriedades;

	private final RestClient rede;

	private final JsonMapper json;

	private final Clock clock;

	private final PrivateKey chave;

	AppStore(LojasProperties propriedades, RestClient rede, JsonMapper json, Clock clock) {
		this.propriedades = propriedades;
		this.rede = rede;
		this.json = json;
		this.clock = clock;
		this.chave = PedidoAssinado.chave("EC", propriedades.apple().chave());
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
		return Set.of();
	}

	@Override
	public String produto(Periodo periodo) {
		return propriedades.produto(periodo);
	}

	@Override
	public String gerenciar(Referencias r, Periodo periodo) {
		return "https://apps.apple.com/account/subscriptions";
	}

	@Override
	public Optional<String> pedirDeVolta() {
		return Optional.of("https://reportaproblem.apple.com");
	}

	@Override
	public Optional<Compra> comprovar(String comprovante) {
		return achar(comprovante).flatMap(a -> propriedades.periodo(a.transacao().path("productId").asString())
			.map(periodo -> new Compra(new Referencias(codigo(a.transacao()), null, primeira(a.transacao()), null), null, periodo)));
	}

	@Override
	public Optional<Retrato> consultar(Referencias r) {
		return achar(r.assinatura()).map(AppStore::retrato);
	}

	@Override
	public void cancelar(Referencias r) {
		throw FalhaNoProvedor.definitiva("Só a pessoa cancela uma assinatura da App Store.");
	}

	@Override
	public AvisoLido ler(AvisoRecebido aviso) throws AvisoRecusado {
		PedidoAssinado.conferirAChave(propriedades, aviso);
		try {
			JsonNode corpo = PedidoAssinado.corpo(json, json.readTree(aviso.corpo()).path("signedPayload").asString());
			String tipo = corpo.path("notificationType").asString();
			JsonNode dados = corpo.path("data");
			Referencias de = null;
			if (dados.hasNonNull("signedTransactionInfo")) {
				if (!propriedades.pacote().equals(dados.path("bundleId").asString())) {
					throw new AvisoRecusado("é de outro app");
				}
				JsonNode transacao = PedidoAssinado.corpo(json, dados.path("signedTransactionInfo").asString());
				de = new Referencias(codigo(transacao), null, primeira(transacao), null);
			}
			return new AvisoLido(corpo.path("notificationUUID").asString(), corpo.hasNonNull("subtype") ? tipo + "." + corpo.path("subtype").asString() : tipo, de);
		}
		catch (JacksonException | IllegalArgumentException e) {
			throw new AvisoRecusado("o corpo não é um aviso da App Store");
		}
	}

	// ------------------------------------------------------------------ a conversa com a App Store

	/** Uma assinatura como a App Store a mostra. */
	private record Achada(int estado, JsonNode transacao, JsonNode renovacao, boolean deTeste) {
	}

	/**
	 * Procura entre as de verdade e, sem achar, entre as de teste: as do TestFlight e as dos revisores só existem lá. Até a primeira versão do
	 * app entrar no ar, a App Store recusa a chave certa no endereço das de verdade (vários desenvolvedores contam isso no fórum dela): a
	 * recusa só vale se o outro endereço também não achar. Sem isso, a compra do revisor não abriria nada.
	 */
	private Optional<Achada> achar(String transacao) {
		if (transacao == null || !TRANSACAO.matcher(transacao).matches()) {
			return Optional.empty();
		}
		FalhaNoProvedor recusa = null;
		try {
			Optional<Achada> deVerdade = achar(propriedades.apple().producao(), transacao, false);
			if (deVerdade.isPresent()) {
				return deVerdade;
			}
		}
		catch (FalhaNoProvedor e) {
			if (e.isPassageira()) {
				throw e;
			}
			recusa = e;
		}
		Optional<Achada> deTeste = achar(propriedades.apple().testes(), transacao, true);
		if (deTeste.isEmpty() && recusa != null) {
			throw recusa;
		}
		return deTeste;
	}

	/** Só há um grupo de assinaturas no app. Com mais de uma nele, vale a que foi pedida e, na falta dela, a mais nova. */
	private Optional<Achada> achar(String endereco, String transacao, boolean deTeste) {
		JsonNode corpo = perguntar(endereco + "/inApps/v1/subscriptions/" + transacao);
		if (corpo == null) {
			return Optional.empty();
		}
		List<Achada> todas = new ArrayList<>();
		for (JsonNode grupo : corpo.path("data")) {
			for (JsonNode uma : grupo.path("lastTransactions")) {
				todas.add(new Achada(uma.path("status").asInt(), PedidoAssinado.corpo(json, uma.path("signedTransactionInfo").asString()),
						PedidoAssinado.corpo(json, uma.path("signedRenewalInfo").asString()), deTeste));
			}
		}
		return todas.stream()
			.filter(a -> propriedades.periodo(a.transacao().path("productId").asString()).isPresent())
			.max(Comparator.comparing((Achada a) -> transacao.equals(primeira(a.transacao())) || transacao.equals(numero(a.transacao())))
				.thenComparing(a -> a.transacao().path("purchaseDate").asLong()));
	}

	/** O que ela respondeu (nulo: não conhece esta transação). */
	private JsonNode perguntar(String endereco) {
		try {
			return rede.get()
				.uri(URI.create(endereco))
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + apresentacao())
				.exchange((pedido, resposta) -> lerResposta(resposta));
		}
		catch (ResourceAccessException e) {
			throw FalhaNoProvedor.passageira("A App Store não respondeu.", e);
		}
	}

	private JsonNode lerResposta(ClientHttpResponse resposta) throws IOException {
		int estado = resposta.getStatusCode().value();
		if (estado == 200) {
			return json.readTree(resposta.getBody().readAllBytes());
		}
		// 400: o número não tem o formato dela. 404: ela não o conhece neste ambiente.
		if (estado == 404 || estado == 400) {
			return null;
		}
		if (estado == 401) {
			throw FalhaNoProvedor.definitiva("A App Store recusou a chave deste servidor.");
		}
		throw FalhaNoProvedor.passageira("A App Store respondeu " + estado + ".", null);
	}

	private String apresentacao() {
		Instant agora = clock.instant();
		return PedidoAssinado.assinar(json, Map.of("alg", "ES256", "kid", propriedades.apple().chaveId(), "typ", "JWT"),
				Map.of("iss", propriedades.apple().emissor(), "iat", agora.getEpochSecond(), "exp", agora.plus(Duration.ofMinutes(10)).getEpochSecond(), "aud",
						"appstoreconnect-v1", "bid", propriedades.pacote()),
				chave);
	}

	private static Retrato retrato(Achada a) {
		JsonNode t = a.transacao();
		Retrato.Situacao situacao = switch (a.estado()) {
			case VALENDO -> Retrato.Situacao.EM_DIA;
			case TENTANDO_COBRAR, NA_CARENCIA -> Retrato.Situacao.ATRASADA;
			default -> Retrato.Situacao.ENCERRADA;
		};
		Instant comprada = quando(t, "purchaseDate");
		Instant devolvida = quando(t, "revocationDate");
		int pago = centavos(t.path("price"));
		var cobranca = new CobrancaNoProvedor(numero(t), pago, devolvida == null ? CobrancaNoProvedor.Situacao.PAGA : CobrancaNoProvedor.Situacao.DEVOLVIDA,
				NOME, comprada, comprada, devolvida, null);
		JsonNode proximo = a.renovacao().path("renewalPrice");
		return new Retrato(situacao, primeira(t), null, situacao != Retrato.Situacao.ENCERRADA && a.renovacao().path("autoRenewStatus").asInt() == 1, comprada,
				quando(t, "expiresDate"), NOME, List.of(cobranca), proximo.isNumber() ? centavos(proximo) : pago, a.deTeste(), false);
	}

	private static String numero(JsonNode transacao) {
		return transacao.path("transactionId").asString();
	}

	private static String primeira(JsonNode transacao) {
		return transacao.path("originalTransactionId").asString();
	}

	/** O código daqui, que o app mandou na compra (nulo: ela foi feita fora do app). */
	private static UUID codigo(JsonNode transacao) {
		return transacao.hasNonNull("appAccountToken") ? UUID.fromString(transacao.path("appAccountToken").asString()) : null;
	}

	/** Ela conta em milésimos: 49900 são R$ 49,90. */
	private static int centavos(JsonNode preco) {
		return Math.toIntExact(Math.round(preco.asLong() / 10.0));
	}

	private static Instant quando(JsonNode onde, String campo) {
		return onde.hasNonNull(campo) ? Instant.ofEpochMilli(onde.path(campo).asLong()) : null;
	}

}
