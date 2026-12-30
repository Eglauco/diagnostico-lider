package br.com.diagnosticolider.pagamentos.lojas;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.security.KeyPair;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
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
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;
import tools.jackson.databind.JsonNode;

/** A conversa com a App Store Server API, com uma App Store que responde neste computador. */
class AppStoreTest extends ContratoDaLoja {

	/** Uma assinatura na App Store: os campos do jeito que a documentação dela descreve. */
	private static final class NaApple {

		int estado = 1;

		boolean deTeste;

		final Map<String, Object> transacao = new LinkedHashMap<>();

		final Map<String, Object> renovacao = new LinkedHashMap<>();

	}

	private static final class AppleNaRede extends LojaNaRede {

		private final KeyPair chaves = chaves("EC", 256);

		/** Pelo número da primeira transação. */
		private final Map<String, NaApple> assinaturas = new HashMap<>();

		private String ultimoAviso;

		private int perguntas;

		/** O app ainda não foi publicado: a App Store só aceita a chave no endereço de testes. */
		private boolean appNaoPublicado;

		@Override
		Resposta responder(String metodo, String caminho, String busca, String autorizacao, byte[] corpo) {
			perguntas++;
			JsonNode quem = conferir(autorizacao.substring("Bearer ".length()), chaves.getPublic());
			if (quem == null || !"appstoreconnect-v1".equals(quem.path("aud").asString()) || !PACOTE.equals(quem.path("bid").asString())
					|| !"o-emissor".equals(quem.path("iss").asString())) {
				return new Resposta(401, null);
			}
			boolean deTeste = caminho.startsWith("/testes/");
			if (appNaoPublicado && !deTeste) {
				return new Resposta(401, null);
			}
			String numero = caminho.replaceAll(".*/inApps/v1/subscriptions/", "");
			NaApple a = assinaturas.values()
				.stream()
				.filter(x -> x.deTeste == deTeste && (numero.equals(x.transacao.get("transactionId")) || numero.equals(x.transacao.get("originalTransactionId"))))
				.findFirst()
				.orElse(null);
			return a == null ? new Resposta(404, Map.of("errorCode", 4040010, "errorMessage", "Transaction id not found."))
					: new Resposta(200, Map.of("environment", deTeste ? "Sandbox" : "Production", "bundleId", PACOTE, "data",
							List.of(Map.of("subscriptionGroupIdentifier", "21000000", "lastTransactions", List.of(Map.of("originalTransactionId",
									a.transacao.get("originalTransactionId"), "status", a.estado, "signedTransactionInfo", jwt(a.transacao), "signedRenewalInfo",
									jwt(a.renovacao)))))));
		}

		private void avisar(String tipo, String detalhe, NaApple a) {
			Map<String, Object> corpo = new LinkedHashMap<>();
			corpo.put("notificationType", tipo);
			if (detalhe != null) {
				corpo.put("subtype", detalhe);
			}
			corpo.put("notificationUUID", UUID.randomUUID().toString());
			corpo.put("data", a == null ? Map.of("bundleId", PACOTE, "environment", "Sandbox")
					: Map.of("bundleId", PACOTE, "environment", "Production", "signedTransactionInfo", jwt(a.transacao), "signedRenewalInfo", jwt(a.renovacao)));
			ultimoAviso = jwt(corpo);
		}

	}

	private final AppleNaRede apple = new AppleNaRede();

	private final AppStore loja = com(LojaNaRede.pem(apple.chaves));

	private long proximo = 2_000_000_100L;

	private AppStore com(String chave) {
		return new AppStore(propriedades(chave), apple.rede(), apple.json, Clock.systemUTC());
	}

	private static LojasProperties propriedades(String chave) {
		return new LojasProperties(LojaNaRede.PACOTE, "premium_mensal", "premium_anual", LojaNaRede.CHAVE,
				new LojasProperties.Apple("o-emissor", "CHAVE12345", chave, LojaNaRede.ENDERECO + "/producao", LojaNaRede.ENDERECO + "/testes"),
				new LojasProperties.Google(null, null, null));
	}

	@Override
	protected LojaDeAplicativos loja() {
		return loja;
	}

	@Override
	protected String comprar(UUID codigo) {
		String numero = Long.toString(++proximo);
		NaApple a = new NaApple();
		Instant agora = Instant.now();
		a.transacao.putAll(Map.of("transactionId", numero, "originalTransactionId", numero, "bundleId", LojaNaRede.PACOTE, "productId", "premium_mensal",
				"purchaseDate", agora.toEpochMilli(), "originalPurchaseDate", agora.toEpochMilli(), "expiresDate", agora.plus(Duration.ofDays(30)).toEpochMilli(),
				"price", 49900, "currency", "BRL"));
		if (codigo != null) {
			a.transacao.put("appAccountToken", codigo.toString());
		}
		a.renovacao.putAll(Map.of("originalTransactionId", numero, "autoRenewProductId", "premium_mensal", "autoRenewStatus", 1, "renewalPrice", 49900));
		apple.assinaturas.put(numero, a);
		apple.avisar("SUBSCRIBED", "INITIAL_BUY", a);
		return numero;
	}

	@Override
	protected void cancelarNaLoja(String comprovante) {
		NaApple a = apple.assinaturas.get(comprovante);
		a.renovacao.put("autoRenewStatus", 0);
		apple.avisar("DID_CHANGE_RENEWAL_STATUS", "AUTO_RENEW_DISABLED", a);
	}

