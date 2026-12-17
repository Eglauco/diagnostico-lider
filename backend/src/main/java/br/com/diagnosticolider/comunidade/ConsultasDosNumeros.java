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
 * Os números de uma comunidade num período, para o Portal do Gestor (de inicio, incluso, a fim, exclusivo). Só
 * contagens: nenhum texto, nome ou denúncia sai daqui. Contam o que a moderação tirou do ar (a contagem não entrega
 * quem foi denunciado); o que o próprio autor apagou não conta como conversa nem como pergunta.
 */
@Repository
class ConsultasDosNumeros {

	@PersistenceContext
	private EntityManager em;

	/**
	 * Quantos líderes da comunidade (os que aceitaram os combinados, com a conta ativa) escreveram, responderam ou
	 * reagiram nela no período.
	 */
	long ativos(String comunidade, Instant inicio, Instant fim) {
		return numero(periodo(em.createNativeQuery("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.comunidade = :comunidade and m.aceitou_regras_em is not null and c.ativa
				  and (exists (select 1 from comunidade_post p
				               where p.autor_id = m.conta_id and p.comunidade = :comunidade
				                 and p.criado_em >= :inicio and p.criado_em < :fim)
				    or exists (select 1 from comunidade_resposta r join comunidade_post p on p.id = r.post_id
				               where r.autor_id = m.conta_id and p.comunidade = :comunidade
				                 and r.criado_em >= :inicio and r.criado_em < :fim)
				    or exists (select 1 from comunidade_reacao x join comunidade_post p on p.id = x.alvo_id
				               where x.alvo = 'POST' and x.conta_id = m.conta_id and p.comunidade = :comunidade
				                 and x.criado_em >= :inicio and x.criado_em < :fim)
				    or exists (select 1 from comunidade_reacao x join comunidade_resposta r on r.id = x.alvo_id
				               join comunidade_post p on p.id = r.post_id
				               where x.alvo = 'RESPOSTA' and x.conta_id = m.conta_id and p.comunidade = :comunidade
				                 and x.criado_em >= :inicio and x.criado_em < :fim))
				"""), comunidade, inicio, fim));
	}

	/** As conversas do período (sem o ritual) e quantas delas falam de um conteúdo: [conversas, sobreConteudos]. */
	long[] conversas(String comunidade, Instant inicio, Instant fim) {
		Object[] r = (Object[]) periodo(em.createNativeQuery("""
				select count(*), count(*) filter (where p.conteudo is not null) from comunidade_post p
				where p.comunidade = :comunidade and p.tipo = 'CONVERSA' and p.apagado_em is null
				  and p.criado_em >= :inicio and p.criado_em < :fim
				"""), comunidade, inicio, fim).getSingleResult();
		return new long[] { ((Number) r[0]).longValue(), ((Number) r[1]).longValue() };
	}

	/**
	 * As perguntas ao mentor que os líderes da comunidade fizeram no período e quantas delas já têm resposta:
	 * [perguntas, respondidas].
	 */
	long[] perguntas(String comunidade, Instant inicio, Instant fim) {
		Object[] r = (Object[]) periodo(em.createNativeQuery("""
				select count(*), count(*) filter (where q.resposta_id is not null) from comunidade_pergunta q
				where q.comunidade = :comunidade and q.apagada_em is null and q.criado_em >= :inicio and q.criado_em < :fim
				"""), comunidade, inicio, fim).getSingleResult();
		return new long[] { ((Number) r[0]).longValue(), ((Number) r[1]).longValue() };
	}

	/**
	 * As conversas do período sobre cada conteúdo (o endereço), só os que têm pelo menos o mínimo, os mais conversados
	 * primeiro.
	 */
	@SuppressWarnings("unchecked")
	Map<String, Long> conversasPorConteudo(String comunidade, Instant inicio, Instant fim, int minimo) {
		List<Object[]> linhas = periodo(em.createNativeQuery("""
				select p.conteudo, count(*) from comunidade_post p
				where p.comunidade = :comunidade and p.tipo = 'CONVERSA' and p.apagado_em is null and p.conteudo is not null
				  and p.criado_em >= :inicio and p.criado_em < :fim
				group by p.conteudo
				having count(*) >= :minimo
				order by count(*) desc, p.conteudo
				"""), comunidade, inicio, fim).setParameter("minimo", minimo).getResultList();
		Map<String, Long> mapa = new LinkedHashMap<>();
		linhas.forEach(r -> mapa.put((String) r[0], ((Number) r[1]).longValue()));
		return mapa;
	}

	private static Query periodo(Query q, String comunidade, Instant inicio, Instant fim) {
		return q.setParameter("comunidade", comunidade).setParameter("inicio", inicio).setParameter("fim", fim);
	}

	private static long numero(Query q) {
		return ((Number) q.getSingleResult()).longValue();
	}

}
