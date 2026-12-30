package br.com.diagnosticolider.planos;

import static br.com.diagnosticolider.planos.BancoDasAssinaturas.data;
import static br.com.diagnosticolider.planos.BancoDasAssinaturas.quando;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * O que só a equipe resolve nos planos, e que ela ainda não soube por e-mail ({@link AvisosAEquipe}). O painel mostra os mesmos casos enquanto eles não se
 * resolvem ({@link PlanosDoPainel}).
 */
@Component
class CasosDaEquipe {

	/** Uma devolução que o provedor aceitou costuma terminar em minutos. Depois disto, algo aconteceu lá. */
	private static final Duration PARA_TERMINAR = Duration.ofDays(5);

	/** Do mais urgente para o menos. */
	enum Tipo {
		/** A pessoa contestou a cobrança no banco, e a empresa tem um prazo para responder. */
		CONTESTACAO,
		/** O provedor não aceita devolver. */
		DEVOLUCAO,
		/** O provedor aceitou devolver, e o dinheiro não voltou. */
		DEVOLUCAO_PARADA,
		/** O provedor não aceita parar de cobrar. */
		CANCELAMENTO,
		/** Um aviso dele que não deu certo aqui. */
		AVISO
	}

	/**
	 * @param id o que se marca depois de contar: a cobrança, a assinatura ou o aviso
	 * @param assinatura nula: é um aviso
	 * @param conta nula: a pessoa excluiu a conta, ou é um aviso
	 * @param centavos o valor da cobrança ou, num pedido, o da assinatura
	 * @param quando até quando se responde a uma contestação (nulo: o provedor não diz). Nos outros, desde quando
	 * @param resposta o que deu errado na última vez
	 */
	record Caso(Tipo tipo, long id, Long assinatura, Long conta, boolean teste, String provedor, int centavos, Instant quando, String resposta) {
	}

	private final JdbcClient banco;

	CasosDaEquipe(JdbcClient banco) {
		this.banco = banco;
	}

	/** Os que ainda não foram contados, do mais urgente para o menos. Os de uma conta de teste, no fim. */
	List<Caso> novos(Instant agora) {
		return banco.sql("""
				select 'CONTESTACAO' as tipo, c.id, a.id as assinatura, a.conta_id, a.teste, a.provedor, c.centavos, c.responder_ate as quando, null as resposta
				  from assinatura_cobranca c join assinatura a on a.id = c.assinatura_id
				 where c.estado = 'CONTESTADA' and c.equipe_avisada_em is null
				union all
				select case when d.devolver then 'DEVOLUCAO' else 'CANCELAMENTO' end, a.id, a.id, a.conta_id, a.teste, a.provedor, a.centavos, d.criada_em, d.erro
				  from assinatura_a_desfazer d join assinatura a on a.id = d.assinatura_id
				 where d.tentativas >= :parado and d.equipe_avisada_em is null
				union all
				select 'DEVOLUCAO_PARADA', a.id, a.id, a.conta_id, a.teste, a.provedor, a.centavos, a.a_devolver_desde, null
				  from assinatura a
				 where a.a_devolver_desde < :terminaria and (a.equipe_avisada_em is null or a.equipe_avisada_em < a.a_devolver_desde)
				   and not exists (select 1 from assinatura_a_desfazer d where d.assinatura_id = a.id)
				union all
				select 'AVISO', v.id, null, null, false, v.provedor, 0, v.recebido_em, v.erro
				  from pagamento_aviso v
				 where v.processado_em is null and (v.tentar_em is null or v.tentativas >= :parado) and v.equipe_avisada_em is null
				 limit 100
				""")
			.param("parado", AcompanhamentoDasAssinaturas.PARADO)
			.param("terminaria", data(agora.minus(PARA_TERMINAR)))
			.query((rs, n) -> new Caso(Tipo.valueOf(rs.getString("tipo")), rs.getLong("id"), rs.getObject("assinatura", Long.class), rs.getObject("conta_id", Long.class),
					rs.getBoolean("teste"), rs.getString("provedor"), rs.getInt("centavos"), quando(rs, "quando"), rs.getString("resposta")))
			.list()
			.stream()
			.sorted(Comparator.comparing(Caso::teste)
				.thenComparing(Caso::tipo)
				.thenComparing(Caso::quando, Comparator.nullsLast(Comparator.naturalOrder())))
			.toList();
	}

	/** A equipe já soube destes. Um pedido que se resolve sai da lista dele, e o problema seguinte é outra linha. */
	@Transactional
	void contados(List<Caso> casos, Instant agora) {
		marcar("assinatura_cobranca", "id", casos, Set.of(Tipo.CONTESTACAO), agora);
		marcar("assinatura_a_desfazer", "assinatura_id", casos, Set.of(Tipo.DEVOLUCAO, Tipo.CANCELAMENTO), agora);
		marcar("assinatura", "id", casos, Set.of(Tipo.DEVOLUCAO_PARADA), agora);
		marcar("pagamento_aviso", "id", casos, Set.of(Tipo.AVISO), agora);
	}

	private void marcar(String tabela, String chave, List<Caso> casos, Set<Tipo> quais, Instant agora) {
		List<Long> ids = casos.stream().filter(c -> quais.contains(c.tipo())).map(Caso::id).toList();
		if (!ids.isEmpty()) {
			banco.sql("update " + tabela + " set equipe_avisada_em = :agora where " + chave + " in (:ids)").param("agora", data(agora)).param("ids", ids).update();
		}
	}

}
