package br.com.diagnosticolider.planos;

import static br.com.diagnosticolider.planos.BancoDasAssinaturas.cortar;
import static br.com.diagnosticolider.planos.BancoDasAssinaturas.data;
import static br.com.diagnosticolider.planos.BancoDasAssinaturas.quando;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import br.com.diagnosticolider.pagamentos.Periodo;

/** Os planos, os preços, as cortesias, o interesse e as chaves gerais no banco. */
@Repository
class BancoDosPlanos {

	/** beneficios: na ordem da tela. abreExclusivos: o plano pago; hoje, um só. */
	record Plano(long id, String codigo, String nome, String frase, List<String> beneficios, boolean abreExclusivos, Instant atualizadoEm,
			String atualizadoPor) {
	}

	record Preco(long id, long planoId, Periodo periodo, int centavos, Instant criadoEm, String criadoPor) {
	}

	/**
	 * @param exclusivosValem desligada, ninguém é barrado e nenhuma tela fala de plano
	 * @param vendasAbertas dá para assinar, se houver um provedor
	 * @param diasDeTolerancia quanto tempo o acesso continua depois de uma renovação que não passou
	 */
	record Chaves(boolean exclusivosValem, boolean vendasAbertas, int diasDeTolerancia, Instant alteradaEm, String alteradaPor) {
	}

	/** O acesso que a equipe deu. ate: nula, sem prazo. */
	record Cortesia(long id, long contaId, String motivo, Instant desde, Instant ate, String dadaPor, Instant encerradaEm, String encerradaPor,
			Instant lembradaEm) {

		boolean vale(Instant agora) {
			return encerradaEm == null && (ate == null || ate.isAfter(agora));
		}

	}

	private final JdbcClient banco;

	BancoDosPlanos(JdbcClient banco) {
		this.banco = banco;
	}

	// ------------------------------------------------------------------ os planos e os preços

	List<Plano> planos() {
		return banco.sql("select * from plano order by posicao, id").query(BancoDosPlanos::plano).list();
	}

	/** O plano que abre os exclusivos. */
	Plano pago() {
		return banco.sql("select * from plano where abre_exclusivos order by posicao limit 1").query(BancoDosPlanos::plano).single();
	}

	Plano gratuito() {
		return banco.sql("select * from plano where not abre_exclusivos order by posicao limit 1").query(BancoDosPlanos::plano).single();
	}

	Optional<Plano> plano(String codigo) {
		return banco.sql("select * from plano where codigo = :codigo").param("codigo", codigo).query(BancoDosPlanos::plano).optional();
	}

	void salvar(long plano, String nome, String frase, List<String> beneficios, String quem, Instant agora) {
		banco.sql("update plano set nome = :nome, frase = :frase, beneficios = :beneficios, atualizado_em = :agora, atualizado_por = :quem where id = :id")
			.param("nome", nome)
			.param("frase", frase)
			.param("beneficios", String.join("\n", beneficios))
			.param("agora", data(agora))
			.param("quem", cortar(quem, 120))
			.param("id", plano)
			.update();
	}

	/** Os preços de hoje, o mensal primeiro. */
	List<Preco> precos(long plano) {
		return banco.sql("select * from plano_preco where plano_id = :plano and saiu_em is null order by periodo desc")
			.param("plano", plano)
			.query(BancoDosPlanos::preco)
			.list();
	}

	/** Um preço que ainda se vende. */
	Optional<Preco> precoAVenda(long id) {
		return banco.sql("select * from plano_preco where id = :id and saiu_em is null").param("id", id).query(BancoDosPlanos::preco).optional();
	}

	/** O novo entra no lugar do que havia no mesmo período. Quem já assina continua no preço que aceitou. */
	long mudarPreco(long plano, Periodo periodo, int centavos, String quem, Instant agora) {
		tirarPreco(plano, periodo, agora);
		return banco.sql("""
				insert into plano_preco (plano_id, periodo, centavos, criado_em, criado_por) values (:plano, :periodo, :centavos, :agora, :quem)
				returning id
				""")
			.param("plano", plano)
			.param("periodo", periodo.name())
			.param("centavos", centavos)
			.param("agora", data(agora))
			.param("quem", cortar(quem, 120))
			.query(Long.class)
			.single();
	}

