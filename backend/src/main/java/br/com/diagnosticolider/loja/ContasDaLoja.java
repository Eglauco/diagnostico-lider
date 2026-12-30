package br.com.diagnosticolider.loja;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * O que a Store lê e grava fora das próprias tabelas: os pontos de cada conta (a origem dos créditos), a
 * conta do portal (nome, e-mail, a meta e a trava da troca), os pedidos de "Avise-me" e
 * as somas do painel. Consultas nativas: as tabelas são do pacote do portal.
 */
@Repository
class ContasDaLoja {

	/** Uma conquista do ranking, como a Store lê (o extrato agrupa as aulas do dia). */
	record Ponto(String tipo, int pontos, Instant ganhoEm, String titulo, String detalhe) {
	}

	/** teste: a conta dos revisores das lojas ou da demonstração (V64). */
	record Conta(Long id, String nome, String email, boolean ativa, boolean teste) {
	}

	/**
	 * Uma linha da lista de créditos do painel. dosPontos: os créditos dos pontos (10 pontos, 1 crédito);
	 * movimentos: a soma de todos os movimentos (boas-vindas, ajustes, trocas e devoluções); trocados: o que
	 * saiu em trocas (as devoluções descontadas).
	 */
	record Saldos(Long contaId, String nome, String email, int dosPontos, int movimentos, int trocados) {

		int saldo() {
			return dosPontos + movimentos;
		}

		/** Tudo o que entrou: os pontos, as boas-vindas e os ajustes. Assim o saldo é sempre ganhos − trocados. */
		int ganhos() {
			return dosPontos + movimentos + trocados;
		}

	}

	@PersistenceContext
	private EntityManager em;

	int somaDosPontos(Long conta) {
		Object r = em.createNativeQuery("select coalesce(sum(pontos), 0) from portal_ponto where conta_id = :c")
			.setParameter("c", conta)
			.getSingleResult();
		return ((Number) r).intValue();
	}

	@SuppressWarnings("unchecked")
	List<Ponto> pontos(Long conta) {
		List<Object[]> linhas = em.createNativeQuery("""
				select tipo, pontos, ganho_em, titulo, detalhe from portal_ponto
				where conta_id = :c order by ganho_em, id
				""").setParameter("c", conta).getResultList();
		return linhas.stream()
			.map(r -> new Ponto((String) r[0], ((Number) r[1]).intValue(), instante(r[2]), (String) r[3], (String) r[4]))
			.toList();
	}

	/** Trava a conta até o fim da transação: duas trocas da mesma pessoa não gastam o mesmo saldo. */
	void travar(Long conta) {
		em.createNativeQuery("select id from portal_conta where id = :c for update").setParameter("c", conta).getResultList();
	}

	@SuppressWarnings("unchecked")
	Optional<Conta> conta(Long id) {
		List<Object[]> linhas = em.createNativeQuery("select id, nome, email, ativa, teste from portal_conta where id = :c")
			.setParameter("c", id)
			.getResultList();
		return linhas.stream().findFirst().map(r -> new Conta(((Number) r[0]).longValue(), (String) r[1], (String) r[2], (Boolean) r[3],
			(Boolean) r[4]));
	}

	@SuppressWarnings("unchecked")
	Map<Long, Conta> contas(Collection<Long> ids) {
		Map<Long, Conta> mapa = new HashMap<>();
		if (ids.isEmpty()) {
			return mapa;
		}
		List<Object[]> linhas = em.createNativeQuery("select id, nome, email, ativa, teste from portal_conta where id in (:ids)")
			.setParameter("ids", ids)
			.getResultList();
		linhas.forEach(r -> mapa.put(((Number) r[0]).longValue(),
				new Conta(((Number) r[0]).longValue(), (String) r[1], (String) r[2], (Boolean) r[3], (Boolean) r[4])));
		return mapa;
	}

	@SuppressWarnings("unchecked")
	Optional<Long> contaDoEmail(String email) {
		List<Object> linhas = em.createNativeQuery("select id from portal_conta where lower(email) = lower(:e)")
			.setParameter("e", email)
			.getResultList();
		return linhas.stream().findFirst().map(r -> ((Number) r).longValue());
	}

	/** As contas de vários e-mails (em minúsculas), para o painel ligar cada líder à conta. */
	@SuppressWarnings("unchecked")
	Map<String, Long> contasDosEmails(Collection<String> emails) {
		Map<String, Long> mapa = new HashMap<>();
		if (emails.isEmpty()) {
			return mapa;
		}
		List<Object[]> linhas = em.createNativeQuery("select lower(email), id from portal_conta where lower(email) in (:e)")
			.setParameter("e", emails.stream().map(String::toLowerCase).toList())
			.getResultList();
		linhas.forEach(r -> mapa.put((String) r[0], ((Number) r[1]).longValue()));
		return mapa;
	}

