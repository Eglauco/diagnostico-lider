package br.com.diagnosticolider.planos;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.planos.Assinatura.Aceite;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Quem;

/**
 * As assinaturas, as cobranças e o histórico no banco. Quem vai mudar uma assinatura trava a linha ({@link #travar}), dá os passos e grava
 * ({@link #salvar}), na mesma transação.
 */
@Repository
class BancoDasAssinaturas {

	/** Uma cobrança como fica guardada. */
	record Cobranca(long id, long assinaturaId, String referencia, int centavos, CobrancaNoProvedor.Situacao estado, String pagamento, Instant venceEm,
			Instant pagaEm, Instant devolvidaEm, String recibo, Instant criadaEm) {

		/** O dia em que ela venceria, quando foi paga antes dele (nulo: paga no dia, ou ainda não paga). */
		Instant venceria() {
			return venceEm != null && pagaEm != null && venceEm.isAfter(pagaEm.plus(Duration.ofDays(1))) ? venceEm : null;
		}

	}

	/** Uma linha do histórico. */
	record Evento(long id, String tipo, Quem quem, String nome, String texto, Instant em) {
	}

	/** Algo que falta pedir ao provedor. */
	record ADesfazer(long assinaturaId, boolean devolver, Instant pedidoEm, int tentativas) {
	}

	private final JdbcClient banco;

	BancoDasAssinaturas(JdbcClient banco) {
		this.banco = banco;
	}

	// ------------------------------------------------------------------ a assinatura

	void abrir(Assinatura a) {
		a.id = banco.sql("""
				insert into assinatura (codigo, conta_id, teste, plano_id, preco_id, centavos, periodo, provedor, cliente_ref, estado, veio_de, termos, aceite,
				       aceite_ip, aceite_navegador, criada_em)
				values (:codigo, :conta, :teste, :plano, :preco, :centavos, :periodo, :provedor, :cliente, :estado, :veioDe, :termos, :aceite,
				       :ip, :navegador, :criada)
				returning id
				""")
			.param("codigo", a.codigo)
			.param("conta", a.contaId)
			.param("teste", a.teste)
			.param("plano", a.planoId)
			.param("preco", a.precoId)
			.param("centavos", a.centavos)
			.param("periodo", a.periodo.name())
			.param("provedor", a.provedor)
			.param("cliente", a.clienteRef)
			.param("estado", a.estado.name())
			.param("veioDe", a.veioDe)
			.param("termos", a.aceite.termos())
			.param("aceite", a.aceite.frase())
			.param("ip", a.aceite.ip())
			.param("navegador", cortar(a.aceite.navegador(), 300))
			.param("criada", data(a.criadaEm))
			.query(Long.class)
			.single();
	}

