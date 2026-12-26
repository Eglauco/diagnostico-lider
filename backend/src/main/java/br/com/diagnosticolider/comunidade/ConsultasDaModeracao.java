package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * As denúncias em SQL: abrir uma só por alvo (duas pessoas ao mesmo tempo abrem a mesma), somar quem denunciou (uma
 * vez por pessoa), as notas de quem denunciou e o "não vejo mais" de quem denunciou (comunidade_oculto_para).
 */
@Repository
class ConsultasDaModeracao {

	/** Onde fica o que uma conta publica: a tabela e as colunas de quem publicou, de quando saiu do ar e de quem tirou. */
	private record Publicacao(String tabela, String conta, String em, String por) {
	}

	private static final List<Publicacao> PUBLICACOES = List.of(
			new Publicacao("comunidade_post", "autor_id", "oculto_em", "oculto_por"),
			new Publicacao("comunidade_resposta", "autor_id", "oculto_em", "oculto_por"),
			new Publicacao("comunidade_membro", "conta_id", "oculto_em", "oculto_por"),
			new Publicacao("comunidade_pergunta", "conta_id", "oculta_em", "oculta_por"));

	@PersistenceContext
	private EntityManager em;

	/**
	 * A denúncia aberta do alvo: cria, se ainda não há (com o motivo, o prazo e o trecho de quem chegou primeiro), ou
	 * devolve a que já está aberta. Devolve o id.
	 */
	@SuppressWarnings("unchecked")
	Long abrirDenuncia(String alvo, Long alvoId, String comunidade, Long autor, MotivoDaDenuncia motivo, String trecho, Instant agora) {
		List<Object> criada = em.createNativeQuery("""
				insert into comunidade_denuncia (alvo, alvo_id, comunidade, autor_id, motivo, prazo_em, criada_em, pessoas, situacao, trecho)
				values (:alvo, :alvoId, :comunidade, :autor, :motivo, :prazo, :agora, 0, 'ABERTA', :trecho)
				on conflict (alvo, alvo_id) where situacao = 'ABERTA' do nothing
				returning id
				""")
			.setParameter("alvo", alvo)
			.setParameter("alvoId", alvoId)
			.setParameter("comunidade", comunidade)
			.setParameter("autor", autor)
			.setParameter("motivo", motivo.id())
			.setParameter("prazo", agora.plus(motivo.prazo()))
			.setParameter("agora", agora)
			.setParameter("trecho", trecho)
			.getResultList();
		if (!criada.isEmpty()) {
			return ((Number) criada.getFirst()).longValue();
		}
		return ((Number) em.createNativeQuery("select id from comunidade_denuncia where alvo = :alvo and alvo_id = :alvoId and situacao = 'ABERTA'")
			.setParameter("alvo", alvo)
			.setParameter("alvoId", alvoId)
			.getSingleResult()).longValue();
	}

	/** Mais uma pessoa denunciou; falso se ela já estava nesta denúncia. */
	boolean somarPessoa(Long denuncia, Long conta, MotivoDaDenuncia motivo, String nota, Instant agora) {
		return em.createNativeQuery("""
				insert into comunidade_denuncia_pessoa (denuncia_id, conta_id, motivo, nota, criada_em)
				values (:denuncia, :conta, :motivo, :nota, :agora)
				on conflict do nothing
				""")
			.setParameter("denuncia", denuncia)
			.setParameter("conta", conta)
			.setParameter("motivo", motivo.id())
			.setParameter("nota", nota)
			.setParameter("agora", agora)
			.executeUpdate() == 1;
	}

	/** As contas de quem denunciou (quem excluiu a conta já saiu). */
	@SuppressWarnings("unchecked")
	List<Long> quemDenunciou(Long denuncia) {
		List<Object> contas = em
			.createNativeQuery("select conta_id from comunidade_denuncia_pessoa where denuncia_id = :denuncia and conta_id is not null order by criada_em")
			.setParameter("denuncia", denuncia)
			.getResultList();
		return contas.stream().map(x -> ((Number) x).longValue()).toList();
	}

	/** Quantas pessoas denunciaram. */
	int pessoas(Long denuncia) {
		return ((Number) em.createNativeQuery("select count(*) from comunidade_denuncia_pessoa where denuncia_id = :denuncia")
			.setParameter("denuncia", denuncia)
			.getSingleResult()).intValue();
	}