	boolean tirarPreco(long plano, Periodo periodo, Instant agora) {
		return banco.sql("update plano_preco set saiu_em = :agora where plano_id = :plano and periodo = :periodo and saiu_em is null")
			.param("agora", data(agora))
			.param("plano", plano)
			.param("periodo", periodo.name())
			.update() > 0;
	}

	/** O código deste preço no provedor (vazio: a equipe não preencheu, ou o provedor não pede). */
	Optional<String> precoNoProvedor(long preco, String provedor) {
		return banco.sql("select referencia from plano_preco_no_provedor where preco_id = :preco and provedor = :provedor")
			.param("preco", preco)
			.param("provedor", provedor)
			.query(String.class)
			.optional();
	}

	private static Plano plano(ResultSet rs, int n) throws SQLException {
		return new Plano(rs.getLong("id"), rs.getString("codigo"), rs.getString("nome"), rs.getString("frase"),
				rs.getString("beneficios").lines().map(String::strip).filter(l -> !l.isEmpty()).toList(), rs.getBoolean("abre_exclusivos"),
				quando(rs, "atualizado_em"), rs.getString("atualizado_por"));
	}

	private static Preco preco(ResultSet rs, int n) throws SQLException {
		return new Preco(rs.getLong("id"), rs.getLong("plano_id"), Periodo.valueOf(rs.getString("periodo")), rs.getInt("centavos"), quando(rs, "criado_em"),
				rs.getString("criado_por"));
	}

	// ------------------------------------------------------------------ as chaves gerais

	Chaves chaves() {
		return banco.sql("select * from plano_configuracao where id = 1")
			.query((rs, n) -> new Chaves(rs.getBoolean("exclusivos_valem"), rs.getBoolean("vendas_abertas"), rs.getInt("dias_de_tolerancia"),
					quando(rs, "alterada_em"), rs.getString("alterada_por")))
			.single();
	}

	void salvar(boolean exclusivosValem, boolean vendasAbertas, int diasDeTolerancia, String quem, Instant agora) {
		banco.sql("""
				update plano_configuracao set exclusivos_valem = :valem, vendas_abertas = :vendas, dias_de_tolerancia = :dias, alterada_em = :agora,
				       alterada_por = :quem,
				       exclusivos_desde = case when not :valem then null when exclusivos_valem then exclusivos_desde else :agora end
				 where id = 1
				""")
			.param("valem", exclusivosValem)
			.param("vendas", vendasAbertas)
			.param("dias", diasDeTolerancia)
			.param("agora", data(agora))
			.param("quem", cortar(quem, 120))
			.update();
	}

	// ------------------------------------------------------------------ as cortesias

	/** A que não foi encerrada (pode já ter vencido). */
	Optional<Cortesia> cortesia(long conta) {
		return banco.sql("select * from plano_cortesia where conta_id = :conta and encerrada_em is null")
			.param("conta", conta)
			.query(BancoDosPlanos::cortesia)
			.optional();
	}

	Optional<Cortesia> cortesiaDoId(long id) {
		return banco.sql("select * from plano_cortesia where id = :id").param("id", id).query(BancoDosPlanos::cortesia).optional();
	}

