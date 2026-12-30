package br.com.diagnosticolider.pagamentos.simulado;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.context.annotation.Conditional;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.config.AppProperties;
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
import tools.jackson.databind.json.JsonMapper;

/**
 * Um provedor de mentira, para usar tudo no computador de quem desenvolve sem nenhum dinheiro: a página do pagamento, os avisos assinados, a
 * renovação, o cartão recusado e o cancelamento ({@link PaginasDoSimulado}). Faz o mesmo caminho de um de verdade, inclusive os avisos, que
 * chegam pela porta pública. Liga com {@code PAGAMENTOS_PROVEDOR=simulado} ou ao lado de outro ({@link SimuladoLigado}), e num endereço público o
 * servidor se recusa a subir com ele.
 */
@Component
@Conditional(SimuladoLigado.class)
public class ProvedorSimulado implements ProvedorDePagamentos {

	static final String CODIGO = "simulado";

	static final String CABECALHO = "x-simulado-assinatura";

	/** Não protege nada: só faz o aviso passar pela mesma conferência de um de verdade. */
	private static final String SEGREDO = "so-no-computador-de-quem-desenvolve";

	/** Uma assinatura como o provedor de mentira a guarda. loja: a de aplicativos em que foi feita (nula: no site). */
	record Guardada(String ref, UUID codigo, String email, String plano, Periodo periodo, int centavos, String aoPagar, String aoDesistir,
			Retrato.Situacao situacao, boolean renova, Instant comecouEm, Instant valeAte, String pagamento, List<CobrancaNoProvedor> cobrancas, String loja) {

		Guardada com(Retrato.Situacao nova, boolean novaRenova, Instant comecou, Instant ate, String forma, List<CobrancaNoProvedor> lista) {
			return new Guardada(ref, codigo, email, plano, periodo, centavos, aoPagar, aoDesistir, nova, novaRenova, comecou, ate, forma, lista, loja);
		}

	}

	private final JdbcClient banco;

	private final JsonMapper json;

	private final Environment ambiente;

	private final Clock clock;

	private final String urlPublica;

	ProvedorSimulado(JdbcClient banco, JsonMapper json, Environment ambiente, AppProperties propriedades, Clock clock) {
		this.banco = banco;
		this.json = json;
		this.ambiente = ambiente;
		this.clock = clock;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
		if (!local(urlPublica)) {
			throw new IllegalStateException("O provedor de pagamentos de mentira só funciona no computador de quem desenvolve, e não em " + urlPublica);
		}
		banco.sql("create table if not exists pagamento_simulado (ref varchar(60) primary key, dados text not null)").update();
	}

	private static boolean local(String url) {
		String maquina = URI.create(url).getHost();
		return maquina != null && (maquina.equals("localhost") || maquina.equals("127.0.0.1") || maquina.endsWith(".localhost") || maquina.endsWith(".test"));
	}

	@Override
	public String codigo() {
		return CODIGO;
	}

	@Override
	public boolean deMentira() {
		return true;
	}

	@Override
	public String nome() {
		return "Provedor de teste";
	}

	@Override
	public Set<Recurso> recursos() {
		return Set.of(Recurso.values());
	}

	@Override
	public Checkout iniciar(PedidoDeAssinatura p) {
		String ref = ref(p.codigo());
		guardar(new Guardada(ref, p.codigo(), p.email(), p.plano(), p.periodo(), p.centavos(), p.aoPagar(), p.aoDesistir(),
				Retrato.Situacao.AGUARDANDO, true, null, null, null, List.of(), null));
		return new Checkout(pagina(ref), ref, "cliente_" + ref.substring(4, 16));
	}

	/** A compra feita na loja de mentira do app: nasce paga. Devolve o código dela, o mesmo se o comprovante chegar de novo. */
	String vender(UUID codigo, String loja, String nome, Periodo periodo, int centavos) {
		String ref = ref(codigo);
		if (achar(ref).isEmpty()) {
			guardar(new Guardada(ref, codigo, nome, "Plano Premium", periodo, centavos, null, null, Retrato.Situacao.AGUARDANDO, true, null, null, null, List.of(),
					loja));
			pagar(ref, nome);
		}
		return ref;
	}

