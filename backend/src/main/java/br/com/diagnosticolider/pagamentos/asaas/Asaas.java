package br.com.diagnosticolider.pagamentos.asaas;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpMethod;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.pagamentos.AvisoLido;
import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import br.com.diagnosticolider.pagamentos.Checkout;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.PedidoDeAssinatura;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * O Asaas. A assinatura nasce lá quando a pessoa vai pagar, já com a primeira cobrança. Ela paga essa cobrança numa página dele (a fatura), com o
 * cartão e o CPF, e daí em diante ele cobra sozinho, sempre no mesmo dia do mês.
 * <p>
 * O que ele tem de próprio:
 * <ul>
 * <li>a assinatura existe antes de alguém pagar. Quem não paga não deve nada e não deixa nada lá: ao cancelar, o cadastro da pessoa sai junto;</li>
 * <li>de um pagamento, ele só conta o dia, nunca a hora;</li>
 * <li>a cobrança do mês que vem nasce uns 40 dias antes, em aberto. Ninguém a deve ainda: ela só entra no retrato se passar do dia;</li>
 * <li>o cartão se troca na página de uma cobrança em aberto: a que não passou ou, para quem está em dia, a próxima, que é paga na hora. As
 * seguintes vão para o cartão novo;</li>
 * <li>cancelar é deixar a assinatura inativa e apagar a cobrança que já tinha nascido: assim, ainda dá para voltar atrás.</li>
 * </ul>
 */
class Asaas implements ProvedorDePagamentos {

	static final String CODIGO = "asaas";

	private static final Logger log = LoggerFactory.getLogger(Asaas.class);

	private static final String NOME = "Asaas";

	private static final String CABECALHO = "asaas-access-token";

	/** Os avisos que pedimos. A assinatura que nasceu não é notícia: quem a cria somos nós. */
	static final List<String> AVISOS = List.of("PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_UPDATED", "PAYMENT_DELETED",
			"PAYMENT_RESTORED", "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED", "PAYMENT_AWAITING_RISK_ANALYSIS", "PAYMENT_APPROVED_BY_RISK_ANALYSIS",
			"PAYMENT_REPROVED_BY_RISK_ANALYSIS", "PAYMENT_REFUNDED", "PAYMENT_PARTIALLY_REFUNDED", "PAYMENT_REFUND_IN_PROGRESS", "PAYMENT_REFUND_DENIED",
			"PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_CHARGEBACK_DISPUTE", "PAYMENT_AWAITING_CHARGEBACK_REVERSAL", "SUBSCRIPTION_UPDATED",
			"SUBSCRIPTION_INACTIVATED", "SUBSCRIPTION_DELETED");

	private static final Map<String, String> BANDEIRAS = Map.ofEntries(Map.entry("VISA", "Visa"), Map.entry("MASTERCARD", "Mastercard"), Map.entry("ELO", "Elo"),
			Map.entry("DINERS", "Diners"), Map.entry("DISCOVER", "Discover"), Map.entry("AMEX", "Amex"), Map.entry("CABAL", "Cabal"),
			Map.entry("BANESCARD", "Banescard"), Map.entry("CREDZ", "Credz"), Map.entry("SOROCRED", "Sorocred"), Map.entry("CREDSYSTEM", "Credsystem"),
			Map.entry("JCB", "JCB"));

	/** Ele vira as cobranças de madrugada. A notícia de que uma não passou espera esta hora: ninguém recebe um e-mail desses às 3h. */
	private static final int HORA_DA_NOTICIA = 8;

	/** Ele recebe a resposta a uma contestação até esta hora do último dia. */
	private static final int FIM_DA_RESPOSTA = 17;

	/** A primeira cobrança nasce com a assinatura. Se ela não vier na primeira pergunta: quantas fazer, e de quanto em quanto tempo (ms). */
	private static final int PERGUNTAS = 4;

	private static final int ENTRE_PERGUNTAS = 500;

	/** Quantos dias antes do vencimento ele cria a cobrança, de madrugada. */
	private static final int NASCE_ANTES = 40;

	private static final DateTimeFormatter DIA_E_HORA = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

	private final AsaasProperties propriedades;

	private final ApiDoAsaas api;

	/** Para onde ele escreve se os avisos pararem de chegar. */
	private final String contato;

	private final JsonMapper json;

	private final Clock clock;

	Asaas(AsaasProperties propriedades, ApiDoAsaas api, String contato, JsonMapper json, Clock clock) {
		this.propriedades = propriedades;
		this.api = api;
		this.contato = contato;
		this.json = json;
		this.clock = clock;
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
		return Set.of(Recurso.CANCELAR, Recurso.DESFAZER_CANCELAMENTO, Recurso.PAGINA_DA_ASSINATURA, Recurso.DEVOLVER);
	}