	/** Dá o acesso; a cortesia que a pessoa já tinha sai do lugar. Devolve o número da nova. */
	long darCortesia(long conta, long plano, String motivo, Instant ate, Long usuario, String quem, Instant agora) {
		banco.sql("update plano_cortesia set encerrada_em = :agora, encerrada_por = :quem where conta_id = :conta and encerrada_em is null")
			.param("agora", data(agora))
			.param("quem", cortar(quem, 120))
			.param("conta", conta)
			.update();
		return banco.sql("""
				insert into plano_cortesia (conta_id, plano_id, motivo, desde, ate, dada_por_id, dada_por)
				values (:conta, :plano, :motivo, :agora, :ate, :usuario, :quem)
				returning id
				""")
			.param("conta", conta)
			.param("plano", plano)
			.param("motivo", motivo)
			.param("agora", data(agora))
			.param("ate", data(ate), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("usuario", usuario, Types.BIGINT)
			.param("quem", cortar(quem, 120))
			.query(Long.class)
			.single();
	}

	boolean encerrarCortesia(long id, String quem, Instant agora) {
		return banco.sql("update plano_cortesia set encerrada_em = :agora, encerrada_por = :quem where id = :id and encerrada_em is null")
			.param("agora", data(agora))
			.param("quem", cortar(quem, 120))
			.param("id", id)
			.update() > 0;
	}

	/** As que acabam até lá e de que a pessoa ainda não foi lembrada. */
	List<Cortesia> cortesiasQueAcabam(Instant agora, Instant ate) {
		return banco.sql("""
				select * from plano_cortesia where encerrada_em is null and lembrada_em is null and ate > :agora and ate <= :ate order by ate
				""").param("agora", data(agora)).param("ate", data(ate)).query(BancoDosPlanos::cortesia).list();
	}

	void lembrada(long cortesia, Instant agora) {
		banco.sql("update plano_cortesia set lembrada_em = :agora where id = :id").param("agora", data(agora)).param("id", cortesia).update();
	}

	private static Cortesia cortesia(ResultSet rs, int n) throws SQLException {
		return new Cortesia(rs.getLong("id"), rs.getLong("conta_id"), rs.getString("motivo"), quando(rs, "desde"), quando(rs, "ate"), rs.getString("dada_por"),
				quando(rs, "encerrada_em"), rs.getString("encerrada_por"), quando(rs, "lembrada_em"));
	}

	// ------------------------------------------------------------------ o interesse

	/** A pessoa pediu para saber quando der para assinar. */
	void querSaber(long conta, String conteudo, Instant agora) {
		banco.sql("""
				insert into plano_interesse (conta_id, conteudo, desde) values (:conta, :conteudo, :agora)
				on conflict (conta_id) do update set avisada_em = null
				""").param("conta", conta).param("conteudo", cortar(conteudo, 120), Types.VARCHAR).param("agora", data(agora)).update();
	}

	void naoQuerSaber(long conta) {
		banco.sql("delete from plano_interesse where conta_id = :conta").param("conta", conta).update();
	}

	boolean querSaber(long conta) {
		return banco.sql("select exists(select 1 from plano_interesse where conta_id = :conta and avisada_em is null)")
			.param("conta", conta)
			.query(Boolean.class)
			.single();
	}

	/** Quem espera o aviso, para avisar de uma vez quando as vendas abrem. */
	List<Long> esperandoAviso(int quantas) {
		return banco.sql("""
				select i.conta_id from plano_interesse i join portal_conta c on c.id = i.conta_id
				 where i.avisada_em is null and c.ativa order by i.desde limit :quantas
				""")
			.param("quantas", quantas)
			.query(Long.class)
			.list();
	}

	void avisadas(Collection<Long> contas, Instant agora) {
		if (!contas.isEmpty()) {
			banco.sql("update plano_interesse set avisada_em = :agora where conta_id in (:contas)").param("agora", data(agora)).param("contas", contas).update();
		}
	}

	/** Tentou abrir um exclusivo sem o plano. */
	void procurou(long conta, String conteudo, Instant agora) {
		banco.sql("""
				insert into exclusivo_procurado (conta_id, conteudo, vezes, primeira_em, ultima_em)
				select :conta, c.slug, 1, :agora, :agora from conteudo c where c.slug = :conteudo and c.exclusivo
				on conflict (conta_id, conteudo) do update set vezes = least(exclusivo_procurado.vezes + 1, 1000), ultima_em = excluded.ultima_em
				""").param("conta", conta).param("conteudo", conteudo).param("agora", data(agora)).update();
	}

	/** O último exclusivo que ela tentou abrir sem o plano, desse instante para cá (nulo: nenhum). */
	String procurouDesde(long conta, Instant desde) {
		return banco.sql("""
				select p.conteudo
				  from exclusivo_procurado p join conteudo c on c.slug = p.conteudo and c.exclusivo and c.estado = 'PUBLICADO'
				 where p.conta_id = :conta and p.ultima_em >= :desde
				 order by p.ultima_em desc limit 1
				""").param("conta", conta).param("desde", data(desde)).query(String.class).optional().orElse(null);
	}

}
