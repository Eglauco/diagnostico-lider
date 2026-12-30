package br.com.diagnosticolider.planos;

import static br.com.diagnosticolider.planos.BancoDasAssinaturas.cortar;
import static br.com.diagnosticolider.planos.BancoDasAssinaturas.data;
import static br.com.diagnosticolider.planos.BancoDasAssinaturas.quando;

import java.nio.charset.StandardCharsets;
import java.sql.Types;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.pagamentos.AvisoLido;
import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Referencias;

/**
 * Os avisos do provedor. Chega, confere, guarda e responde: o trabalho vem depois, para um erro nosso não parar a fila dele. O aviso não
 * muda nada sozinho: só diz de qual assinatura perguntar ({@link AcompanhamentoDasAssinaturas#conferir}). Repetido, atrasado ou fora de
 * ordem, dá no mesmo.
 * <p>
 * A conta da empresa no provedor pode cobrar outras coisas além do plano. De um aviso que não fala de uma assinatura daqui, fica só que chegou.
 */
@Component
class AvisosDePagamento {

	private static final Logger log = LoggerFactory.getLogger(AvisosDePagamento.class);

	/** Onde os avisos chegam, com o código do provedor no fim. */
	static final String CAMINHO = "/api/public/webhooks/pagamentos/";

	/** Depois de tantas tentativas, o aviso para e aparece no painel, para a equipe mandar processar de novo. */
	static final int TENTATIVAS = 7;

	/** O corpo de um aviso traz dados da pessoa: fica guardado só por este tempo, para entender um problema. */
	static final Duration GUARDA_DO_CORPO = Duration.ofDays(90);

	/** Chegou um aviso, e ele já está gravado. */
	record Chegou(long id) {
	}

	private record Guardado(long id, String provedor, String tipo, String assinatura, UUID codigo, int tentativas) {
	}

	/** Um aviso que não deu certo, para o painel. */
	record ComErro(long id, String provedor, String tipo, Instant recebidoEm, int tentativas, String erro) {
	}

	private final Provedores provedores;

	private final BancoDasAssinaturas assinaturas;

	private final AcompanhamentoDasAssinaturas acompanhamento;

	private final ComprasNaLoja compras;

	private final JdbcClient banco;

	private final ApplicationEventPublisher eventos;

	private final Clock clock;

	private final String urlPublica;

	AvisosDePagamento(Provedores provedores, BancoDasAssinaturas assinaturas, AcompanhamentoDasAssinaturas acompanhamento, ComprasNaLoja compras,
			JdbcClient banco, ApplicationEventPublisher eventos, Clock clock, AppProperties propriedades) {
		this.provedores = provedores;
		this.assinaturas = assinaturas;
		this.acompanhamento = acompanhamento;
		this.compras = compras;
		this.banco = banco;
		this.eventos = eventos;
		this.clock = clock;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
	}

	/**
	 * Pede a cada provedor que avise aqui. Só quando a internet alcança este servidor: o computador de quem desenvolve não recebe nada, e lá as
	 * notícias chegam porque ele pergunta. Um provedor fora do ar é pedido de novo de madrugada.
	 */
	void ligar() {
		if (!urlPublica.startsWith("https://")) {
			return;
		}
		for (ProvedorDePagamentos p : provedores.todos()) {
			try {
				p.ligarOsAvisos(urlPublica + CAMINHO + p.codigo());
			}
			catch (RuntimeException e) {
				log.warn("O provedor {} não ligou os avisos: {}", p.codigo(), AcompanhamentoDasAssinaturas.motivo(e));
			}
		}
	}

