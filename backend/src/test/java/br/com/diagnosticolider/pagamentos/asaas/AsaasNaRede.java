package br.com.diagnosticolider.pagamentos.asaas;

import java.math.BigDecimal;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.regex.Pattern;

import org.springframework.http.HttpHeaders;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.NaRede;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import tools.jackson.databind.JsonNode;

/**
 * Um Asaas que responde neste computador, com as regras do ambiente de testes de verdade, medidas em 28/12/2026: a assinatura que já nasce com a
 * cobrança de hoje, a página dessa cobrança, a do mês que vem, que nasce de madrugada, os e-mails que ele não aceita, o endereço de volta que
 * precisa ser do site da conta. O relógio é daqui: o teste faz o tempo passar.
 */
public class AsaasNaRede extends NaRede {

	static final String CHAVE = "$aact_hmlg_umaChaveDeTestes";

	static final String ENDERECO = "https://asaas.exemplo.test/v3";

	private static final String PAGINA = "https://asaas.exemplo.test/i/";

	/** A cobrança nasce tantos dias antes de vencer. */
	private static final int NASCE_ANTES = 40;

	private static final Set<String> PAGAS = Set.of("CONFIRMED", "RECEIVED");

	private static final Set<String> EM_ABERTO = Set.of("PENDING", "OVERDUE");

	private static final Pattern EMAIL = Pattern.compile("[A-Za-z0-9_+-]+(\\.[A-Za-z0-9_+-]+)*@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+");

	/** Ele também recusa uma senha com cinco algarismos em ordem. */
	private static final Pattern FACIL_DEMAIS = Pattern.compile("(.)\\1{4}|01234|12345|23456|34567|45678|56789|98765|87654|76543|65432|54321|43210");

	/** O relógio dos dois lados. */
	public static final class Relogio extends Clock {

		private Instant agora;

		Relogio(Instant agora) {
			this.agora = agora;
		}

		@Override
		public ZoneId getZone() {
			return Datas.FUSO;
		}

		@Override
		public Clock withZone(ZoneId fuso) {
			return this;
		}

		@Override
		public Instant instant() {
			return agora;
		}

		public LocalDate hoje() {
			return agora.atZone(Datas.FUSO).toLocalDate();
		}

	}

	public final Relogio relogio;

	final Map<String, Map<String, Object>> clientes = new LinkedHashMap<>();

	final Map<String, Map<String, Object>> assinaturas = new LinkedHashMap<>();

	final Map<String, Map<String, Object>> cobrancas = new LinkedHashMap<>();

	final Map<String, Map<String, Object>> webhooks = new LinkedHashMap<>();

	/** O cartão guardado em cada assinatura. */
	private final Map<String, String> cartoes = new HashMap<>();

	/** Os cartões que o banco recusa, pelo final. */
	public final Set<String> recusados = new HashSet<>();

	/** O que chegou: "POST /subscriptions". */
	final List<String> pedidos = new ArrayList<>();

	/** O corpo do último pedido que tinha um. */
	JsonNode ultimoCorpo;

	/** O site cadastrado na conta: só para ele a página do pagamento leva a pessoa de volta. */
	String site = "https://app.exemplo.test/";

	/** O que acontece bem na hora em que alguém manda apagar uma cobrança. */
	Runnable antesDeApagar = () -> {
	};

	/** Quantas vezes ele ainda responde que não há cobrança nenhuma. */
	int cobrancasDemoram;

	/** O cartão novo paga só a cobrança da página, e a assinatura continua com o de antes. O de verdade não diz qual das duas coisas faz. */
	boolean ficaComOPrimeiroCartao;

	/** O pagamento acabou de passar, e ele ainda não deixa devolver. */
	boolean cedoParaDevolver;

	/** Este pedido ("POST /subscriptions") não chega. */
	String cai;

	/** Quantos desses pedidos ainda chegam antes de ele cair. */
	int passam;

	private final List<byte[]> avisos = new ArrayList<>();

	private int numero;

	public AsaasNaRede(Instant agora) {
		this.relogio = new Relogio(agora);
	}