	private static String ref(UUID codigo) {
		return "sim_" + codigo.toString().replace("-", "");
	}

	@Override
	public Optional<Retrato> consultar(Referencias r) {
		return achar(r).map(g -> new Retrato(g.situacao(), g.situacao() == Retrato.Situacao.AGUARDANDO ? null : g.ref(), "cliente_" + g.ref().substring(4, 16),
				g.renova(), g.comecouEm(), g.valeAte(), g.pagamento(), g.cobrancas(), g.loja() == null ? null : g.centavos(), false, false));
	}

	@Override
	public void cancelar(Referencias r) {
		// A que ainda não foi paga, ou está em atraso, acaba aqui. Uma que ele não conhece já não cobra ninguém.
		achar(r).ifPresent(antes -> mudar(antes.ref(), g -> g.com(g.situacao() == Retrato.Situacao.EM_DIA ? g.situacao() : Retrato.Situacao.ENCERRADA, false,
				g.comecouEm(), g.valeAte(), g.pagamento(), g.cobrancas()), "assinatura.cancelada"));
	}

	@Override
	public void desfazerCancelamento(Referencias r) {
		mudar(r, g -> g.com(g.situacao(), true, g.comecouEm(), g.valeAte(), g.pagamento(), g.cobrancas()), "assinatura.voltou");
	}

	@Override
	public void devolver(Referencias r, String cobranca) {
		Instant agora = agora();
		mudar(r, g -> g.com(Retrato.Situacao.ENCERRADA, false, g.comecouEm(), agora, g.pagamento(),
				g.cobrancas()
					.stream()
					.map(c -> !c.referencia().equals(cobranca) ? c
							: new CobrancaNoProvedor(c.referencia(), c.centavos(), CobrancaNoProvedor.Situacao.DEVOLVIDA, c.pagamento(), c.venceEm(),
									c.pagaEm(), agora, c.recibo()))
					.toList()),
				"cobranca.devolvida");
	}

	@Override
	public Optional<String> paginaDaAssinatura(Referencias r, String aoTrocar) {
		return achar(r).map(g -> pagina("assinatura/" + g.ref()) + "?volta=" + java.net.URLEncoder.encode(aoTrocar, StandardCharsets.UTF_8));
	}

	/** O corpo de um aviso: o tipo, o código dele e de qual assinatura fala. */
	record Corpo(String id, String tipo, String assinatura, UUID codigo) {
	}

	@Override
	public AvisoLido ler(AvisoRecebido aviso) throws AvisoRecusado {
		String recebida = aviso.cabecalhos().getOrDefault(CABECALHO, "");
		if (!MessageDigest.isEqual(assinar(aviso.corpo()).getBytes(StandardCharsets.UTF_8), recebida.getBytes(StandardCharsets.UTF_8))) {
			throw new AvisoRecusado("a assinatura não confere");
		}
		Corpo c = json.readValue(aviso.corpo(), Corpo.class);
		return new AvisoLido(c.id(), c.tipo(), new Referencias(c.codigo(), c.assinatura(), c.assinatura(), null));
	}

	// ------------------------------------------------------------------ o que as páginas de mentira fazem

	Optional<Guardada> achar(String ref) {
		return banco.sql("select dados from pagamento_simulado where ref = :ref")
			.param("ref", ref)
			.query(String.class)
			.optional()
			.map(dados -> json.readValue(dados, Guardada.class));
	}

	void pagar(String ref, String forma) {
		Instant agora = agora();
		mudar(ref, g -> g.com(Retrato.Situacao.EM_DIA, true, g.comecouEm() == null ? agora : g.comecouEm(), depois(agora, g.periodo()), forma,
				com(g, cobranca(g, CobrancaNoProvedor.Situacao.PAGA, forma, agora))), "cobranca.paga");
	}

