package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;

/**
 * Os números dos líderes de uma empresa (ou dos que vieram sem empresa, o grupo 0) na comunidade de todos, num período,
 * para o painel do administrador (de inicio, incluso, a fim, exclusivo). O grupo de cada líder é a empresa de onde veio
 * (comunidade_membro.empresa_id). Só contagens: nenhum texto, nome ou denúncia sai daqui. Contam o que a moderação
 * tirou do ar (a contagem não entrega quem foi denunciado); o que o próprio autor apagou não conta como conversa nem
 * como pergunta.
 */
@Repository
class ConsultasDosNumeros {

	/** O grupo de todos os líderes (o Desenvolvimento do painel): nenhum filtro de empresa. */
	static final long TODOS = -1;

	/** Os membros do grupo: a empresa de onde vieram (0: sem empresa; {@link #TODOS}: todos). */
	private static final String DO_GRUPO = "(:grupo = -1 or coalesce(m.empresa_id, 0) = :grupo)";

	@PersistenceContext
	private EntityManager em;

	/** Quantos líderes do grupo estão na comunidade (os que aceitaram os combinados, com a conta ativa). */
	long lideres(long grupo) {
		return numero(em.createNativeQuery("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where %s and m.aceitou_regras_em is not null and c.ativa
				""".formatted(DO_GRUPO)).setParameter("grupo", grupo));
	}

	/**
	 * Quantos líderes do grupo (os que aceitaram os combinados, com a conta ativa) escreveram, responderam ou reagiram
	 * na comunidade no período.
	 */
	long ativos(long grupo, Instant inicio, Instant fim) {
		return numero(periodo(em.createNativeQuery("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where %s and m.aceitou_regras_em is not null and c.ativa
				  and (exists (select 1 from comunidade_post p
				               where p.autor_id = m.conta_id and p.criado_em >= :inicio and p.criado_em < :fim)
				    or exists (select 1 from comunidade_resposta r
				               where r.autor_id = m.conta_id and r.criado_em >= :inicio and r.criado_em < :fim)
				    or exists (select 1 from comunidade_reacao x
				               where x.conta_id = m.conta_id and x.criado_em >= :inicio and x.criado_em < :fim))
				""".formatted(DO_GRUPO)), grupo, inicio, fim));
	}

	/** As conversas do grupo no período (sem o ritual) e quantas delas falam de um conteúdo: [conversas, sobreConteudos]. */
	long[] conversas(long grupo, Instant inicio, Instant fim) {
		Object[] r = (Object[]) periodo(em.createNativeQuery("""
				select count(*), count(*) filter (where p.conteudo is not null)
				from comunidade_post p join comunidade_membro m on m.conta_id = p.autor_id
				where %s and p.tipo = 'CONVERSA' and p.apagado_em is null
				  and p.criado_em >= :inicio and p.criado_em < :fim
				""".formatted(DO_GRUPO)), grupo, inicio, fim).getSingleResult();
		return new long[] { ((Number) r[0]).longValue(), ((Number) r[1]).longValue() };
	}

	/**
	 * As perguntas ao mentor que os líderes do grupo fizeram no período e quantas delas já têm resposta:
	 * [perguntas, respondidas].
	 */
	long[] perguntas(long grupo, Instant inicio, Instant fim) {
		Object[] r = (Object[]) periodo(em.createNativeQuery("""
				select count(*), count(*) filter (where q.resposta_id is not null)
				from comunidade_pergunta q join comunidade_membro m on m.conta_id = q.conta_id
				where %s and q.apagada_em is null and q.criado_em >= :inicio and q.criado_em < :fim
				""".formatted(DO_GRUPO)), grupo, inicio, fim).getSingleResult();
		return new long[] { ((Number) r[0]).longValue(), ((Number) r[1]).longValue() };
	}

	/**
	 * As conversas do grupo no período sobre cada conteúdo (o endereço), só os que têm pelo menos o mínimo, os mais
	 * conversados primeiro.
	 */
	@SuppressWarnings("unchecked")
	Map<String, Long> conversasPorConteudo(long grupo, Instant inicio, Instant fim, int minimo) {
		List<Object[]> linhas = periodo(em.createNativeQuery("""
				select p.conteudo, count(*) from comunidade_post p join comunidade_membro m on m.conta_id = p.autor_id
				where %s and p.tipo = 'CONVERSA' and p.apagado_em is null and p.conteudo is not null
				  and p.criado_em >= :inicio and p.criado_em < :fim
				group by p.conteudo
				having count(*) >= :minimo
				order by count(*) desc, p.conteudo
				""".formatted(DO_GRUPO)), grupo, inicio, fim).setParameter("minimo", minimo).getResultList();
		Map<String, Long> mapa = new LinkedHashMap<>();
		linhas.forEach(r -> mapa.put((String) r[0], ((Number) r[1]).longValue()));
		return mapa;
	}

	private static Query periodo(Query q, long grupo, Instant inicio, Instant fim) {
		return q.setParameter("grupo", grupo).setParameter("inicio", inicio).setParameter("fim", fim);
	}

	private static long numero(Query q) {
		return ((Number) q.getSingleResult()).longValue();
	}

}