	@Override
	protected AvisoRecebido ultimoAviso() {
		return new AvisoRecebido(Map.of(), LojaNaRede.CHAVE, apple.json.writeValueAsBytes(Map.of("signedPayload", apple.ultimoAviso)));
	}

	/** As compras do TestFlight e as dos revisores da Apple só existem no ambiente de testes dela, e o app precisa abrir do mesmo jeito. */
	@Test
	void achaACompraFeitaNoAmbienteDeTestes() {
		String comprovante = comprar(codigo);
		apple.assinaturas.get(comprovante).deTeste = true;

		assertThat(agora(comprovante)).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
			assertThat(r.deTeste()).isTrue();
		});
	}

	/** É assim durante a primeira revisão: sem procurar no endereço de testes, a compra do revisor não abriria nada. */
	@Test
	void antesDaPrimeiraPublicacaoACompraDoRevisorAbre() {
		apple.appNaoPublicado = true;
		String comprovante = comprar(codigo);
		apple.assinaturas.get(comprovante).deTeste = true;

		assertThat(agora(comprovante).situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		// Sem achar em nenhum dos dois, a recusa continua sendo o que precisa aparecer para a equipe.
		assertThatThrownBy(() -> loja.comprovar("2000000999")).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isFalse());
	}

	@Test
	void umaCompraDeVerdadeNaoEDeTeste() {
		assertThat(agora(comprar(codigo)).deTeste()).isFalse();
	}

	/** A renovação ganha outro número, e a assinatura continua a mesma. */
	@Test
	void aRenovacaoEUmaCobrancaNovaDaMesmaAssinatura() {
		String comprovante = comprar(codigo);
		NaApple a = apple.assinaturas.get(comprovante);
		Instant fim = Instant.now().plus(Duration.ofDays(60));
		a.transacao.put("transactionId", "2000000999");
		a.transacao.put("expiresDate", fim.toEpochMilli());

		Retrato r = loja.consultar(new Referencias(codigo, null, comprovante, null)).orElseThrow();

		assertThat(r.assinatura()).isEqualTo(comprovante);
		assertThat(r.valeAte()).isCloseTo(fim, org.assertj.core.api.Assertions.within(Duration.ofSeconds(1)));
		assertThat(r.cobrancas()).singleElement().extracting(CobrancaNoProvedor::referencia).isEqualTo("2000000999");
		assertThat(loja.comprovar("2000000999").orElseThrow().de().assinatura()).isEqualTo(comprovante);
	}

	@Test
	void enquantoAAppleTentaCobrarFicaEmAtraso() {
		String comprovante = comprar(codigo);
		for (int tentando : new int[] { 3, 4 }) {
			apple.assinaturas.get(comprovante).estado = tentando;
			assertThat(agora(comprovante).situacao()).isEqualTo(Retrato.Situacao.ATRASADA);
		}
	}

	@Test
	void aQueAcabouNaoRenova() {
		String comprovante = comprar(codigo);
		apple.assinaturas.get(comprovante).estado = 2;

		assertThat(agora(comprovante)).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.ENCERRADA);
			assertThat(r.renova()).isFalse();
		});
	}

	/** Quem devolve é a Apple, a pedido da pessoa: aqui só se vê que o dinheiro voltou. */
	@Test
	void oDinheiroQueAAppleDevolveuApareceNaCobranca() {
		String comprovante = comprar(codigo);
		NaApple a = apple.assinaturas.get(comprovante);
		a.estado = 5;
		a.transacao.put("revocationDate", Instant.now().toEpochMilli());

		assertThat(agora(comprovante).cobrancas()).singleElement().satisfies(c -> {
			assertThat(c.situacao()).isEqualTo(CobrancaNoProvedor.Situacao.DEVOLVIDA);
			assertThat(c.devolvidaEm()).isNotNull();
		});
	}

	@Test
	void umaCompraDeOutroProdutoNaoVale() {
		String comprovante = comprar(codigo);
		apple.assinaturas.get(comprovante).transacao.put("productId", "outra_coisa");

		assertThat(loja.comprovar(comprovante)).isEmpty();
	}

	/** O botão de teste do App Store Connect manda um aviso que não fala de nenhuma compra. */
	@Test
	void oAvisoDeTesteNaoFalaDeNenhuma() throws AvisoRecusado {
		apple.avisar("TEST", null, null);

		AvisoLido lido = loja.ler(ultimoAviso());

		assertThat(lido.tipo()).isEqualTo("TEST");
		assertThat(lido.de()).isNull();
	}

	@Test
	void umaChaveErradaNaoEOMesmoQueUmaCompraQueNaoExiste() {
		String comprovante = comprar(codigo);
		AppStore outra = com(LojaNaRede.pem(LojaNaRede.chaves("EC", 256)));

		assertThatThrownBy(() -> outra.comprovar(comprovante)).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isFalse());
		assertThatThrownBy(() -> com("isto não é uma chave")).isInstanceOf(IllegalStateException.class);
	}

	@Test
	void foraDoArValeTentarDeNovo() {
		String comprovante = comprar(codigo);
		apple.aProxima = new LojaNaRede.Resposta(500, null);

		assertThatThrownBy(() -> loja.comprovar(comprovante)).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isTrue());

		apple.foraDoAr = true;
		assertThatThrownBy(() -> loja.comprovar(comprovante)).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isTrue());
	}

	@Test
	void umComprovanteQueNaoENumeroNemChegaNaApple() {
		assertThat(loja.comprovar("2000/../x")).isEmpty();
		assertThat(apple.perguntas).isZero();
	}

}