	/** O provedor de verdade, falando com este. */
	public ProvedorDePagamentos provedor() {
		var propriedades = new AsaasProperties(CHAVE, ENDERECO);
		return new Asaas(propriedades, new ApiDoAsaas(propriedades, rede(), json), "contato@exemplo.test", json, relogio);
	}

	// ------------------------------------------------------------------ o que a pessoa e o tempo fazem

	/** A pessoa digita o cartão na página de uma cobrança. Ele fica guardado para as próximas, até para a que já nasceu. */
	public void pagarNaPagina(String endereco, String cartao) {
		Map<String, Object> c = naPagina(endereco);
		if (recusados.contains(cartao)) {
			throw new IllegalStateException("O banco recusou o cartão.");
		}
		String assinatura = (String) c.get("subscription");
		if (!ficaComOPrimeiroCartao || !cartoes.containsKey(assinatura)) {
			mudarOCartao(assinatura, cartao);
		}
		c.put("creditCard", guardado(cartao));
		confirmar(c);
	}

	private Map<String, Object> naPagina(String endereco) {
		Map<String, Object> c = cobrancas.values().stream().filter(x -> endereco.equals(x.get("invoiceUrl"))).findFirst().orElseThrow();
		if (!emAberto(c)) {
			throw new IllegalStateException("Fatura cancelada, ou já paga.");
		}
		return c;
	}

	/** A pessoa digita o cartão, e ele segura o pagamento para conferir. Devolve o código da cobrança. */
	public String pagarEAnalisar(String endereco, String cartao) {
		Map<String, Object> c = naPagina(endereco);
		c.put("creditCard", guardado(cartao));
		c.put("status", "AWAITING_RISK_ANALYSIS");
		avisar("PAYMENT_AWAITING_RISK_ANALYSIS", "payment", c);
		return (String) c.get("id");
	}

	/** Aprovado, vale como qualquer pagamento: o cartão fica guardado para as próximas. */
	public void aprovarNaAnalise(String cobranca) {
		Map<String, Object> c = cobrancas.get(cobranca);
		mudarOCartao((String) c.get("subscription"), (String) ((Map<?, ?>) c.get("creditCard")).get("creditCardNumber"));
		avisar("PAYMENT_APPROVED_BY_RISK_ANALYSIS", "payment", c);
		confirmar(c);
	}

	/** Recusado. A documentação dele não diz como a cobrança fica: ou volta a esperar um cartão, ou o que saiu é devolvido. */
	public void recusarNaAnalise(String cobranca, boolean devolve) {
		Map<String, Object> c = cobrancas.get(cobranca);
		if (devolve) {
			estornar(c, new BigDecimal(c.get("value").toString()));
		}
		else {
			c.put("status", "PENDING");
			c.remove("creditCard");
		}
		avisar("PAYMENT_REPROVED_BY_RISK_ANALYSIS", "payment", c);
	}

	/** A pessoa contesta no banco dela, e a empresa tem até este dia para responder no painel dele. */
	void contestar(String cobranca, String ate) {
		Map<String, Object> c = cobrancas.get(cobranca);
		c.put("status", "CHARGEBACK_REQUESTED");
		c.put("chargeback", Map.of("status", "REQUESTED", "disputeStartDate", relogio.hoje().toString(), "deadlineToSendDisputeDocuments", ate));
		avisar("PAYMENT_CHARGEBACK_REQUESTED", "payment", c);
	}

	/** A empresa respondeu: o banco decide, e o prazo continua escrito lá. */
	void responderAContestacao(String cobranca) {
		Map<String, Object> c = cobrancas.get(cobranca);
		c.put("status", "CHARGEBACK_DISPUTE");
		c.put("chargeback", Map.of("status", "IN_DISPUTE", "disputeStatus", "REQUESTED", "deadlineToSendDisputeDocuments",
				((Map<?, ?>) c.get("chargeback")).get("deadlineToSendDisputeDocuments")));
		avisar("PAYMENT_CHARGEBACK_DISPUTE", "payment", c);
	}

