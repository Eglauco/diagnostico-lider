package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/** O "Eu também" das perguntas ao mentor em SQL: marcar, desmarcar, recontar e quem marcou o quê. */
@Repository
class ConsultasDasPerguntas {

	@PersistenceContext
	private EntityManager em;

	/** Marca o "Eu também"; falso se já estava marcado. */
	boolean marcar(Long conta, Long pergunta, Instant agora) {
		return em.createNativeQuery("""
				insert into comunidade_pergunta_eu_tambem (conta_id, pergunta_id, criado_em) values (:conta, :pergunta, :agora)
				on conflict do nothing
				""").setParameter("conta", conta).setParameter("pergunta", pergunta).setParameter("agora", agora).executeUpdate() == 1;
	}

	/** Desmarca o "Eu também"; falso se não estava marcado. */
	boolean desmarcar(Long conta, Long pergunta) {
		return em.createNativeQuery("delete from comunidade_pergunta_eu_tambem where conta_id = :conta and pergunta_id = :pergunta")
			.setParameter("conta", conta)
			.setParameter("pergunta", pergunta)
			.executeUpdate() == 1;
	}

	/** Reconta o "Eu também" da pergunta. Devolve o total. */
	int recontar(Long pergunta) {
		return ((Number) em.createNativeQuery("""
				update comunidade_pergunta p
				set eu_tambem = (select count(*) from comunidade_pergunta_eu_tambem e where e.pergunta_id = p.id)
				where p.id = :pergunta
				returning p.eu_tambem
				""").setParameter("pergunta", pergunta).getSingleResult()).intValue();
	}

	/** Todas as perguntas em que a conta marcou "Eu também". */
	@SuppressWarnings("unchecked")
	Set<Long> marcadasPor(Long conta) {
		List<Object> linhas = em.createNativeQuery("select pergunta_id from comunidade_pergunta_eu_tambem where conta_id = :conta")
			.setParameter("conta", conta)
			.getResultList();
		Set<Long> ids = new HashSet<>();
		linhas.forEach(r -> ids.add(((Number) r).longValue()));
		return ids;
	}

	/** Reconta o "Eu também" de várias perguntas (a conta que tinha marcado saiu). */
	void recontarVarias(Collection<Long> perguntas) {
		if (perguntas.isEmpty()) {
			return;
		}
		em.createNativeQuery("""
				update comunidade_pergunta p
				set eu_tambem = (select count(*) from comunidade_pergunta_eu_tambem e where e.pergunta_id = p.id)
				where p.id in (:perguntas)
				""").setParameter("perguntas", perguntas).executeUpdate();
	}

	/** Das perguntas dadas, as que a conta marcou. */
	@SuppressWarnings("unchecked")
	Set<Long> marcadas(Long conta, Collection<Long> perguntas) {
		if (perguntas.isEmpty()) {
			return Set.of();
		}
		List<Object> linhas = em
			.createNativeQuery("select pergunta_id from comunidade_pergunta_eu_tambem where conta_id = :conta and pergunta_id in (:perguntas)")
			.setParameter("conta", conta)
			.setParameter("perguntas", perguntas)
			.getResultList();
		Set<Long> ids = new HashSet<>();
		linhas.forEach(r -> ids.add(((Number) r).longValue()));
		return ids;
	}

	/** Quem marcou "Eu também" em cada pergunta dada, na ordem em que marcou. */
	@SuppressWarnings("unchecked")
	Map<Long, List<Long>> quemMarcou(Collection<Long> perguntas) {
		Map<Long, List<Long>> mapa = new LinkedHashMap<>();
		if (perguntas.isEmpty()) {
			return mapa;
		}
		List<Object[]> linhas = em.createNativeQuery("""
				select pergunta_id, conta_id from comunidade_pergunta_eu_tambem where pergunta_id in (:perguntas)
				order by criado_em, conta_id
				""").setParameter("perguntas", perguntas).getResultList();
		linhas.forEach(r -> mapa.computeIfAbsent(((Number) r[0]).longValue(), x -> new ArrayList<>()).add(((Number) r[1]).longValue()));
		return mapa;
	}

}
