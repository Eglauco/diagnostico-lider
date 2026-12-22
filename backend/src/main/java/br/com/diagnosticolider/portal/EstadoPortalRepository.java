package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

interface EstadoPortalRepository extends JpaRepository<EstadoPortal, Long> {

	/** Cria o registro de quem ainda não tem, sem brigar com outro aparelho que o crie na mesma hora. */
	@Modifying
	@Query(nativeQuery = true, value = """
			insert into portal_estado (conta_id, dados, atualizado_em) values (:contaId, '{}', :agora)
			on conflict (conta_id) do nothing
			""")
	void garantir(Long contaId, Instant agora);

	/** O registro da pessoa, travado até o fim da transação. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select e from EstadoPortal e where e.contaId = :contaId")
	Optional<EstadoPortal> travar(Long contaId);

}