	/** O da assinatura e o das cobranças dela que ainda não foram pagas. */
	void mudarOCartao(String assinatura, String cartao) {
		cartoes.put(assinatura, cartao);
		assinaturas.get(assinatura).put("creditCard", guardado(cartao));
		cobrancas.values().stream().filter(c -> assinatura.equals(c.get("subscription")) && emAberto(c)).forEach(this::comCartao);
	}

	/** O tempo passa até este dia, às 12h: as cobranças nascem, e os cartões são cobrados. */
	public void passarAte(LocalDate dia) {
		while (relogio.hoje().isBefore(dia)) {
			relogio.agora = relogio.hoje().plusDays(1).atTime(LocalTime.NOON).atZone(Datas.FUSO).toInstant();
			virarODia();
		}
	}

	public void passar(Duration quanto) {
		relogio.agora = relogio.agora.plus(quanto);
	}

	/** A equipe devolve no painel dele. */
	void devolver(String cobranca, String centavos) {
		estornar(cobrancas.get(cobranca), new BigDecimal(centavos));
	}

	/** O vencimento de cada cobrança paga, na ordem: a prova de que ninguém paga o mesmo mês duas vezes. */
	public List<LocalDate> diasPagos() {
		return pagas("dueDate");
	}

	/** O dia em que o dinheiro saiu de cada uma. */
	public List<LocalDate> pagouEm() {
		return pagas("confirmedDate");
	}

	private List<LocalDate> pagas(String dia) {
		return cobrancas.values().stream().filter(c -> PAGAS.contains(c.get("status"))).map(c -> LocalDate.parse((String) c.get(dia))).sorted().toList();
	}

	/** As assinaturas que ainda cobram. */
	public List<String> cobrando() {
		return assinaturas.values().stream().filter(AsaasNaRede::ativa).map(a -> (String) a.get("id")).toList();
	}

	AvisoRecebido ultimoAviso() {
		return assinado(avisos.getLast());
	}

	static AvisoRecebido assinado(byte[] corpo) {
		return new AvisoRecebido(Map.of("asaas-access-token", new AsaasProperties(CHAVE, null).senhaDosAvisos(), "user-agent", "Java/17"), null, corpo);
	}

	private void virarODia() {
		LocalDate hoje = relogio.hoje();
		for (Map<String, Object> a : assinaturas.values()) {
			LocalDate proxima = LocalDate.parse((String) a.get("nextDueDate"));
			for (; ativa(a) && !proxima.isAfter(hoje.plusDays(NASCE_ANTES)); proxima = depois(a, proxima)) {
				nascer(a, proxima);
			}
			a.put("nextDueDate", proxima.toString());
		}
		for (Map<String, Object> c : List.copyOf(cobrancas.values())) {
			LocalDate vence = LocalDate.parse((String) c.get("dueDate"));
			if (!emAberto(c) || vence.isAfter(hoje)) {
				continue;
			}
			String cartao = cartoes.get(c.get("subscription"));
			// O cartão recusado é tentado de novo no dia seguinte. Depois, só na página da cobrança.
			if (cartao != null && !recusados.contains(cartao) && !hoje.isAfter(vence.plusDays(1))) {
				comCartao(c);
				confirmar(c);
			}
			else if (hoje.isAfter(vence) && "PENDING".equals(c.get("status"))) {
				c.put("status", "OVERDUE");
				avisar("PAYMENT_OVERDUE", "payment", c);
			}
		}
	}

	/** O mesmo dia do mês da primeira cobrança dela, ou o último do mês. */
	private LocalDate depois(Map<String, Object> a, LocalDate de) {
		if ("YEARLY".equals(a.get("cycle"))) {
			return de.plusYears(1);
		}
		LocalDate outro = de.plusMonths(1);
		return outro.withDayOfMonth(Math.min((int) a.get("diaDoMes"), outro.lengthOfMonth()));
	}

