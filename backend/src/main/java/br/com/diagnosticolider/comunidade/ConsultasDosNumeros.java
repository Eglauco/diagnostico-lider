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
 * Os números de todos os líderes na comunidade, num período, para o painel do administrador (de inicio, incluso, a fim,
 * exclusivo), sem separar por empresa (desde 20/12/2026 o líder do portal não tem empresa). comunidade: a de todos ou a das
 * contas de teste (V64), que nunca se somam. Só contagens: nenhum texto, nome ou denúncia sai daqui. Contam o que a moderação
 * tirou do ar (a contagem não entrega quem foi denunciado); o que o próprio autor apagou não conta como conversa nem
 * como pergunta.
 */
@Repository
class ConsultasDosNumeros {

	@PersistenceContext
	private EntityManager em;

	/** Quantos líderes dos líderes estão na comunidade (os que aceitaram os combinados, com a conta ativa). */
	long lideres(String comunidade) {
		return numero(em.createNativeQuery("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.comunidade = :comunidade and m.aceitou_regras_em is not null and c.ativa
				  and not exists (select 1 from mentor_acesso ma where ma.email = c.email and ma.ativo)
				""").setParameter("comunidade", comunidade));
	}

	/**
	 * Quantos líderes dos líderes (os que aceitaram os combinados, com a conta ativa) escreveram, responderam ou reagiram
	 * na comunidade no período.
	 */
	long ativos(String comunidade, Instant inicio, Instant fim) {
		return numero(periodo(em.createNativeQuery("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.comunidade = :comunidade and m.aceitou_regras_em is not null and c.ativa
				  and not exists (select 1 from mentor_acesso ma where ma.email = c.email and ma.ativo)
				  and (exists (select 1 from comunidade_post p
				               where p.autor_id = m.conta_id and p.criado_em >= :inicio and p.criado_em < :fim)
				    or exists (select 1 from comunidade_resposta r
				               where r.autor_id = m.conta_id and r.criado_em >= :inicio and r.criado_em < :fim)
				    or exists (select 1 from comunidade_reacao x
				               where x.conta_id = m.conta_id and x.criado_em >= :inicio and x.criado_em < :fim))
				"""), comunidade, inicio, fim));
	}

	/** As conversas dos líderes no período (sem o ritual) e quantas delas falam de um conteúdo: [conversas, sobreConteudos]. */
	long[] conversas(String comunidade, Instant inicio, Instant fim) {
		Object[] r = (Object[]) periodo(em.createNativeQuery("""
				select count(*), count(*) filter (where p.conteudo is not null)
				from comunidade_post p join comunidade_membro m on m.conta_id = p.autor_id
				where p.comunidade = :comunidade and p.tipo = 'CONVERSA' and p.apagado_em is null
				  and p.criado_em >= :inicio and p.criado_em < :fim
				"""), comunidade, inicio, fim).getSingleResult();
		return new long[] { ((Number) r[0]).longValue(), ((Number) r[1]).longValue() };
	}

	/**
	 * As perguntas das aulas (sem as feitas à equipe, que são particulares) que os líderes dos líderes fizeram no período e quantas delas já têm resposta:
	 * [perguntas, respondidas].
	 */
	long[] perguntas(String comunidade, Instant inicio, Instant fim) {
		Object[] r = (Object[]) periodo(em.createNativeQuery("""
				select count(*), count(*) filter (where q.resposta_id is not null)
				from comunidade_pergunta q join comunidade_membro m on m.conta_id = q.conta_id
				where q.comunidade = :comunidade and q.apagada_em is null and q.oculta_em is null and not q.particular
				  and q.criado_em >= :inicio and q.criado_em < :fim
				"""), comunidade, inicio, fim).getSingleResult();
		return new long[] { ((Number) r[0]).longValue(), ((Number) r[1]).longValue() };
	}

	/**
	 * As conversas dos líderes no período sobre cada conteúdo (o endereço), só os que têm pelo menos o mínimo, os mais
	 * conversados primeiro.
	 */
	@SuppressWarnings("unchecked")
	Map<String, Long> conversasPorConteudo(String comunidade, Instant inicio, Instant fim, int minimo) {
		List<Object[]> linhas = periodo(em.createNativeQuery("""
				select p.conteudo, count(*) from comunidade_post p join comunidade_membro m on m.conta_id = p.autor_id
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
