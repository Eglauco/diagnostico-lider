package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface PreferenciaPortalRepository extends JpaRepository<PreferenciaPortal, Long> {

	Optional<PreferenciaPortal> findByToken(String token);

	/** Cria as preferências padrão da conta (duas abas ao mesmo tempo não criam duas). */
	@Modifying
	@Query(value = """
			insert into portal_preferencia (conta_id, resumo_semanal, sino_sem, token, criada_em)
			values (:conta, true, '', :token, :agora)
			on conflict (conta_id) do nothing
			""", nativeQuery = true)
	int criar(@Param("conta") Long contaId, @Param("token") String token, @Param("agora") Instant agora);

}