	private void nascer(Map<String, Object> a, LocalDate vence) {
		String id = "pay_" + proximo();
		Map<String, Object> c = new LinkedHashMap<>();
		c.put("object", "payment");
		c.put("id", id);
		c.put("dateCreated", relogio.hoje().toString());
		c.put("customer", a.get("customer"));
		c.put("subscription", a.get("id"));
		c.put("value", a.get("value"));
		c.put("description", a.get("description"));
		c.put("billingType", "CREDIT_CARD");
		c.put("status", "PENDING");
		c.put("dueDate", vence.toString());
		c.put("originalDueDate", vence.toString());
		c.put("invoiceUrl", PAGINA + id.substring(4));
		c.put("externalReference", a.get("externalReference"));
		c.put("callback", a.get("callback"));
		c.put("deleted", false);
		comCartao(c);
		cobrancas.put(id, c);
	}

	private void comCartao(Map<String, Object> c) {
		String cartao = cartoes.get(c.get("subscription"));
		if (cartao != null) {
			c.put("creditCard", guardado(cartao));
		}
	}

	private static Map<String, Object> guardado(String cartao) {
		return Map.of("creditCardNumber", cartao, "creditCardBrand", cartao.startsWith("4") ? "VISA" : "MASTERCARD", "creditCardToken", "tok_" + cartao);
	}

	private void confirmar(Map<String, Object> c) {
		c.put("status", "CONFIRMED");
		c.put("confirmedDate", relogio.hoje().toString());
		c.put("clientPaymentDate", relogio.hoje().toString());
		c.put("transactionReceiptUrl", "https://asaas.exemplo.test/comprovantes/" + c.get("id"));
		avisar("PAYMENT_CONFIRMED", "payment", c);
	}