	@Override
	public OptionalInt trocaPagandoAProxima() {
		return OptionalInt.of(NASCE_ANTES);
	}

	/** Com a chave do ambiente de testes, qualquer um "paga" com um cartão inventado. */
	@Override
	public boolean deMentira() {
		return propriedades.deTeste();
	}

	// ------------------------------------------------------------------ assinar

	@Override
	public Checkout iniciar(PedidoDeAssinatura p) {
		String cliente = cadastrar(p);
		String assinatura = assinar(p, cliente);
		return new Checkout(primeiraPagina(assinatura), assinatura, cliente);
	}

	/** O cadastro da pessoa lá: só o nome e o e-mail. O CPF e o cartão, ela digita na página dele. */
	private String cadastrar(PedidoDeAssinatura p) {
		Map<String, Object> dados = new LinkedHashMap<>();
		dados.put("name", p.nome());
		dados.put("email", p.email());
		// Quem escreve para a pessoa somos nós. Sem isto, ele manda os próprios e-mails e SMS a cada cobrança, com outro nome e outros links.
		dados.put("notificationDisabled", true);
		// Quem abriu a página e não pagou já saiu de lá. Quando nenhum dado muda, ele responde que sim até para um cadastro apagado.
		if (p.cliente() != null && seAceitar("O cadastro que esta pessoa tinha não serve mais, e nasce outro.",
				() -> api.mandar(HttpMethod.PUT, "/customers/" + ApiDoAsaas.no(p.cliente()), dados)).filter(c -> !apagado(c)).isPresent()) {
			return p.cliente();
		}
		dados.put("externalReference", p.codigo().toString());
		Supplier<JsonNode> novo = () -> api.mandar(HttpMethod.POST, "/customers", dados);
		return id(seAceitar("O cadastro segue sem o e-mail: há endereços que existem e que ele não aceita.", novo).orElseGet(() -> {
			dados.remove("email");
			return novo.get();
		}));
	}

	/** A primeira cobrança é a de hoje. Paga, ela guarda o cartão, e as seguintes saem sozinhas. */
	private String assinar(PedidoDeAssinatura p, String cliente) {
		boolean anual = p.periodo() == Periodo.ANUAL;
		Map<String, Object> corpo = new LinkedHashMap<>();
		corpo.put("customer", cliente);
		corpo.put("billingType", "CREDIT_CARD");
		corpo.put("cycle", anual ? "YEARLY" : "MONTHLY");
		corpo.put("value", BigDecimal.valueOf(p.centavos(), 2));
		corpo.put("nextDueDate", hoje().toString());
		// A página do pagamento não diz sozinha que a cobrança se repete: a pessoa lê isto nela.
		corpo.put("description", p.plano() + ". Assinatura " + (anual ? "anual: renova todo ano" : "mensal: renova todo mês") + " neste cartão, até você cancelar.");
		corpo.put("externalReference", p.codigo().toString());
		Supplier<JsonNode> nova = () -> api.mandar(HttpMethod.POST, "/subscriptions", corpo);
		if (daParaVoltarSozinha(p.aoPagar())) {
			corpo.put("callback", volta(p.aoPagar()));
			Optional<JsonNode> comVolta = seAceitar(SEM_VOLTA, nova);
			if (comVolta.isPresent()) {
				return id(comVolta.get());
			}
			corpo.remove("callback");
		}
		return id(nova.get());
	}

	private String primeiraPagina(String assinatura) {
		for (int vez = 1; vez <= PERGUNTAS; vez++) {
			Optional<String> pagina = api.listar("/payments?subscription=" + ApiDoAsaas.no(assinatura))
				.stream()
				.map(c -> texto(c, "invoiceUrl"))
				.filter(Objects::nonNull)
				.findFirst();
			if (pagina.isPresent()) {
				return pagina.get();
			}
			esperar();
		}
		throw FalhaNoProvedor.passageira("O Asaas abriu a assinatura, mas não mostrou a primeira cobrança.", null);
	}