	/** Confere e guarda. Um aviso repetido já está aqui, e não faz nada. */
	@Transactional(rollbackFor = AvisoRecusado.class)
	public void receber(String provedor, AvisoRecebido recebido) throws AvisoRecusado {
		AvisoLido aviso = provedores.doCodigo(provedor)
			.orElseThrow(() -> new NaoEncontradoException("Este servidor não recebe avisos deste provedor."))
			.ler(recebido);
		Instant agora = clock.instant();
		Referencias de = aviso.de();
		banco.sql("""
				insert into pagamento_aviso (provedor, aviso_ref, tipo, assinatura_ref, codigo, corpo, recebido_em, processado_em, tentar_em)
				values (:provedor, :ref, :tipo, :assinatura, :codigo, :corpo, :agora, :feito, :tentar)
				on conflict (provedor, aviso_ref) do nothing
				returning id
				""")
			.param("provedor", provedor)
			.param("ref", aviso.referencia())
			.param("tipo", cortar(aviso.tipo(), 80))
			.param("assinatura", de == null ? null : de.assinatura() != null ? de.assinatura() : de.checkout(), Types.VARCHAR)
			.param("codigo", de == null ? null : de.codigo(), Types.OTHER)
			// O zero no meio de um texto é o único caractere que o PostgreSQL recusa.
			.param("corpo", de == null ? null : new String(recebido.corpo(), StandardCharsets.UTF_8).replace("\0", ""), Types.VARCHAR)
			.param("agora", data(agora))
			.param("feito", de == null ? data(agora) : null, Types.TIMESTAMP_WITH_TIMEZONE)
			.param("tentar", data(agora))
			.query(Long.class)
			.optional()
			.filter(id -> de != null)
			.ifPresent(id -> eventos.publishEvent(new Chegou(id)));
	}

	@Async
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void aoChegar(Chegou e) {
		processar(e.id());
	}

	/** Os que não deram certo e já podem tentar de novo, e os que o servidor não terminou antes de reiniciar. */
	void processarOQueFalta() {
		banco.sql("select id from pagamento_aviso where processado_em is null and tentar_em <= :agora order by tentar_em limit 100")
			.param("agora", data(clock.instant()))
			.query(Long.class)
			.list()
			.forEach(this::processar);
	}

	/** A equipe mandou tentar de novo um que parou. */
	void repetir(long id) {
		int achou = banco.sql("update pagamento_aviso set tentativas = 0, tentar_em = :agora where id = :id and processado_em is null")
			.param("agora", data(clock.instant()))
			.param("id", id)
			.update();
		if (achou == 0) {
			throw new NaoEncontradoException("Este aviso já foi processado.");
		}
		processar(id);
	}

	private void processar(long id) {
		Guardado aviso = pegar(id).orElse(null);
		if (aviso == null) {
			return;
		}
		Instant comecou = clock.instant();
		try {
			Assinatura a = achar(aviso).or(() -> compras.doAviso(aviso.provedor(), aviso.assinatura())).orElse(null);
			if (a == null || a.contaId == null) {
				// Não é uma venda daqui, ou a pessoa excluiu a conta: do que ele conta, só os códigos fazem falta.
				banco.sql("update pagamento_aviso set corpo = null where id = :id").param("id", id).update();
			}
			if (a != null) {
				// A loja de aplicativos só acha pelo código dela, e ele pode ter chegado no aviso antes de o app trazer o comprovante.
				acompanhamento.conferir(a.id, provedores.loja(aviso.provedor()).isEmpty() ? null : new Referencias(null, null, aviso.assinatura(), null));
				// Os outros avisos dela que já tinham chegado: a consulta de agora vale por todos.
				banco.sql("""
						update pagamento_aviso set processado_em = :agora, erro = null, tentar_em = null
						 where processado_em is null and provedor = :provedor and codigo = :codigo and recebido_em <= :comecou
						""")
					.param("agora", data(clock.instant()))
					.param("provedor", aviso.provedor())
					.param("codigo", a.codigo)
					.param("comecou", data(comecou))
					.update();
			}
			terminou(id, a == null ? "Não fala de nenhuma assinatura daqui." : null);
		}
		catch (RuntimeException e) {
			boolean para = aviso.tentativas() + 1 >= TENTATIVAS;
			banco.sql("update pagamento_aviso set tentativas = tentativas + 1, erro = :erro, tentar_em = :em where id = :id")
				.param("erro", cortar(AcompanhamentoDasAssinaturas.motivo(e), 500))
				.param("em", para ? null : data(clock.instant().plus(AcompanhamentoDasAssinaturas.espera(aviso.tentativas()))), Types.TIMESTAMP_WITH_TIMEZONE)
				.param("id", id)
				.update();
			log.warn("O aviso {} ({}) do provedor {} não deu certo{}: {}", id, aviso.tipo(), aviso.provedor(), para ? " e parou" : "",
					AcompanhamentoDasAssinaturas.motivo(e));
		}
	}