	/** O próximo período, já pago. */
	void renovar(String ref) {
		renovar(ref, achar(ref).orElseThrow().pagamento());
	}

	private void renovar(String ref, String forma) {
		Instant agora = agora();
		mudar(ref, g -> g.com(Retrato.Situacao.EM_DIA, g.renova(), g.comecouEm(), depois(g.valeAte() == null || g.valeAte().isBefore(agora) ? agora : g.valeAte(), g.periodo()),
				forma, com(g, cobranca(g, CobrancaNoProvedor.Situacao.PAGA, forma, agora))), "cobranca.paga");
	}

	/** A pessoa pagou, e o provedor segura para conferir: a primeira vez, o que estava em atraso ou, com um cartão novo, o mês que vem. */
	void segurar(String ref, String forma) {
		mudar(ref, g -> g.com(g.situacao(), g.renova(), g.comecouEm(), g.valeAte(), g.pagamento(),
				com(g, cobranca(g, CobrancaNoProvedor.Situacao.EM_ANALISE, forma, g.situacao() == Retrato.Situacao.EM_DIA ? g.valeAte() : agora()))),
				"cobranca.em_analise");
	}

	/** A análise terminou bem: vale como qualquer pagamento. */
	void aprovar(String ref) {
		CobrancaNoProvedor segura = emAnalise(ref);
		if (achar(ref).orElseThrow().comecouEm() == null) {
			pagar(ref, segura.pagamento());
		}
		else {
			renovar(ref, segura.pagamento());
		}
	}

	/** A análise recusou: a cobrança volta a esperar um cartão, ou continua em atraso. */
	void reprovar(String ref) {
		CobrancaNoProvedor c = emAnalise(ref);
		mudar(ref, g -> g.com(g.situacao(), g.renova(), g.comecouEm(), g.valeAte(), g.pagamento(),
				com(g, new CobrancaNoProvedor(c.referencia(), c.centavos(),
						g.situacao() == Retrato.Situacao.ATRASADA ? CobrancaNoProvedor.Situacao.FALHOU : CobrancaNoProvedor.Situacao.ABERTA, null, c.venceEm(), null,
						null, null))),
				"cobranca.reprovada");
	}

	private CobrancaNoProvedor emAnalise(String ref) {
		return achar(ref).orElseThrow()
			.cobrancas()
			.stream()
			.filter(c -> c.situacao() == CobrancaNoProvedor.Situacao.EM_ANALISE)
			.findFirst()
			.orElseThrow(() -> FalhaNoProvedor.definitiva("Nenhum pagamento está em análise."));
	}

	/** A pessoa contesta o último pagamento no banco dela. A empresa tem 8 dias para responder, até as 17h. */
	void contestar(String ref) {
		Instant ate = agora().atZone(Datas.FUSO).plusDays(8).truncatedTo(ChronoUnit.DAYS).withHour(17).toInstant();
		mudar(ref, g -> {
			CobrancaNoProvedor c = g.cobrancas().getLast();
			return g.com(g.situacao(), g.renova(), g.comecouEm(), g.valeAte(), g.pagamento(),
					com(g, new CobrancaNoProvedor(c.referencia(), c.centavos(), CobrancaNoProvedor.Situacao.CONTESTADA, c.pagamento(), c.venceEm(), c.pagaEm(), null,
							c.recibo(), ate)));
		}, "cobranca.contestada");
	}

	/** O período acabou, e o cartão foi recusado. */
	void recusarARenovacao(String ref) {
		Instant agora = agora();
		mudar(ref, g -> g.com(Retrato.Situacao.ATRASADA, true, g.comecouEm(), agora, g.pagamento(),
				com(g, cobranca(g, CobrancaNoProvedor.Situacao.FALHOU, g.pagamento(), agora))), "cobranca.falhou");
	}

	/** O fim do período já pago chega agora: para ver o que acontece com quem cancelou. */
	void acabarOPeriodo(String ref) {
		Instant agora = agora();
		mudar(ref, g -> g.com(g.renova() ? g.situacao() : Retrato.Situacao.ENCERRADA, g.renova(), g.comecouEm(), agora, g.pagamento(), g.cobrancas()),
				"assinatura.acabou");
	}