	private static void esperar() {
		try {
			Thread.sleep(ENTRE_PERGUNTAS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw FalhaNoProvedor.passageira("O servidor parou enquanto o Asaas abria a assinatura.", e);
		}
	}

	/**
	 * Depois de pagar, a página traz a pessoa de volta em uns segundos. Ele só aceita um endereço do site cadastrado na conta, e nunca o de um
	 * computador de desenvolvimento. Sem a volta, tudo funciona igual: quem pagou volta por conta própria, e a tela pergunta pelo pagamento.
	 */
	private static boolean daParaVoltarSozinha(String endereco) {
		return endereco.startsWith("https://");
	}

	private static Map<String, Object> volta(String endereco) {
		return Map.of("successUrl", endereco, "autoRedirect", true);
	}

	private static final String SEM_VOLTA = "A página do pagamento não traz a pessoa de volta sozinha. Confira o site em Minha conta, Informações.";

	/** Vazio: ele entendeu e recusou, e há outro caminho. Fora do ar, a falha segue. */
	private static Optional<JsonNode> seAceitar(String seNao, Supplier<JsonNode> pedido) {
		try {
			return Optional.of(pedido.get());
		}
		catch (FalhaNoProvedor e) {
			if (e.isPassageira()) {
				throw e;
			}
			log.warn("{} {}", e.getMessage(), seNao);
			return Optional.empty();
		}
	}

	private static String id(JsonNode criado) {
		String id = texto(criado, "id");
		if (id == null) {
			throw FalhaNoProvedor.definitiva("O Asaas respondeu sem o código do que criou.");
		}
		return id;
	}

	// ------------------------------------------------------------------ trocar o cartão, cancelar e devolver

	/** A da cobrança que ela deve ou, em dia, a da próxima. Vazio: a próxima ainda não nasceu. */
	@Override
	public Optional<String> paginaDaAssinatura(Referencias r, String aoTrocar) {
		List<JsonNode> todas = achar(r).filter(Asaas::ativa).map(this::cobrancas).orElse(List.of());
		LocalDate coberto = coberto(todas);
		return todas.stream().filter(c -> esperaPagamento(c) && !ficouParaTras(c, coberto) && texto(c, "invoiceUrl") != null).findFirst().map(c -> {
			if (daParaVoltarSozinha(aoTrocar)) {
				seAceitar(SEM_VOLTA, () -> api.mandar(HttpMethod.PUT, caminhoDaCobranca(c), Map.of("callback", volta(aoTrocar))));
			}
			return texto(c, "invoiceUrl");
		});
	}

	@Override
	public void cancelar(Referencias r) {
		JsonNode a = achar(r).orElse(null);
		if (a == null) {
			// Ele parou no meio, ao abrir: pode ter ficado só o cadastro.
			if (r.codigo() != null) {
				api.listar("/customers?externalReference=" + r.codigo()).forEach(c -> esquecer(texto(c, "id")));
			}
			return;
		}
		List<JsonNode> cobrancas = cobrancas(a);
		if (situacao(a, retratar(cobrancas, false)) == Retrato.Situacao.EM_DIA) {
			parar(a);
			return;
		}
		if (!acabou(a)) {
			// Nada a esperar: apagada, ela leva junto o que estava em aberto.
			api.remover(caminho(a));
		}
		if (cobrancas.stream().noneMatch(this::foiPaga)) {
			esquecer(texto(a, "customer"));
		}
	}

	/** Não cobra mais, e ainda dá para voltar atrás. A do mês que vem já pode ter nascido, e seria cobrada mesmo assim. */
	private void parar(JsonNode a) {
		if (ativa(a)) {
			api.mandar(HttpMethod.PUT, caminho(a), Map.of("status", "INACTIVE"));
		}
		cobrancas(a).stream().filter(Asaas::emAberto).forEach(this::apagar);
	}

	private void apagar(JsonNode cobranca) {
		try {
			api.remover(caminhoDaCobranca(cobranca));
		}
		catch (FalhaNoProvedor e) {
			// Foi paga ou apagada neste meio-tempo? A próxima leitura conta. Se continua em aberto, o pedido volta mais tarde.
			if (e.isPassageira() || api.ler(caminhoDaCobranca(cobranca)).filter(Asaas::emAberto).isPresent()) {
				throw e;
			}
		}
	}

	/** Quem nunca pagou nada não deixa o nome nem o e-mail lá. O de quem tem um pagamento, ou outra página aberta agora, fica. */
	private void esquecer(String cliente) {
		if (cliente != null && api.listar("/payments?customer=" + ApiDoAsaas.no(cliente)).isEmpty()) {
			api.remover("/customers/" + ApiDoAsaas.no(cliente));
		}
	}

	/**
	 * A cobrança volta a sair no dia em que cairia. O mês pago vale até a hora em que começou, e dá para voltar atrás no próprio dia da cobrança: aí
	 * ela sai no seguinte, porque o Asaas só reativa de amanhã em diante, e as de depois continuam no dia da pessoa.
	 */
	@Override
	public void desfazerCancelamento(Referencias r) {
		JsonNode a = achar(r).filter(x -> !acabou(x)).orElseThrow(() -> FalhaNoProvedor.definitiva("O Asaas já apagou esta assinatura."));
		if (ativa(a)) {
			return;
		}
		List<JsonNode> cobrancas = cobrancas(a);
		LocalDate proxima = proxima(cobrancas, anual(a));
		LocalDate amanha = hoje().plusDays(1);
		boolean noDia = proxima != null && !proxima.isBefore(amanha);
		api.mandar(HttpMethod.PUT, caminho(a), Map.of("status", "ACTIVE", "nextDueDate", (noDia ? proxima : amanha).toString()));
		if (!noDia && proxima != null) {
			LocalDate aDeDepois = noDiaDela(comecou(cobrancas), amanha.plus(1, anual(a) ? ChronoUnit.YEARS : ChronoUnit.MONTHS), anual(a));
			try {
				api.mandar(HttpMethod.PUT, caminho(a), Map.of("nextDueDate", aDeDepois.toString()));
			}
			catch (FalhaNoProvedor e) {
				// Ela já voltou. Sem isto, só é cobrada um dia depois do que lê.
				log.warn("A assinatura {} voltou no Asaas, e a cobrança depois de {} não foi para {}: {}", texto(a, "id"), amanha, aDeDepois, e.getMessage());
			}
		}
	}

	@Override
	public void devolver(Referencias r, String cobranca) {
		String caminho = "/payments/" + ApiDoAsaas.no(cobranca);
		JsonNode c = api.ler(caminho).orElseThrow(() -> FalhaNoProvedor.definitiva("O Asaas não conhece a cobrança " + cobranca + "."));
		int voltando = devolvido(c, false);
		if (estado(c) != CobrancaNoProvedor.Situacao.PAGA || voltando >= centavos(c) || texto(c, "status").startsWith("REFUND_")) {
			return;
		}
		// Uma parte já pode ter voltado, pelo painel dele: falta o resto.
		api.mandar(HttpMethod.POST, caminho + "/refund", voltando == 0 ? Map.of() : Map.of("value", BigDecimal.valueOf(centavos(c) - voltando, 2)));
	}

	// ------------------------------------------------------------------ o que ele conta

	@Override
	public Optional<Retrato> consultar(Referencias r) {
		return achar(r).map(a -> {
			List<JsonNode> todas = cobrancas(a);
			Optional<JsonNode> trocou = Optional.empty();
			if (ativa(a)) {
				manterODia(a, todas);
				trocou = manterOCartao(a, todas);
			}
			List<CobrancaNoProvedor> contam = retratar(todas, true);
			String cartao = trocou.map(Asaas::pagamento).orElseGet(() -> cartao(todas));
			return new Retrato(situacao(a, contam), texto(a, "id"), texto(a, "customer"), ativa(a), null, null, cartao, contam, null, propriedades.deTeste(), false);
		});
	}

	/** Pelo código dela lá ou, se a resposta de quando ela nasceu se perdeu, pelo nosso (vazio: ele não a conhece). */
	private Optional<JsonNode> achar(Referencias r) {
		String id = r.assinatura() == null ? r.checkout() : r.assinatura();
		Optional<JsonNode> dela = id == null ? Optional.empty() : api.ler("/subscriptions/" + ApiDoAsaas.no(id));
		return dela.isPresent() || r.codigo() == null ? dela
				: api.listar("/subscriptions?externalReference=" + r.codigo() + "&includeDeleted=true").stream().max(Comparator.comparing(Asaas::ativa));
	}

	private static String caminho(JsonNode assinatura) {
		return "/subscriptions/" + ApiDoAsaas.no(texto(assinatura, "id"));
	}

	private static String caminhoDaCobranca(JsonNode cobranca) {
		return "/payments/" + ApiDoAsaas.no(texto(cobranca, "id"));
	}

	private static boolean anual(JsonNode assinatura) {
		return "YEARLY".equals(texto(assinatura, "cycle"));
	}

	/** Na ordem em que vencem. */
	private List<JsonNode> cobrancas(JsonNode assinatura) {
		return api.listar("/payments?subscription=" + ApiDoAsaas.no(texto(assinatura, "id")))
			.stream()
			.sorted(Comparator.comparing((JsonNode c) -> Objects.toString(texto(c, "dueDate"), "")).thenComparing(c -> Objects.toString(texto(c, "id"), "")))
			.toList();
	}

	/**
	 * A próxima cobrança cai no dia que a pessoa leu aqui, contado do primeiro pagamento. O Asaas conta do primeiro vencimento, e os dois se separam
	 * quando ela paga depois da meia-noite. E quem voltou atrás de um cancelamento com a data de 28 de fevereiro ficaria no dia 28 para sempre.
	 */
	private void manterODia(JsonNode a, List<JsonNode> cobrancas) {
		LocalDate comecou = comecou(cobrancas);
		if (comecou == null) {
			return;
		}
		cobrancas.stream().filter(Asaas::esperaPagamento).forEach(c -> adiar(caminhoDaCobranca(c), "dueDate", dia(c, "dueDate"), comecou, anual(a)));
		adiar(caminho(a), "nextDueDate", dia(a, "nextDueDate"), comecou, anual(a));
	}

	/** Só a que ainda não venceu, e só para depois: ninguém é cobrado antes do que leu. */
	private void adiar(String caminho, String campo, LocalDate marcada, LocalDate comecou, boolean anual) {
		if (marcada == null || !marcada.isAfter(hoje())) {
			return;
		}
		LocalDate certa = noDiaDela(comecou, marcada, anual);
		if (!certa.isAfter(marcada)) {
			return;
		}
		try {
			api.mandar(HttpMethod.PUT, caminho, Map.of(campo, certa.toString()));
		}
		catch (FalhaNoProvedor e) {
			log.warn("Uma cobrança do Asaas ({}) ficou marcada para {}, e não para {}. A próxima leitura tenta de novo: {}", caminho, marcada, certa, e.getMessage());
		}
	}

	/** O dia do primeiro pagamento, de onde se contam os outros (nulo: ninguém pagou ainda). */
	private LocalDate comecou(List<JsonNode> cobrancas) {
		return cobrancas.stream().filter(this::foiPaga).map(Asaas::pagaNoDia).filter(Objects::nonNull).findFirst().orElse(null);
	}

	/** O vencimento seguinte ao último pago (nulo: nenhum foi). */
	private LocalDate proxima(List<JsonNode> cobrancas, boolean anual) {
		return cobrancas.stream()
			.filter(c -> estado(c) == CobrancaNoProvedor.Situacao.PAGA)
			.map(c -> dia(c, "dueDate"))
			.filter(Objects::nonNull)
			.max(Comparator.naturalOrder())
			.map(ultima -> noDiaDela(comecou(cobrancas), ultima.plus(1, anual ? ChronoUnit.YEARS : ChronoUnit.MONTHS), anual))
			.orElse(null);
	}

	/** O dia do mês em que ela começou, no mês mais perto desta data: quem começou no dia 31 paga em 28 de fevereiro e, depois, em 31 de março. */
	private static LocalDate noDiaDela(LocalDate comecou, LocalDate perto, boolean anual) {
		ChronoUnit periodo = anual ? ChronoUnit.YEARS : ChronoUnit.MONTHS;
		long quantos = periodo.between(comecou, perto);
		LocalDate antes = comecou.plus(quantos, periodo);
		LocalDate depois = comecou.plus(quantos + 1, periodo);
		return ChronoUnit.DAYS.between(antes, perto) < ChronoUnit.DAYS.between(perto, depois) ? antes : depois;
	}

	/**
	 * Quem paga com outro cartão quer que ele fique para as próximas cobranças: é o que "Trocar" promete. O Asaas não diz se o guarda no lugar do de antes.
	 * Se não guardou, vai o pedido, que não cobra nada. Só até o dia seguinte ao pagamento: depois disso, um cartão diferente é o que alguém mudou no
	 * painel dele.
	 *
	 * @return a cobrança que ela pagou com o cartão novo (vazio: a assinatura já está com ele)
	 */
	private Optional<JsonNode> manterOCartao(JsonNode a, List<JsonNode> cobrancas) {
		String guardado = codigoDoCartao(a);
		Optional<JsonNode> trocou = cobrancas.reversed()
			.stream()
			.filter(c -> estado(c) == CobrancaNoProvedor.Situacao.PAGA && "CREDIT_CARD".equals(texto(c, "billingType")))
			.max(Comparator.comparing(Asaas::pagaNoDia))
			.filter(c -> !pagaNoDia(c).isBefore(hoje().minusDays(1)))
			.filter(c -> guardado != null && codigoDoCartao(c) != null && !guardado.equals(codigoDoCartao(c)));
		trocou.ifPresent(c -> {
			try {
				api.mandar(HttpMethod.PUT, caminho(a) + "/creditCard", Map.of("creditCardToken", codigoDoCartao(c)));
			}
			catch (FalhaNoProvedor e) {
				log.warn("A assinatura {} continua no Asaas com o cartão de antes. A próxima leitura tenta de novo: {}", texto(a, "id"), e.getMessage());
			}
		});
		return trocou;
	}

	/** O que o Asaas guarda no lugar do número (nulo: nenhum cartão). */
	private static String codigoDoCartao(JsonNode o) {
		return texto(o.path("creditCard"), "creditCardToken");
	}

	/** O cartão que paga a próxima cobrança. Se ela ainda não nasceu, o do último pagamento que ficou: o de um em análise, ou recusado nela, não vale. */
	private String cartao(List<JsonNode> cobrancas) {
		Stream<JsonNode> proxima = cobrancas.stream().filter(c -> esperaPagamento(c) && c.path("creditCard").hasNonNull("creditCardNumber"));
		Stream<JsonNode> pagas = cobrancas.reversed().stream().filter(c -> estado(c) == CobrancaNoProvedor.Situacao.PAGA);
		return Stream.concat(proxima, pagas).map(Asaas::pagamento).filter(Objects::nonNull).findFirst().orElse(null);
	}

	private static Retrato.Situacao situacao(JsonNode assinatura, List<CobrancaNoProvedor> cobrancas) {
		if (acabou(assinatura)) {
			return Retrato.Situacao.ENCERRADA;
		}
		CobrancaNoProvedor.Situacao ultima = null;
		boolean pagou = false;
		for (CobrancaNoProvedor c : cobrancas) {
			pagou |= c.situacao().foiPaga();
			ultima = c.situacao().foiPaga() || c.situacao() == CobrancaNoProvedor.Situacao.FALHOU ? c.situacao() : ultima;
		}
		if (!pagou) {
			return ativa(assinatura) ? Retrato.Situacao.AGUARDANDO : Retrato.Situacao.ENCERRADA;
		}
		return ultima == CobrancaNoProvedor.Situacao.FALHOU ? Retrato.Situacao.ATRASADA : Retrato.Situacao.EM_DIA;
	}

	/**
	 * As cobranças que contam alguma coisa. A que ficou para trás (ela já pagou uma mais nova, ou pagou depois do vencimento desta) não é mais devida, e
	 * fica de fora: quem lê o retrato dá por cancelada a que a pessoa devia e que deixou de vir. A primeira, que ninguém pagou, também: ela não é uma
	 * dívida, é uma página aberta.
	 *
	 * @param dispensar apaga lá as que ficaram para trás, para ninguém pagar um mês que não usou
	 */
	private List<CobrancaNoProvedor> retratar(List<JsonNode> cobrancas, boolean dispensar) {
		LocalDate coberto = coberto(cobrancas);
		boolean assinou = cobrancas.stream().anyMatch(this::foiPaga);
		List<CobrancaNoProvedor> contam = new ArrayList<>();
		for (JsonNode c : cobrancas) {
			CobrancaNoProvedor.Situacao estado = estado(c);
			boolean ficouParaTras = ficouParaTras(c, coberto);
			if (ficouParaTras && dispensar) {
				dispensar(c);
			}
			if (estado != null && !ficouParaTras && (assinou || estado != CobrancaNoProvedor.Situacao.FALHOU)) {
				contam.add(cobranca(c, estado));
			}
		}
		return contam;
	}

	/** Até que dia os pagamentos dela já respondem pelo que venceu. */
	private LocalDate coberto(List<JsonNode> cobrancas) {
		return cobrancas.stream()
			.filter(c -> estado(c) == CobrancaNoProvedor.Situacao.PAGA)
			.flatMap(c -> Stream.of(dia(c, "dueDate"), pagaNoDia(c)))
			.filter(Objects::nonNull)
			.max(Comparator.naturalOrder())
			.orElse(LocalDate.MIN);
	}

	private boolean ficouParaTras(JsonNode c, LocalDate coberto) {
		return estado(c) == CobrancaNoProvedor.Situacao.FALHOU && dia(c, "dueDate").isBefore(coberto);
	}

	private void dispensar(JsonNode cobranca) {
		try {
			apagar(cobranca);
		}
		catch (FalhaNoProvedor e) {
			log.warn("A cobrança {} ficou para trás e continua em aberto no Asaas. A próxima leitura tenta de novo: {}", texto(cobranca, "id"), e.getMessage());
		}
	}

	private static CobrancaNoProvedor cobranca(JsonNode c, CobrancaNoProvedor.Situacao estado) {
		LocalDate paga = estado.foiPaga() ? pagaNoDia(c) : null;
		String pagina = texto(c, "invoiceUrl");
		String recibo = switch (estado) {
			case PAGA, DEVOLVIDA, CONTESTADA -> Objects.requireNonNullElse(texto(c, "transactionReceiptUrl"), Objects.requireNonNullElse(pagina, ""));
			case FALHOU -> pagina;
			// A que está em análise não pede nada à pessoa.
			case EM_ANALISE, ABERTA, CANCELADA -> null;
		};
		return new CobrancaNoProvedor(texto(c, "id"), centavos(c), estado, pagamento(c), comeco(dia(c, "dueDate")), comeco(paga),
				estado == CobrancaNoProvedor.Situacao.DEVOLVIDA ? devolvidaEm(c) : null, recibo == null || recibo.isEmpty() ? null : recibo,
				estado == CobrancaNoProvedor.Situacao.CONTESTADA ? responderAte(c.path("chargeback")) : null);
	}

	/** Até quando a empresa responde à contestação (nulo: já respondeu, ou ele não diz o dia). */
	private static Instant responderAte(JsonNode contestacao) {
		LocalDate dia = dia(contestacao, "deadlineToSendDisputeDocuments");
		return dia == null || !"REQUESTED".equals(texto(contestacao, "status")) ? null : dia.atTime(FIM_DA_RESPOSTA, 0).atZone(Datas.FUSO).toInstant();
	}

	/** Como esta cobrança entra no retrato (nulo: ainda não venceu, ou foi apagada, e não entra). */
	private CobrancaNoProvedor.Situacao estado(JsonNode c) {
		if (apagado(c)) {
			return null;
		}
		return switch (Objects.toString(texto(c, "status"), "")) {
			// Pedir a devolução ainda não é devolver: só conta quando ela termina. Uma parte devolvida não encerra nada.
			case "CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS" ->
				devolvido(c, true) >= centavos(c) ? CobrancaNoProvedor.Situacao.DEVOLVIDA : CobrancaNoProvedor.Situacao.PAGA;
			case "REFUNDED" -> CobrancaNoProvedor.Situacao.DEVOLVIDA;
			case "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL" -> CobrancaNoProvedor.Situacao.CONTESTADA;
			case "AWAITING_RISK_ANALYSIS" -> CobrancaNoProvedor.Situacao.EM_ANALISE;
			default -> passouDoDia(c) ? CobrancaNoProvedor.Situacao.FALHOU : null;
		};
	}

	private boolean foiPaga(JsonNode c) {
		CobrancaNoProvedor.Situacao estado = estado(c);
		return estado != null && estado.foiPaga();
	}

	private boolean passouDoDia(JsonNode c) {
		LocalDate vence = dia(c, "dueDate");
		return vence != null && !clock.instant().isBefore(vence.plusDays(1).atTime(HORA_DA_NOTICIA, 0).atZone(Datas.FUSO).toInstant());
	}

	/** Ainda pode ser cobrada. */
	private static boolean emAberto(JsonNode c) {
		return esperaPagamento(c) || !apagado(c) && "AWAITING_RISK_ANALYSIS".equals(texto(c, "status"));
	}

	/** Ninguém pagou ainda: a página dela aceita um cartão. */
	private static boolean esperaPagamento(JsonNode c) {
		return !apagado(c) && Set.of("PENDING", "OVERDUE").contains(Objects.toString(texto(c, "status"), ""));
	}

	private static boolean ativa(JsonNode assinatura) {
		return !acabou(assinatura) && "ACTIVE".equals(texto(assinatura, "status"));
	}

	/** O que ele apaga continua aparecendo para quem pergunta pelo código. */
	private static boolean apagado(JsonNode o) {
		return o.path("deleted").asBoolean(false);
	}

	/** Apagada ou vencida: ele não a cobra mais, nem deixa voltar atrás. */
	private static boolean acabou(JsonNode assinatura) {
		return apagado(assinatura) || "EXPIRED".equals(texto(assinatura, "status"));
	}

	// ------------------------------------------------------------------ os avisos

	@Override
	public void ligarOsAvisos(String endereco) {
		Map<String, Object> como = new LinkedHashMap<>();
		como.put("name", "Avisos das assinaturas");
		como.put("url", endereco);
		como.put("enabled", true);
		// Uma fila que parou (o servidor ficou fora do ar) volta a andar e entrega o que guardou.
		como.put("interrupted", false);
		como.put("sendType", "NON_SEQUENTIALLY");
		como.put("authToken", propriedades.senhaDosAvisos());
		como.put("events", AVISOS);
		String ja = api.listar("/webhooks").stream().filter(w -> endereco.equals(texto(w, "url"))).map(w -> texto(w, "id")).findFirst().orElse(null);
		if (ja != null) {
			api.mandar(HttpMethod.PUT, "/webhooks/" + ApiDoAsaas.no(ja), como);
			return;
		}
		como.put("email", contato);
		como.put("apiVersion", 3);
		api.mandar(HttpMethod.POST, "/webhooks", como);
	}

	@Override
	public AvisoLido ler(AvisoRecebido aviso) throws AvisoRecusado {
		String veio = aviso.cabecalhos().getOrDefault(CABECALHO, "");
		if (!MessageDigest.isEqual(veio.getBytes(StandardCharsets.UTF_8), propriedades.senhaDosAvisos().getBytes(StandardCharsets.UTF_8))) {
			throw new AvisoRecusado("a senha dos avisos não confere");
		}
		try {
			JsonNode corpo = json.readTree(aviso.corpo());
			String numero = texto(corpo, "id");
			String tipo = texto(corpo, "event");
			if (numero == null || tipo == null) {
				throw new AvisoRecusado("o corpo não é um aviso do Asaas");
			}
			return new AvisoLido(numero, tipo, deQuem(corpo));
		}
		catch (JacksonException e) {
			throw new AvisoRecusado("o corpo não é um aviso do Asaas");
		}
	}

	/** Nulo: não fala de uma assinatura. A mesma conta do Asaas pode cobrar outras coisas da empresa. */
	private static Referencias deQuem(JsonNode corpo) {
		boolean daCobranca = corpo.hasNonNull("payment");
		JsonNode sobre = corpo.path(daCobranca ? "payment" : "subscription");
		Referencias de = new Referencias(codigo(texto(sobre, "externalReference")), null, texto(sobre, daCobranca ? "subscription" : "id"), texto(sobre, "customer"));
		return de.codigo() == null && de.assinatura() == null ? null : de;
	}

	// ------------------------------------------------------------------ como ele escreve

	private LocalDate hoje() {
		return ZonedDateTime.ofInstant(clock.instant(), Datas.FUSO).toLocalDate();
	}

	/** O que veio neste campo (nulo: nada). */
	private static String texto(JsonNode onde, String campo) {
		String valor = onde.path(campo).asString("");
		return valor.isBlank() ? null : valor;
	}

	private static UUID codigo(String texto) {
		try {
			return texto == null ? null : UUID.fromString(texto);
		}
		catch (IllegalArgumentException e) {
			return null;
		}
	}

	/** "2027-01-31", com ou sem a hora depois. */
	private static LocalDate dia(JsonNode onde, String campo) {
		String valor = texto(onde, campo);
		try {
			return valor == null || valor.length() < 10 ? null : LocalDate.parse(valor.substring(0, 10));
		}
		catch (DateTimeException e) {
			return null;
		}
	}

	private static LocalDate pagaNoDia(JsonNode c) {
		return Stream.of("confirmedDate", "clientPaymentDate", "paymentDate", "dueDate").map(campo -> dia(c, campo)).filter(Objects::nonNull).findFirst().orElse(null);
	}

	private static Instant comeco(LocalDate dia) {
		return dia == null ? null : dia.atStartOfDay(Datas.FUSO).toInstant();
	}

	private static Instant devolvidaEm(JsonNode c) {
		return c.path("refunds").valueStream().map(e -> texto(e, "dateCreated")).filter(Objects::nonNull).max(Comparator.naturalOrder()).map(quando -> {
			try {
				return LocalDateTime.parse(quando, DIA_E_HORA).atZone(Datas.FUSO).toInstant();
			}
			catch (DateTimeException e) {
				return null;
			}
		}).orElse(null);
	}

	/** Quanto dela já voltou para a pessoa. soAsProntas: sem contar o que ele ainda está devolvendo. */
	private static int devolvido(JsonNode c, boolean soAsProntas) {
		return c.path("refunds")
			.valueStream()
			.filter(e -> soAsProntas ? "DONE".equals(texto(e, "status")) : !"CANCELLED".equals(texto(e, "status")))
			.mapToInt(Asaas::centavos)
			.sum();
	}

	/** Ele conta em reais: 49.9 são R$ 49,90. */
	private static int centavos(JsonNode onde) {
		return onde.path("value").asDecimal(BigDecimal.ZERO).movePointRight(2).setScale(0, RoundingMode.HALF_UP).intValueExact();
	}

	/** "Visa final 8829" (nulo: ele não diz). */
	private static String pagamento(JsonNode c) {
		String numero = Objects.toString(texto(c.path("creditCard"), "creditCardNumber"), "").replaceAll("\\D", "");
		if (!numero.isEmpty()) {
			String bandeira = BANDEIRAS.getOrDefault(Objects.toString(texto(c.path("creditCard"), "creditCardBrand"), ""), "Cartão");
			return bandeira + " final " + numero.substring(Math.max(0, numero.length() - 4));
		}
		return switch (Objects.toString(texto(c, "billingType"), "")) {
			case "PIX" -> "Pix";
			case "BOLETO" -> "Boleto";
			default -> null;
		};
	}

}
