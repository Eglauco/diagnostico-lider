package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * O ritual da "Pergunta de segunda" em SQL: as comunidades que ganham o ritual, a pergunta de cada semana e o post do
 * ritual. A pergunta da semana e o post entram com "on conflict do nothing" sobre as chaves únicas (a semana; a
 * comunidade e a semana): duas instâncias ao mesmo tempo não criam dois.
 */
@Repository
class ConsultasDoRitual {

	/** A pergunta que saiu (ou vai sair) numa semana: o id dela no rodízio e o texto como saiu. */
	record PerguntaDaSemana(Long perguntaId, String texto) {
	}

	@PersistenceContext
	private EntityManager em;

	/** As comunidades com ao menos um líder que aceitou os combinados (com a conta ativa). */
	@SuppressWarnings("unchecked")
	List<String> comunidadesComLideres() {
		return em.createNativeQuery("""
				select distinct m.comunidade from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.aceitou_regras_em is not null and c.ativa
				order by m.comunidade
				""").getResultList();
	}

	/** A pergunta já escolhida para a semana (vazia: a semana ainda não teve ritual). */
	@SuppressWarnings("unchecked")
	Optional<PerguntaDaSemana> daSemana(LocalDate semana) {
		List<Object[]> linhas = em.createNativeQuery("select pergunta_id, texto from comunidade_semana_do_ritual where semana = :semana")
			.setParameter("semana", semana)
			.getResultList();
		return linhas.stream().findFirst().map(r -> new PerguntaDaSemana(((Number) r[0]).longValue(), (String) r[1]));
	}

	/** Grava a pergunta da semana, se ninguém gravou antes (quem chegou primeiro vale). */
	void gravarSemana(LocalDate semana, Long pergunta, String texto, Instant agora) {
		em.createNativeQuery("""
				insert into comunidade_semana_do_ritual (semana, pergunta_id, texto, escolhida_em)
				values (:semana, :pergunta, :texto, :agora)
				on conflict do nothing
				""")
			.setParameter("semana", semana)
			.setParameter("pergunta", pergunta)
			.setParameter("texto", texto)
			.setParameter("agora", agora)
			.executeUpdate();
	}

	/**
	 * Cria o ritual da semana na comunidade, fixado. Devolve o id; nulo quando a comunidade já tinha o desta semana.
	 */
	@SuppressWarnings("unchecked")
	Long inserirRitual(String comunidade, LocalDate semana, String texto, String busca, Instant agora) {
		List<Object> ids = em.createNativeQuery("""
				insert into comunidade_post (comunidade, tipo, texto, fixado, criado_em, ultima_atividade_em, busca, semana)
				values (:comunidade, 'RITUAL', :texto, true, :agora, :agora, :busca, :semana)
				on conflict do nothing
				returning id
				""")
			.setParameter("comunidade", comunidade)
			.setParameter("texto", texto)
			.setParameter("agora", agora)
			.setParameter("busca", busca)
			.setParameter("semana", semana)
			.getResultList();
		return ids.isEmpty() ? null : ((Number) ids.getFirst()).longValue();
	}

	/** Os rituais anteriores da comunidade deixam de ser fixados (fica só o novo). Devolve quantos saíram do alto. */
	int desafixarAnteriores(String comunidade, Long novo) {
		return em.createNativeQuery("""
				update comunidade_post set fixado = false
				where comunidade = :comunidade and tipo = 'RITUAL' and fixado and id <> :novo
				""").setParameter("comunidade", comunidade).setParameter("novo", novo).executeUpdate();
	}

}
