package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface ResumoSemanalPortalRepository extends JpaRepository<ResumoSemanalPortal, Long> {

	Optional<ResumoSemanalPortal> findByContaIdAndSemana(Long contaId, LocalDate semana);

	/** O último resumo que de fato saiu para a conta (antes desta semana). */
	Optional<ResumoSemanalPortal> findFirstByContaIdAndSituacaoAndSemanaBeforeOrderBySemanaDesc(Long contaId,
			ResumoSemanalPortal.Situacao situacao, LocalDate semana);

	/**
	 * As contas que ainda esperam o resumo desta semana: ativas, com o resumo ligado (sem preferência
	 * guardada, vale o padrão: ligado), criadas antes da semana atual e sem o resumo resolvido. O que
	 * falhou tenta de novo depois de um tempo, até 3 tentativas; o que ficou "enviando" (o servidor caiu no
	 * meio) também, com a mesma chave de idempotência no provedor, que impede o e-mail duplicado.
	 */
	@Query(value = """
			select c.id from portal_conta c
			left join portal_preferencia p on p.conta_id = c.id
			left join portal_resumo_semanal r on r.conta_id = c.id and r.semana = :semana
			where c.ativa = true and not c.teste
			  and (p.conta_id is null or p.resumo_semanal = true)
			  and c.criada_em < :criadasAntes
			  and (r.id is null
			       or (r.situacao in ('FALHOU', 'ENVIANDO') and r.tentativas < :tentativas and r.atualizado_em < :antes))
			order by c.id
			limit :lote
			""", nativeQuery = true)
	List<Long> esperando(@Param("semana") LocalDate semana, @Param("criadasAntes") Instant criadasAntes,
			@Param("tentativas") int tentativas, @Param("antes") Instant antes, @Param("lote") int lote);

	/** Reserva o resumo da semana para a conta (a 1ª tentativa). 0: outra rodada já reservou. */
	@Modifying
	@Query(value = """
			insert into portal_resumo_semanal (conta_id, semana, situacao, tentativas, criado_em, atualizado_em)
			values (:conta, :semana, 'ENVIANDO', 1, :agora, :agora)
			on conflict (conta_id, semana) do nothing
			""", nativeQuery = true)
	int reservar(@Param("conta") Long contaId, @Param("semana") LocalDate semana, @Param("agora") Instant agora);

	/** Reserva de novo um resumo que falhou ou ficou travado (mais uma tentativa). 0: não está mais para tentar. */
	@Modifying
	@Query(value = """
			update portal_resumo_semanal set situacao = 'ENVIANDO', tentativas = tentativas + 1, atualizado_em = :agora
			where conta_id = :conta and semana = :semana
			  and situacao in ('FALHOU', 'ENVIANDO') and tentativas < :tentativas and atualizado_em < :antes
			""", nativeQuery = true)
	int reservarDeNovo(@Param("conta") Long contaId, @Param("semana") LocalDate semana, @Param("agora") Instant agora,
			@Param("tentativas") int tentativas, @Param("antes") Instant antes);

	/** Quantos resumos da semana saíram desde um instante (o teto por dia). */
	long countBySemanaAndSituacaoAndAtualizadoEmGreaterThanEqual(LocalDate semana, ResumoSemanalPortal.Situacao situacao,
			Instant desde);

	/** O resumo que levou este e-mail (para o aviso de devolução ou de spam do provedor). */
	Optional<ResumoSemanalPortal> findFirstByEmailId(Long emailId);

}