	/** Toma o aviso para si por uns minutos: a rotina e a chegada não fazem o mesmo ao mesmo tempo, e quem cair no meio devolve sozinho. */
	private Optional<Guardado> pegar(long id) {
		Instant agora = clock.instant();
		return banco.sql("""
				update pagamento_aviso set tentar_em = :depois where id = :id and processado_em is null and tentar_em <= :agora
				returning id, provedor, tipo, assinatura_ref, codigo, tentativas
				""")
			.param("depois", data(agora.plus(Duration.ofMinutes(3))))
			.param("id", id)
			.param("agora", data(agora))
			.query((rs, n) -> new Guardado(rs.getLong("id"), rs.getString("provedor"), rs.getString("tipo"), rs.getString("assinatura_ref"),
					rs.getObject("codigo", UUID.class), rs.getInt("tentativas")))
			.optional();
	}

	/** A assinatura de que o aviso fala: a do código daqui ou, na falta dele, a do código do provedor. */
	private Optional<Assinatura> achar(Guardado aviso) {
		Optional<Assinatura> daqui = aviso.codigo() == null ? Optional.empty()
				: assinaturas.doCodigo(aviso.codigo()).filter(a -> a.provedor.equals(aviso.provedor()));
		Optional<Assinatura> deLa = aviso.assinatura() == null ? Optional.empty() : assinaturas.doProvedor(aviso.provedor(), aviso.assinatura());
		// Quem volta a assinar na App Store continua com o código de lá, e a assinatura de antes já o soltou: a notícia é da que o tem agora.
		boolean soltou = daqui.filter(a -> a.comecouEm != null && a.assinaturaRef == null).isPresent();
		return soltou && deLa.isPresent() ? deLa : daqui.or(() -> deLa);
	}

	private void terminou(long id, String observacao) {
		banco.sql("update pagamento_aviso set processado_em = :agora, erro = :erro, tentar_em = null where id = :id")
			.param("agora", data(clock.instant()))
			.param("erro", observacao, Types.VARCHAR)
			.param("id", id)
			.update();
	}

	// ------------------------------------------------------------------ o painel e a limpeza

	/** Os que não dão certo há horas, e os que já pararam de tentar, do mais novo para o mais antigo. */
	List<ComErro> comErro() {
		return banco.sql("""
				select id, provedor, tipo, recebido_em, tentativas, erro from pagamento_aviso
				 where processado_em is null and (tentar_em is null or tentativas >= :parado) order by id desc limit 50
				""")
			.param("parado", AcompanhamentoDasAssinaturas.PARADO)
			.query((rs, n) -> new ComErro(rs.getLong("id"), rs.getString("provedor"), rs.getString("tipo"), quando(rs, "recebido_em"), rs.getInt("tentativas"),
					rs.getString("erro")))
			.list();
	}

	void apagarCorpos() {
		banco.sql("update pagamento_aviso set corpo = null where corpo is not null and recebido_em < :antes")
			.param("antes", data(clock.instant().minus(GUARDA_DO_CORPO)))
			.update();
	}

}
