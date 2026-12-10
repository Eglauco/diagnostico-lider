package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface VisitaPortalRepository extends JpaRepository<VisitaPortal, Long> {

	/** A visita que ainda está aberta (o último sinal veio depois do limite). */
	Optional<VisitaPortal> findFirstByContaIdAndFimGreaterThanEqualOrderByFimDesc(Long contaId, Instant limite);

	List<VisitaPortal> findByContaIdInAndFimGreaterThanEqual(Collection<Long> contas, Instant desde);

}