	void trocarOPagamento(String ref, String forma) {
		mudar(ref, g -> g.com(g.situacao(), g.renova(), g.comecouEm(), g.valeAte(), forma, g.cobrancas()), "assinatura.mudou");
	}

	// ------------------------------------------------------------------ apoio

	String portal() {
		return urlPublica;
	}

	private String pagina(String caminho) {
		return urlPublica + PaginasDoSimulado.CAMINHO + "/" + caminho;
	}

	private Optional<Guardada> achar(Referencias r) {
		String ref = r.assinatura() != null ? r.assinatura() : r.codigo() == null ? null : ref(r.codigo());
		return ref == null ? Optional.empty() : achar(ref);
	}

	private void mudar(Referencias r, UnaryOperator<Guardada> como, String tipo) {
		mudar(achar(r).orElseThrow(() -> FalhaNoProvedor.definitiva("Esta assinatura não existe no provedor de mentira.")).ref(), como, tipo);
	}

	private void mudar(String ref, UnaryOperator<Guardada> como, String tipo) {
		Guardada depois = como.apply(achar(ref).orElseThrow());
		guardar(depois);
		avisar(depois, tipo);
	}

	void guardar(Guardada g) {
		banco.sql("insert into pagamento_simulado (ref, dados) values (:ref, :dados) on conflict (ref) do update set dados = :dados")
			.param("ref", g.ref())
			.param("dados", json.writeValueAsString(g))
			.update();
	}

	/** Manda o aviso como um provedor de verdade: assinado, pela porta pública, e sem esperar ninguém. */
	private void avisar(Guardada g, String tipo) {
		mandar(g.loja() == null ? CODIGO : g.loja(), json.writeValueAsBytes(new Corpo("aviso_" + UUID.randomUUID(), tipo, g.ref(), g.codigo())));
	}

	void mandar(String provedor, byte[] corpo) {
		String porta = ambiente.getProperty("local.server.port", ambiente.getProperty("server.port", "8080"));
		Thread.startVirtualThread(() -> RestClient.create()
			.post()
			.uri("http://localhost:" + porta + "/api/public/webhooks/pagamentos/" + provedor)
			.contentType(MediaType.APPLICATION_JSON)
			.header(CABECALHO, assinar(corpo))
			.body(corpo)
			.retrieve()
			.toBodilessEntity());
	}

	static String assinar(byte[] corpo) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(SEGREDO.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(corpo));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	private Instant agora() {
		return clock.instant().truncatedTo(ChronoUnit.SECONDS);
	}

	private static Instant depois(Instant quando, Periodo periodo) {
		var dia = quando.atZone(Datas.FUSO);
		return (periodo == Periodo.ANUAL ? dia.plusYears(1) : dia.plusMonths(1)).toInstant();
	}

	private static List<CobrancaNoProvedor> com(Guardada g, CobrancaNoProvedor nova) {
		List<CobrancaNoProvedor> lista = new ArrayList<>(g.cobrancas());
		lista.removeIf(c -> c.referencia().equals(nova.referencia()));
		lista.add(nova);
		return lista;
	}

	/** Pagar o que estava em atraso, ou em análise, acerta a mesma cobrança. */
	private static CobrancaNoProvedor cobranca(Guardada g, CobrancaNoProvedor.Situacao situacao, String forma, Instant agora) {
		CobrancaNoProvedor ultima = g.cobrancas().isEmpty() ? null : g.cobrancas().getLast();
		boolean acerta = ultima != null && !ultima.situacao().foiPaga();
		return new CobrancaNoProvedor(acerta ? ultima.referencia() : "cob_" + UUID.randomUUID().toString().substring(0, 13), g.centavos(), situacao, forma, agora,
				situacao == CobrancaNoProvedor.Situacao.PAGA ? agora : null, null, null);
	}

}