	/** O e-mail é de alguém da equipe do painel. */
	boolean daEquipe(String email) {
		Object r = em.createNativeQuery("select count(*) from usuario where lower(email) = lower(:e)")
			.setParameter("e", email)
			.getSingleResult();
		return ((Number) r).longValue() > 0;
	}

	@SuppressWarnings("unchecked")
	Long meta(Long conta) {
		List<Object> linhas = em.createNativeQuery("select loja_meta_item_id from portal_conta where id = :c")
			.setParameter("c", conta)
			.getResultList();
		return linhas.isEmpty() || linhas.getFirst() == null ? null : ((Number) linhas.getFirst()).longValue();
	}

	void mudarMeta(Long conta, Long item) {
		em.createNativeQuery("update portal_conta set loja_meta_item_id = :i where id = :c")
			.setParameter("i", item)
			.setParameter("c", conta)
			.executeUpdate();
	}

	/** A meta some de quem trocou o item (a troca alcançou a meta). */
	void cumprirMeta(Long conta, Long item) {
		em.createNativeQuery("update portal_conta set loja_meta_item_id = null where id = :c and loja_meta_item_id = :i")
			.setParameter("i", item)
			.setParameter("c", conta)
			.executeUpdate();
	}

	@SuppressWarnings("unchecked")
	Set<Long> avisos(Long conta) {
		List<Object> linhas = em.createNativeQuery("select item_id from loja_aviso where conta_id = :c")
			.setParameter("c", conta)
			.getResultList();
		Set<Long> ids = new HashSet<>();
		linhas.forEach(r -> ids.add(((Number) r).longValue()));
		return ids;
	}

	void pedirAviso(Long conta, Long item, Instant agora) {
		em.createNativeQuery("""
				insert into loja_aviso (conta_id, item_id, criado_em) values (:c, :i, :a)
				on conflict do nothing
				""").setParameter("c", conta).setParameter("i", item).setParameter("a", agora).executeUpdate();
	}

	void tirarAviso(Long conta, Long item) {
		em.createNativeQuery("delete from loja_aviso where conta_id = :c and item_id = :i")
			.setParameter("c", conta)
			.setParameter("i", item)
			.executeUpdate();
	}

	/** Quem pediu "Avise-me" do item; o pedido sai da lista (o aviso já vai para o sino). */
	@SuppressWarnings("unchecked")
	List<Long> esvaziarAvisos(Long item) {
		List<Object> linhas = em.createNativeQuery("delete from loja_aviso where item_id = :i returning conta_id")
			.setParameter("i", item)
			.getResultList();
		return linhas.stream().map(r -> ((Number) r).longValue()).toList();
	}

	/** Quem pediu "Avise-me" do item, sem tirar ninguém da lista (abriu só uma vaga, e quase todos vão continuar esperando). */
	@SuppressWarnings("unchecked")
	List<Long> quemPediuAviso(Long item) {
		List<Object> linhas = em.createNativeQuery("select conta_id from loja_aviso where item_id = :i order by criado_em")
			.setParameter("i", item)
			.getResultList();
		return linhas.stream().map(r -> ((Number) r).longValue()).toList();
	}

	/** Quantas pessoas pediram "Avise-me" de cada item (para o painel). teste: só as contas de teste. */
	@SuppressWarnings("unchecked")
	Map<Long, Integer> avisosPorItem(boolean teste) {
		List<Object[]> linhas = em.createNativeQuery("""
				select a.item_id, count(*) from loja_aviso a join portal_conta c on c.id = a.conta_id and c.teste = :teste group by a.item_id
				""").setParameter("teste", teste).getResultList();
		Map<Long, Integer> mapa = new HashMap<>();
		linhas.forEach(r -> mapa.put(((Number) r[0]).longValue(), ((Number) r[1]).intValue()));
		return mapa;
	}