	/** As notas de quem denunciou (as que vieram escritas), de cada denúncia, na ordem em que chegaram. */
	@SuppressWarnings("unchecked")
	Map<Long, List<String>> notas(Collection<Long> denuncias) {
		Map<Long, List<String>> mapa = new LinkedHashMap<>();
		if (denuncias.isEmpty()) {
			return mapa;
		}
		List<Object[]> linhas = em.createNativeQuery("""
				select denuncia_id, nota from comunidade_denuncia_pessoa
				where denuncia_id in (:denuncias) and nota is not null and nota <> ''
				order by criada_em, conta_id
				""").setParameter("denuncias", denuncias).getResultList();
		linhas.forEach(r -> mapa.computeIfAbsent(((Number) r[0]).longValue(), x -> new ArrayList<>()).add((String) r[1]));
		return mapa;
	}

	/**
	 * Até quando vale a pausa das mensagens de uma conta, somando as decisões que ainda contam: a que acaba por último (nulo: nenhuma
	 * vale agora).
	 */
	Instant pausaQueVale(Long conta, Instant agora) {
		return em.createQuery("""
				from DenunciaDaComunidade d where d.alvo = :alvo and d.alvoId = :conta and d.situacao = :situacao and d.liberadaEm is null
				""", DenunciaDaComunidade.class)
			.setParameter("alvo", DenunciaDaComunidade.Alvo.MENSAGENS)
			.setParameter("conta", conta)
			.setParameter("situacao", DenunciaDaComunidade.Situacao.REMOVIDO)
			.getResultStream()
			.filter(d -> d.pausada(agora))
			.map(DenunciaDaComunidade::pausadaAte)
			.max(Comparator.naturalOrder())
			.orElse(null);
	}

	/** Quantas mensagens foram marcadas em cada denúncia de mensagens. */
	@SuppressWarnings("unchecked")
	Map<Long, Integer> quantasMensagens(Collection<Long> denuncias) {
		Map<Long, Integer> mapa = new LinkedHashMap<>();
		if (denuncias.isEmpty()) {
			return mapa;
		}
		List<Object[]> linhas = em.createNativeQuery("""
				select denuncia_id, count(*) from mensagem_denunciada where denuncia_id in (:denuncias) group by denuncia_id
				""").setParameter("denuncias", denuncias).getResultList();
		linhas.forEach(r -> mapa.put(((Number) r[0]).longValue(), ((Number) r[1]).intValue()));
		return mapa;
	}

	/** A conta vai sair: as denúncias dos posts, das respostas e do perfil dela saem junto (as de mensagens ficam). */
	void apagarDaConta(Long conta) {
		em.createNativeQuery("delete from comunidade_denuncia where autor_id = :conta and alvo <> 'MENSAGENS'")
			.setParameter("conta", conta)
			.executeUpdate();
	}

	/** Sai do ar tudo o que a conta publicou e ainda estava nele (o que já tinha saído fica como estava). */
	void ocultarTudoDe(Long conta, String por, Instant agora) {
		for (Publicacao p : PUBLICACOES) {
			em.createNativeQuery("update " + p.tabela() + " set " + p.em() + " = :agora, " + p.por() + " = :por where " + p.conta() + " = :conta and "
					+ p.em() + " is null")
				.setParameter("agora", agora)
				.setParameter("por", por)
				.setParameter("conta", conta)
				.executeUpdate();
		}
	}

	/** Volta tudo o que saiu do ar por este motivo. */
	void mostrarTudoDe(Long conta, String por) {
		for (Publicacao p : PUBLICACOES) {
			em.createNativeQuery("update " + p.tabela() + " set " + p.em() + " = null, " + p.por() + " = null where " + p.conta() + " = :conta and "
					+ p.por() + " = :por").setParameter("por", por).setParameter("conta", conta).executeUpdate();
		}
	}

	/** Quem denunciou deixa de ver o alvo. Falso se já não via (já tinha denunciado). */
	boolean ocultarPara(Long conta, String alvo, Long alvoId, Instant agora) {
		return em.createNativeQuery("""
				insert into comunidade_oculto_para (conta_id, alvo, alvo_id, criado_em) values (:conta, :alvo, :alvoId, :agora)
				on conflict do nothing
				""")
			.setParameter("conta", conta)
			.setParameter("alvo", alvo)
			.setParameter("alvoId", alvoId)
			.setParameter("agora", agora)
			.executeUpdate() == 1;
	}

}