	/** Grava tudo o que os passos mudaram. A linha precisa estar travada por esta transação. */
	void salvar(Assinatura a) {
		banco.sql("""
				update assinatura set conta_id = :conta, teste = :teste, centavos = :centavos, cliente_ref = :cliente, assinatura_ref = :assinatura, checkout_ref = :checkout, checkout_url = :url, estado = :estado,
				       pagamento = :pagamento, comecou_em = :comecou, vale_ate = :valeAte, atrasada_desde = :atrasada, cancelada_em = :cancelada,
				       cancelada_por = :por, motivo = :motivo, encerrada_em = :encerrada, desfeita = :desfeita, a_devolver_desde = :devolver,
				       conferida_em = :conferida, lembrada_em = :lembrada
				 where id = :id
				""")
			.param("conta", a.contaId, Types.BIGINT)
			.param("teste", a.teste)
			.param("centavos", a.centavos)
			.param("cliente", a.clienteRef)
			.param("assinatura", a.assinaturaRef)
			.param("checkout", a.checkoutRef)
			.param("url", a.checkoutUrl)
			.param("estado", a.estado.name())
			.param("pagamento", a.pagamento)
			.param("comecou", data(a.comecouEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("valeAte", data(a.valeAte), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("atrasada", data(a.atrasadaDesde), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("cancelada", data(a.canceladaEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("por", a.canceladaPor == null ? null : a.canceladaPor.name())
			.param("motivo", cortar(a.motivo, 300))
			.param("encerrada", data(a.encerradaEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("desfeita", a.desfeita)
			.param("devolver", data(a.aDevolverDesde), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("conferida", data(a.conferidaEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("lembrada", data(a.lembradaEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("id", a.id)
			.update();
	}

	Optional<Assinatura> doId(long id) {
		return banco.sql("select * from assinatura where id = :id").param("id", id).query(BancoDasAssinaturas::ler).optional();
	}

	Optional<Assinatura> doCodigo(UUID codigo) {
		return banco.sql("select * from assinatura where codigo = :codigo").param("codigo", codigo).query(BancoDasAssinaturas::ler).optional();
	}

	Optional<Assinatura> doProvedor(String provedor, String assinatura) {
		return banco.sql("select * from assinatura where provedor = :provedor and (assinatura_ref = :ref or checkout_ref = :ref) order by id desc limit 1")
			.param("provedor", provedor)
			.param("ref", assinatura)
			.query(BancoDasAssinaturas::ler)
			.optional();
	}

	/** As outras que ainda guardam o código desta no provedor, já travadas. */
	List<Assinatura> comOMesmoCodigo(Assinatura a) {
		return a.assinaturaRef == null ? List.of()
				: banco.sql("select * from assinatura where provedor = :provedor and assinatura_ref = :ref and id <> :id for update")
					.param("provedor", a.provedor)
					.param("ref", a.assinaturaRef)
					.param("id", a.id)
					.query(BancoDasAssinaturas::ler)
					.list();
	}

	/**
	 * Trava uma assinatura até o fim da transação. A conta vem antes, na mesma ordem de quem a exclui: duas assinaturas da mesma pessoa
	 * esperam uma pela outra.
	 */
	Optional<Assinatura> travar(long id) {
		banco.sql("select c.id from portal_conta c join assinatura a on a.conta_id = c.id where a.id = :id for no key update of c")
			.param("id", id)
			.query(Long.class)
			.optional();
		return banco.sql("select * from assinatura where id = :id for update").param("id", id).query(BancoDasAssinaturas::ler).optional();
	}

	/** A assinatura que vale para a pessoa: a única que pode dar acesso. */
	Optional<Assinatura> valendo(long conta) {
		return banco.sql("select * from assinatura where conta_id = :conta and estado in ('ATIVA', 'ATRASADA', 'SUSPENSA', 'CANCELADA')")
			.param("conta", conta)
			.query(BancoDasAssinaturas::ler)
			.optional();
	}

	/** Paga quando a pessoa já tinha outra valendo. Está no registro: continua sabido depois de o dinheiro voltar. */
	boolean emDobro(long id) {
		return passouPor(id, Assinatura.Passo.EM_DOBRO);
	}

	/** O provedor recusou o pagamento dela numa análise: a página em que ela foi paga pode não aceitar outro cartão. */
	boolean naoAprovada(long id) {
		return passouPor(id, Assinatura.Passo.NAO_APROVOU);
	}

	private boolean passouPor(long id, Assinatura.Passo passo) {
		return banco.sql("select exists (select 1 from assinatura_evento where assinatura_id = :id and tipo = :passo)")
			.param("id", id)
			.param("passo", passo.name())
			.query(Boolean.class)
			.single();
	}

	/** Todas as da pessoa, da mais nova para a mais antiga. */
	List<Assinatura> daConta(long conta) {
		return banco.sql("select * from assinatura where conta_id = :conta order by criada_em desc, id desc")
			.param("conta", conta)
			.query(BancoDasAssinaturas::ler)
			.list();
	}

	/** A equipe fechou esta conta: a pessoa não entra. */
	boolean suspensa(long conta) {
		return banco.sql("select exists (select 1 from portal_conta where id = :conta and not ativa)").param("conta", conta).query(Boolean.class).single();
	}

	/** As que o provedor precisa contar como estão: o período acabou, o pagamento está em atraso ou ainda não saiu. */
	List<Long> paraConferir(Instant agora, Instant conferidaAntesDe, int quantas) {
		return banco.sql("""
				select id from assinatura
				 where (conferida_em is null or conferida_em < :antes)
				   and (estado in ('ATRASADA', 'SUSPENSA') or estado = 'PENDENTE' and (checkout_ref is not null or assinatura_ref is not null)
				        or estado = 'ATIVA' and vale_ate < :agora or a_devolver_desde is not null)
				 order by conferida_em nulls first, id limit :quantas
				""")
			.param("antes", data(conferidaAntesDe))
			.param("agora", data(agora))
			.param("quantas", quantas)
			.query(Long.class)
			.list();
	}

	/** As que valem e as que acabaram depois de acabouDesde, e que o provedor não conta como estão desde conferidaAntesDe. */
	List<Long> semConferir(Instant conferidaAntesDe, Instant acabouDesde) {
		return banco.sql("""
				select id from assinatura
				 where (estado in ('ATIVA', 'ATRASADA', 'SUSPENSA', 'CANCELADA')
				        or estado = 'ENCERRADA' and encerrada_em > :desde and (desfeita or assinatura_ref is not null or checkout_ref is not null))
				   and (conferida_em is null or conferida_em < :antes)
				 order by conferida_em nulls first, id
				""").param("antes", data(conferidaAntesDe)).param("desde", data(acabouDesde)).query(Long.class).list();
	}

	/** As que renovam sozinhas até lá, de que a pessoa ainda não foi lembrada neste período. Uma compra de teste renova em minutos: fica de fora. */
	List<Long> vaoRenovar(Periodo periodo, Instant agora, Instant ate) {
		return banco.sql("""
				select id from assinatura
				 where estado = 'ATIVA' and not teste and periodo = :periodo and vale_ate > :agora and vale_ate <= :ate
				   and (lembrada_em is null or lembrada_em < vale_ate - (:ate::timestamptz - :agora::timestamptz) - interval '1 day')
				 order by vale_ate, id
				""")
			.param("periodo", periodo.name())
			.param("agora", data(agora))
			.param("ate", data(ate))
			.query(Long.class)
			.list();
	}

	/** Trava a conta e devolve a versão dos Termos de uso que ela aceitou: dois toques em "Assinar" esperam um pelo outro. */
	Optional<String> travarConta(long conta) {
		return banco.sql("select coalesce(termos_versao, '') from portal_conta where id = :conta for no key update")
			.param("conta", conta)
			.query(String.class)
			.optional();
	}

	/** As que ainda podem mudar só com o passar do tempo. */
	List<Long> vivas() {
		return banco.sql("select id from assinatura where estado <> 'ENCERRADA' and (estado <> 'ATIVA' or vale_ate < now()) order by id").query(Long.class).list();
	}

	// ------------------------------------------------------------------ as cobranças

	/** Guarda uma cobrança como o provedor a vê. Devolve como ela estava antes (vazio: é nova). */
	Optional<CobrancaNoProvedor.Situacao> guardar(Assinatura a, CobrancaNoProvedor c, Instant agora) {
		Optional<CobrancaNoProvedor.Situacao> antes = banco
			.sql("select estado from assinatura_cobranca where provedor = :provedor and cobranca_ref = :ref for update")
			.param("provedor", a.provedor)
			.param("ref", c.referencia())
			.query(String.class)
			.optional()
			.map(CobrancaNoProvedor.Situacao::valueOf);
		banco.sql("""
				insert into assinatura_cobranca (assinatura_id, provedor, cobranca_ref, centavos, estado, pagamento, vence_em, paga_em, devolvida_em, recibo,
				       responder_ate, criada_em)
				values (:assinatura, :provedor, :ref, :centavos, :estado, :pagamento, :vence, :paga, :devolvida, :recibo, :responder, :agora)
				on conflict (provedor, cobranca_ref) do update set centavos = excluded.centavos, estado = excluded.estado, pagamento = excluded.pagamento,
				       vence_em = excluded.vence_em, paga_em = excluded.paga_em, devolvida_em = excluded.devolvida_em, recibo = excluded.recibo,
				       responder_ate = excluded.responder_ate
				""")
			.param("assinatura", a.id)
			.param("provedor", a.provedor)
			.param("ref", c.referencia())
			.param("centavos", c.centavos())
			.param("estado", c.situacao().name())
			.param("pagamento", cortar(c.pagamento(), 60))
			.param("vence", data(c.venceEm()), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("paga", data(c.pagaEm()), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("devolvida", data(c.devolvidaEm()), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("recibo", c.recibo())
			.param("responder", data(c.responderAte()), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("agora", data(agora))
			.update();
		return antes;
	}

	/** As que a pessoa devia, ou que estavam em análise, e que o provedor não mostra mais: não há o que pagar. */
	void cancelarAsQueSumiram(Assinatura a, List<CobrancaNoProvedor> vieram) {
		List<String> continuam = new ArrayList<>(vieram.stream().map(CobrancaNoProvedor::referencia).toList());
		// Uma lista vazia não é um SQL válido.
		continuam.add("");
		banco.sql("""
				update assinatura_cobranca set estado = 'CANCELADA', recibo = null
				 where assinatura_id = :id and estado in ('ABERTA', 'EM_ANALISE', 'FALHOU') and cobranca_ref not in (:continuam)
				""").param("id", a.id).param("continuam", continuam).update();
	}

	/** Da mais nova para a mais antiga. */
	List<Cobranca> cobrancas(long assinatura) {
		return banco.sql("select * from assinatura_cobranca where assinatura_id = :id order by coalesce(paga_em, vence_em, criada_em) desc, id desc")
			.param("id", assinatura)
			.query((rs, n) -> new Cobranca(rs.getLong("id"), rs.getLong("assinatura_id"), rs.getString("cobranca_ref"), rs.getInt("centavos"),
					CobrancaNoProvedor.Situacao.valueOf(rs.getString("estado")), rs.getString("pagamento"), quando(rs, "vence_em"), quando(rs, "paga_em"),
					quando(rs, "devolvida_em"), rs.getString("recibo"), quando(rs, "criada_em")))
			.list();
	}

	/** Um pagamento desta pessoa está com o provedor, em análise: ela só tem de esperar. */
	boolean temEmAnalise(long conta) {
		return banco.sql("""
				select exists (select 1 from assinatura a join assinatura_cobranca c on c.assinatura_id = a.id
				                where a.conta_id = :conta and a.estado <> 'ENCERRADA' and c.estado = 'EM_ANALISE')
				""").param("conta", conta).query(Boolean.class).single();
	}

	// ------------------------------------------------------------------ o histórico

	/** Anota um passo. Devolve o número da linha, que vira o protocolo da pessoa ({@link FrasesDosPlanos#protocolo}). */
	long anotar(Assinatura a, Mudanca m, Instant agora) {
		return anotar(a, m, null, null, agora);
	}

	long anotar(Assinatura a, Mudanca m, Long usuario, String nome, Instant agora) {
		return banco.sql("""
				insert into assinatura_evento (assinatura_id, tipo, quem, usuario_id, usuario_nome, texto, em)
				values (:assinatura, :tipo, :quem, :usuario, :nome, :texto, :em)
				returning id
				""")
			.param("assinatura", a.id)
			.param("tipo", m.passo().name())
			.param("quem", m.quem().name())
			.param("usuario", usuario, Types.BIGINT)
			.param("nome", cortar(nome, 120))
			.param("texto", cortar(m.texto(), 500))
			.param("em", data(agora))
			.query(Long.class)
			.single();
	}

	/** Do mais novo para o mais antigo. */
	List<Evento> eventos(long assinatura) {
		return banco.sql("select * from assinatura_evento where assinatura_id = :id order by em desc, id desc")
			.param("id", assinatura)
			.query((rs, n) -> new Evento(rs.getLong("id"), rs.getString("tipo"), Quem.valueOf(rs.getString("quem")), rs.getString("usuario_nome"),
					rs.getString("texto"), quando(rs, "em")))
			.list();
	}

	// ------------------------------------------------------------------ o que falta pedir ao provedor

	/** Anota o pedido de parar de cobrar (e de devolver) para depois do commit. Anotar de novo renova a data dele. */
	void desfazerNoProvedor(Assinatura a, boolean devolver, Instant agora) {
		banco.sql("""
				insert into assinatura_a_desfazer (assinatura_id, devolver, criada_em, tentar_em) values (:id, :devolver, :agora, :agora)
				on conflict (assinatura_id) do update set devolver = assinatura_a_desfazer.devolver or excluded.devolver, criada_em = excluded.criada_em,
				       tentar_em = excluded.tentar_em
				""").param("id", a.id).param("devolver", devolver).param("agora", data(agora)).update();
	}

	/**
	 * Toma para si, por uns minutos, os pedidos que já podem sair: a rotina e quem acabou de anotar um não pedem a mesma coisa ao mesmo tempo,
	 * e o que um servidor que caiu não terminou volta sozinho.
	 */
	List<ADesfazer> aDesfazer(Instant agora, int quantas) {
		return banco.sql("""
				update assinatura_a_desfazer set tentar_em = :depois
				 where assinatura_id in (select assinatura_id from assinatura_a_desfazer where tentar_em <= :agora order by tentar_em limit :quantas
				                            for update skip locked)
				returning assinatura_id, devolver, criada_em, tentativas
				""")
			.param("depois", data(agora.plus(Duration.ofMinutes(5))))
			.param("agora", data(agora))
			.param("quantas", quantas)
			.query((rs, n) -> new ADesfazer(rs.getLong("assinatura_id"), rs.getBoolean("devolver"), quando(rs, "criada_em"), rs.getInt("tentativas")))
			.list();
	}

	/** Já pedimos ao provedor que pare de cobrar, e ele ainda não confirmou. */
	boolean vaiDesfazer(long assinatura) {
		return banco.sql("select exists (select 1 from assinatura_a_desfazer where assinatura_id = :id)").param("id", assinatura).query(Boolean.class).single();
	}

	/** O provedor confirmou. O pedido anotado de novo enquanto este saía (a devolução, depois de só parar de cobrar) continua na lista. */
	void desfeita(ADesfazer d) {
		banco.sql("delete from assinatura_a_desfazer where assinatura_id = :id and criada_em = :quando")
			.param("id", d.assinaturaId())
			.param("quando", data(d.pedidoEm()))
			.update();
	}

	void naoDesfez(long assinatura, String erro, Instant tentarEm) {
		banco.sql("update assinatura_a_desfazer set tentativas = tentativas + 1, erro = :erro, tentar_em = :em where assinatura_id = :id")
			.param("erro", cortar(erro, 500))
			.param("em", data(tentarEm))
			.param("id", assinatura)
			.update();
	}

	// ------------------------------------------------------------------ apoio

	static Assinatura ler(ResultSet rs, int n) throws SQLException {
		var a = new Assinatura();
		a.id = rs.getLong("id");
		a.codigo = rs.getObject("codigo", UUID.class);
		a.contaId = rs.getObject("conta_id", Long.class);
		a.teste = rs.getBoolean("teste");
		a.planoId = rs.getLong("plano_id");
		a.precoId = rs.getLong("preco_id");
		a.centavos = rs.getInt("centavos");
		a.periodo = Periodo.valueOf(rs.getString("periodo"));
		a.provedor = rs.getString("provedor");
		a.veioDe = rs.getString("veio_de");
		a.aceite = new Aceite(rs.getString("aceite"), rs.getString("termos"), rs.getString("aceite_ip"), rs.getString("aceite_navegador"));
		a.criadaEm = quando(rs, "criada_em");
		a.clienteRef = rs.getString("cliente_ref");
		a.assinaturaRef = rs.getString("assinatura_ref");
		a.checkoutRef = rs.getString("checkout_ref");
		a.checkoutUrl = rs.getString("checkout_url");
		a.estado = Estado.valueOf(rs.getString("estado"));
		a.pagamento = rs.getString("pagamento");
		a.comecouEm = quando(rs, "comecou_em");
		a.valeAte = quando(rs, "vale_ate");
		a.atrasadaDesde = quando(rs, "atrasada_desde");
		a.canceladaEm = quando(rs, "cancelada_em");
		String por = rs.getString("cancelada_por");
		a.canceladaPor = por == null ? null : Quem.valueOf(por);
		a.motivo = rs.getString("motivo");
		a.encerradaEm = quando(rs, "encerrada_em");
		a.desfeita = rs.getBoolean("desfeita");
		a.aDevolverDesde = quando(rs, "a_devolver_desde");
		a.conferidaEm = quando(rs, "conferida_em");
		a.lembradaEm = quando(rs, "lembrada_em");
		return a;
	}

	static Instant quando(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime d = rs.getObject(coluna, OffsetDateTime.class);
		return d == null ? null : d.toInstant();
	}

	static OffsetDateTime data(Instant i) {
		return i == null ? null : i.atOffset(ZoneOffset.UTC);
	}

	static String cortar(String texto, int maximo) {
		return texto == null || texto.length() <= maximo ? texto : texto.substring(0, maximo - 1) + "…";
	}

}