	/**
	 * Os saldos de todas as contas que têm pontos ou movimentos (a lista de créditos do painel), dos maiores
	 * para os menores. busca: parte do nome ou do e-mail (vazia: todas). teste: só as contas de teste.
	 */
	@SuppressWarnings("unchecked")
	List<Saldos> saldos(String busca, int porCredito, int limite, boolean teste) {
		List<Object[]> linhas = em.createNativeQuery("""
				select c.id, c.nome, c.email,
				       coalesce(p.pontos, 0) / :porCredito as ganhos,
				       coalesce(m.valor, 0) as movimentos,
				       coalesce(t.trocados, 0) as trocados
				from portal_conta c
				left join (select conta_id, sum(pontos) as pontos from portal_ponto group by conta_id) p on p.conta_id = c.id
				left join (select conta_id, sum(valor) as valor from loja_movimento group by conta_id) m on m.conta_id = c.id
				left join (select conta_id, -sum(valor) as trocados from loja_movimento where tipo in ('TROCA', 'DEVOLUCAO')
				           group by conta_id) t on t.conta_id = c.id
				where c.teste = :teste and (p.conta_id is not null or m.conta_id is not null)
				  and (:busca = '' or lower(c.nome) like :padrao or lower(c.email) like :padrao)
				order by coalesce(p.pontos, 0) / :porCredito + coalesce(m.valor, 0) desc, c.nome
				limit :limite
				""")
			.setParameter("porCredito", porCredito)
			.setParameter("teste", teste)
			.setParameter("busca", busca)
			.setParameter("padrao", "%" + busca.toLowerCase() + "%")
			.setParameter("limite", limite)
			.getResultList();
		return linhas.stream()
			.map(r -> new Saldos(((Number) r[0]).longValue(), (String) r[1], (String) r[2], ((Number) r[3]).intValue(),
					((Number) r[4]).intValue(), ((Number) r[5]).intValue()))
			.toList();
	}

	/** Os saldos de algumas contas, pelo id da conta. */
	@SuppressWarnings("unchecked")
	Map<Long, Saldos> saldosDasContas(Collection<Long> contas, int porCredito) {
		Map<Long, Saldos> mapa = new HashMap<>();
		if (contas.isEmpty()) {
			return mapa;
		}
		List<Object[]> linhas = em.createNativeQuery("""
				select c.id, c.nome, c.email,
				       coalesce(p.pontos, 0) / :porCredito as ganhos,
				       coalesce(m.valor, 0) as movimentos,
				       coalesce(t.trocados, 0) as trocados
				from portal_conta c
				left join (select conta_id, sum(pontos) as pontos from portal_ponto where conta_id in (:c) group by conta_id) p
				       on p.conta_id = c.id
				left join (select conta_id, sum(valor) as valor from loja_movimento where conta_id in (:c) group by conta_id) m
				       on m.conta_id = c.id
				left join (select conta_id, -sum(valor) as trocados from loja_movimento
				           where conta_id in (:c) and tipo in ('TROCA', 'DEVOLUCAO') group by conta_id) t on t.conta_id = c.id
				where c.id in (:c)
				""").setParameter("porCredito", porCredito).setParameter("c", contas).getResultList();
		linhas.forEach(r -> mapa.put(((Number) r[0]).longValue(), new Saldos(((Number) r[0]).longValue(), (String) r[1], (String) r[2],
				((Number) r[3]).intValue(), ((Number) r[4]).intValue(), ((Number) r[5]).intValue())));
		return mapa;
	}

	/** Os pontos de cada conta por tipo num período. Cada linha: conta_id, tipo, pontos. */
	@SuppressWarnings("unchecked")
	Map<Long, Map<String, Integer>> pontosPorTipo(Collection<Long> contas, Instant inicio, Instant fim) {
		Map<Long, Map<String, Integer>> mapa = new HashMap<>();
		if (contas.isEmpty()) {
			return mapa;
		}
		List<Object[]> linhas = em.createNativeQuery("""
				select conta_id, tipo, sum(pontos) from portal_ponto
				where conta_id in (:c) and ganho_em >= :i and ganho_em < :f
				group by conta_id, tipo
				""").setParameter("c", contas).setParameter("i", inicio).setParameter("f", fim).getResultList();
		linhas.forEach(r -> mapa.computeIfAbsent(((Number) r[0]).longValue(), k -> new HashMap<>())
			.put((String) r[1], ((Number) r[2]).intValue()));
		return mapa;
	}

	/** Os pontos de cada mês da conta (em Brasília). Cada linha: o mês (aaaa-mm) e os pontos. */
	@SuppressWarnings("unchecked")
	Map<String, Integer> pontosPorMes(Long conta) {
		List<Object[]> linhas = em.createNativeQuery("""
				select to_char(ganho_em at time zone 'America/Sao_Paulo', 'YYYY-MM'), sum(pontos) from portal_ponto
				where conta_id = :c group by 1 order by 1
				""").setParameter("c", conta).getResultList();
		Map<String, Integer> mapa = new java.util.LinkedHashMap<>();
		linhas.forEach(r -> mapa.put((String) r[0], ((Number) r[1]).intValue()));
		return mapa;
	}

	private static Instant instante(Object valor) {
		return switch (valor) {
			case Instant i -> i;
			case OffsetDateTime o -> o.toInstant();
			case java.sql.Timestamp t -> t.toInstant();
			default -> throw new IllegalStateException("Data inesperada: " + valor);
		};
	}

}