	private void estornar(Map<String, Object> c, BigDecimal quanto) {
		List<Object> voltas = new ArrayList<>(c.get("refunds") == null ? List.of() : (List<?>) c.get("refunds"));
		voltas.add(Map.of("dateCreated", DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").format(relogio.agora.atZone(Datas.FUSO)), "status", "DONE", "value", quanto));
		c.put("refunds", voltas);
		BigDecimal total = voltas.stream().map(v -> new BigDecimal(((Map<?, ?>) v).get("value").toString())).reduce(BigDecimal.ZERO, BigDecimal::add);
		boolean inteira = total.compareTo(new BigDecimal(c.get("value").toString())) >= 0;
		c.put("status", inteira ? "REFUNDED" : c.get("status"));
		avisar(inteira ? "PAYMENT_REFUNDED" : "PAYMENT_PARTIALLY_REFUNDED", "payment", c);
	}

	/** Só chegam os avisos que pedimos. */
	private void avisar(String evento, String sobre, Map<String, Object> o) {
		if (Asaas.AVISOS.contains(evento)) {
			avisos.add(json.writeValueAsBytes(Map.of("id", "evt_" + proximo(), "event", evento, "dateCreated", "2027-01-01 10:00:00", sobre, o)));
		}
	}

	private static boolean apagado(Map<String, Object> o) {
		return Boolean.TRUE.equals(o.get("deleted"));
	}

	private static boolean ativa(Map<String, Object> a) {
		return "ACTIVE".equals(a.get("status")) && !apagado(a);
	}

	private static boolean emAberto(Map<String, Object> c) {
		return EM_ABERTO.contains(c.get("status")) && !apagado(c);
	}

	private String proximo() {
		return "%012d".formatted(++numero);
	}

	// ------------------------------------------------------------------ o que ele responde

	@Override
	protected Resposta responder(Pedido p) {
		if (!CHAVE.equals(p.cabecalhos().getFirst("access_token"))) {
			return erro(401, "A chave de API fornecida é inválida");
		}
		if (p.cabecalhos().getFirst(HttpHeaders.USER_AGENT) == null) {
			return erro(400, "O header User-Agent é obrigatório.");
		}
		String onde = p.caminho().replaceFirst("^/v3", "");
		pedidos.add(p.metodo() + " " + onde);
		if ((p.metodo() + " " + onde).equals(cai) && passam-- <= 0) {
			return new Resposta(503, null);
		}
		JsonNode corpo = p.corpo().length == 0 ? json.createObjectNode() : json.readTree(p.corpo());
		ultimoCorpo = p.corpo().length == 0 ? ultimoCorpo : corpo;
		String[] partes = onde.substring(1).split("/");
		String id = partes.length > 1 ? partes[1] : null;
		String acao = partes.length > 2 ? partes[2] : "";
		return switch (p.metodo() + " " + partes[0]) {
			case "GET customers" -> id == null ? lista(clientes, busca(p)) : um(clientes.get(id));
			case "POST customers" -> cadastrar(corpo);
			case "PUT customers" -> mudarCadastro(clientes.get(id), corpo);
			case "DELETE customers" -> apagarCadastro(clientes.get(id));
			case "GET subscriptions" -> id == null ? lista(assinaturas, busca(p)) : um(assinaturas.get(id));
			case "POST subscriptions" -> assinar(corpo);
			case "PUT subscriptions" -> "creditCard".equals(acao) ? trocarCartao(assinaturas.get(id), corpo) : mudarAssinatura(assinaturas.get(id), corpo);
			case "DELETE subscriptions" -> apagarAssinatura(assinaturas.get(id));
			case "GET payments" -> id == null ? listaDeCobrancas(busca(p)) : um(cobrancas.get(id));
			case "PUT payments" -> mudarCobranca(cobrancas.get(id), corpo);
			case "DELETE payments" -> apagarCobranca(cobrancas.get(id));
			case "POST payments" -> "refund".equals(acao) ? devolver(cobrancas.get(id), corpo) : new Resposta(404, null);
			case "GET webhooks" -> lista(webhooks, Map.of());
			case "POST webhooks" -> guardarWebhook(corpo);
			case "PUT webhooks" -> trocar(webhooks.get(id), corpo);
			default -> new Resposta(404, null);
		};
	}

	private static Resposta erro(int estado, String porque) {
		return new Resposta(estado, Map.of("errors", List.of(Map.of("code", "invalid_action", "description", porque))));
	}

	/** O apagado ainda aparece para quem pergunta pelo código dele. */
	private static Resposta um(Map<String, Object> o) {
		return o == null ? new Resposta(404, null) : new Resposta(200, o);
	}

	private static Map<String, String> busca(Pedido p) {
		Map<String, String> filtros = new HashMap<>();
		for (String par : Objects.requireNonNullElse(p.busca(), "").split("&")) {
			if (par.contains("=")) {
				filtros.put(par.substring(0, par.indexOf('=')), URLDecoder.decode(par.substring(par.indexOf('=') + 1), StandardCharsets.UTF_8));
			}
		}
		return filtros;
	}

	private Resposta listaDeCobrancas(Map<String, String> filtros) {
		return cobrancasDemoram-- > 0 ? lista(Map.of(), filtros) : lista(cobrancas, filtros);
	}

	/** Sem pedir, os apagados não vêm. */
	private static Resposta lista(Map<String, Map<String, Object>> tudo, Map<String, String> filtros) {
		Predicate<Map<String, Object>> serve = o -> filtros.containsKey("includeDeleted") || !apagado(o);
		for (String campo : List.of("externalReference", "subscription", "customer")) {
			serve = filtros.containsKey(campo) ? serve.and(o -> filtros.get(campo).equals(o.get(campo))) : serve;
		}
		List<Map<String, Object>> achados = tudo.values().stream().filter(serve).toList().reversed();
		int de = Integer.parseInt(filtros.getOrDefault("offset", "0"));
		int quantos = Integer.parseInt(filtros.getOrDefault("limit", "10"));
		return new Resposta(200, Map.of("object", "list", "hasMore", achados.size() > de + quantos, "totalCount", achados.size(), "limit", quantos, "offset", de, "data",
				achados.stream().skip(de).limit(quantos).toList()));
	}

	private Resposta cadastrar(JsonNode corpo) {
		if (corpo.path("name").asString("").isBlank()) {
			return erro(400, "O campo name deve ser informado.");
		}
		if (corpo.has("email") && !EMAIL.matcher(corpo.path("email").asString()).matches()) {
			return erro(400, "O email informado é inválido.");
		}
		Map<String, Object> c = new LinkedHashMap<>();
		c.put("object", "customer");
		c.put("id", "cus_" + proximo());
		c.put("notificationDisabled", false);
		c.put("deleted", false);
		clientes.put((String) c.get("id"), c);
		return trocar(c, corpo);
	}

	/** O apagado responde que sim enquanto nenhum dado muda, e continua apagado. */
	private Resposta mudarCadastro(Map<String, Object> c, JsonNode corpo) {
		if (c != null && apagado(c)) {
			boolean igual = corpo.path("name").asString().equals(c.get("name")) && corpo.path("email").asString().equals(c.get("email"));
			return igual ? um(c) : erro(400, "O cliente [" + c.get("id") + "] não pode ser atualizado: Cliente excluído.");
		}
		if (corpo.has("email") && !EMAIL.matcher(corpo.path("email").asString()).matches()) {
			return erro(400, "O email informado é inválido.");
		}
		return trocar(c, corpo);
	}

	/** Leva junto o que a pessoa tinha em aberto. */
	private Resposta apagarCadastro(Map<String, Object> c) {
		if (c == null) {
			return new Resposta(404, null);
		}
		c.put("deleted", true);
		assinaturas.values().stream().filter(a -> c.get("id").equals(a.get("customer"))).toList().forEach(this::apagarAssinatura);
		return new Resposta(200, Map.of("deleted", true, "id", c.get("id")));
	}

	private Resposta assinar(JsonNode corpo) {
		Map<String, Object> cliente = clientes.get(corpo.path("customer").asString(""));
		if (cliente == null || apagado(cliente)) {
			return erro(400, "Não é possível criar uma cobrança para um cliente removido.");
		}
		LocalDate vence = LocalDate.parse(corpo.path("nextDueDate").asString());
		if (vence.isBefore(relogio.hoje())) {
			return erro(400, "A data de vencimento não pode ser inferior à data de hoje.");
		}
		if (corpo.path("description").asString("").length() > 500 || corpo.path("value").asDecimal().signum() <= 0) {
			return erro(400, "A assinatura é inválida.");
		}
		if (!daParaVoltar(corpo)) {
			return semVolta();
		}
		Map<String, Object> a = new LinkedHashMap<>();
		a.put("object", "subscription");
		a.put("id", "sub_" + proximo());
		a.put("dateCreated", relogio.hoje().toString());
		a.put("status", "ACTIVE");
		a.put("deleted", false);
		trocar(a, corpo);
		a.put("diaDoMes", vence.getDayOfMonth());
		assinaturas.put((String) a.get("id"), a);
		nascer(a, vence);
		a.put("nextDueDate", depois(a, vence).toString());
		return new Resposta(200, a);
	}

	private boolean daParaVoltar(JsonNode corpo) {
		return !corpo.has("callback") || corpo.path("callback").path("successUrl").asString("").startsWith(site);
	}

	private static Resposta semVolta() {
		return erro(400, "O campo successUrl deve ser do domínio cadastrado em Minha conta, Informações.");
	}

	private Resposta mudarAssinatura(Map<String, Object> a, JsonNode corpo) {
		if (a == null || apagado(a)) {
			return new Resposta(404, null);
		}
		LocalDate proxima = corpo.has("nextDueDate") ? LocalDate.parse(corpo.path("nextDueDate").asString()) : null;
		boolean volta = !ativa(a) && "ACTIVE".equals(corpo.path("status").asString(""));
		if (volta && proxima != null && !proxima.isAfter(relogio.hoje())) {
			return erro(400, "Para reativar a assinatura, é necessário que a data do próximo vencimento seja maior que hoje.");
		}
		if (proxima != null && proxima.isBefore(relogio.hoje())) {
			return erro(400, "A data de vencimento não pode ser inferior à data de hoje.");
		}
		if (proxima != null) {
			a.put("nextDueDate", proxima.toString());
			a.put("diaDoMes", proxima.getDayOfMonth());
		}
		a.put("status", corpo.path("status").asString((String) a.get("status")));
		if (volta && proxima != null && !proxima.isAfter(relogio.hoje().plusDays(1))) {
			// A de amanhã não espera a madrugada: nasce na hora, já com o cartão guardado.
			nascer(a, proxima);
			a.put("nextDueDate", depois(a, proxima).toString());
		}
		avisar("INACTIVE".equals(a.get("status")) ? "SUBSCRIPTION_INACTIVATED" : "SUBSCRIPTION_UPDATED", "subscription", a);
		return new Resposta(200, a);
	}

	/** Pelo código de um cartão que a pessoa já usou. Não cobra nada. */
	private Resposta trocarCartao(Map<String, Object> a, JsonNode corpo) {
		if (a == null || apagado(a)) {
			return new Resposta(404, null);
		}
		String codigo = corpo.path("creditCardToken").asString("");
		if (cobrancas.values().stream().noneMatch(c -> c.get("creditCard") instanceof Map<?, ?> m && codigo.equals(m.get("creditCardToken")))) {
			return erro(400, "CreditCardToken " + codigo + " não encontrado.");
		}
		mudarOCartao((String) a.get("id"), codigo.replaceFirst("^tok_", ""));
		return new Resposta(200, a);
	}

	private Resposta apagarAssinatura(Map<String, Object> a) {
		if (a == null) {
			return new Resposta(404, null);
		}
		a.put("deleted", true);
		a.put("status", "INACTIVE");
		cobrancas.values().stream().filter(c -> a.get("id").equals(c.get("subscription")) && emAberto(c)).forEach(c -> c.put("deleted", true));
		avisar("SUBSCRIPTION_DELETED", "subscription", a);
		return new Resposta(200, Map.of("deleted", true, "id", a.get("id")));
	}

	private Resposta mudarCobranca(Map<String, Object> c, JsonNode corpo) {
		if (c == null) {
			return new Resposta(404, null);
		}
		if (!daParaVoltar(corpo)) {
			return semVolta();
		}
		if (!emAberto(c)) {
			return erro(400, "Só é possível alterar cobranças pendentes ou vencidas.");
		}
		return trocar(c, corpo);
	}

	private Resposta apagarCobranca(Map<String, Object> c) {
		antesDeApagar.run();
		antesDeApagar = () -> {
		};
		if (c == null) {
			return new Resposta(404, null);
		}
		if (!emAberto(c) && !apagado(c)) {
			return erro(400, "Só é possível remover cobranças pendentes ou vencidas.");
		}
		c.put("deleted", true);
		avisar("PAYMENT_DELETED", "payment", c);
		return new Resposta(200, Map.of("deleted", true, "id", c.get("id")));
	}

	private Resposta devolver(Map<String, Object> c, JsonNode corpo) {
		if (c == null) {
			return new Resposta(404, null);
		}
		if (cedoParaDevolver) {
			return erro(400, "Não é possível solicitar estorno para essa cobrança no momento. Tente novamente em alguns instantes.");
		}
		if (!PAGAS.contains(c.get("status"))) {
			return erro(400, "É possível estornar somente cobranças confirmadas ou recebidas.");
		}
		estornar(c, corpo.has("value") ? corpo.path("value").asDecimal() : new BigDecimal(c.get("value").toString()));
		return new Resposta(200, c);
	}

	private Resposta guardarWebhook(JsonNode corpo) {
		if (FACIL_DEMAIS.matcher(corpo.path("authToken").asString("")).find()) {
			return erro(400, "O token de autenticação não pode ter mais de quatro caracteres iguais ou em ordem.");
		}
		String id = UUID.randomUUID().toString();
		Map<String, Object> w = new LinkedHashMap<>();
		w.put("id", id);
		webhooks.put(id, w);
		return trocar(w, corpo);
	}

	private Resposta trocar(Map<String, Object> o, JsonNode corpo) {
		if (o == null) {
			return new Resposta(404, null);
		}
		corpo.propertyStream().forEach(campo -> o.put(campo.getKey(), json.convertValue(campo.getValue(), Object.class)));
		return new Resposta(200, o);
	}

}
