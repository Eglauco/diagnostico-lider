package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

interface DenunciaDaComunidadeRepository extends JpaRepository<DenunciaDaComunidade, Long> {

	/** A denúncia travada até o fim da transação: quem denuncia ao mesmo tempo soma uma de cada vez. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select d from DenunciaDaComunidade d where d.id = :id")
	Optional<DenunciaDaComunidade> travar(Long id);

	/** As abertas, a de prazo mais curto primeiro. */
	List<DenunciaDaComunidade> findBySituacaoOrderByPrazoEmAscIdAsc(DenunciaDaComunidade.Situacao situacao);

	/** As decididas desde a data, as mais recentes primeiro. */
	List<DenunciaDaComunidade> findBySituacaoNotAndDecididaEmGreaterThanEqualOrderByDecididaEmDescIdDesc(
			DenunciaDaComunidade.Situacao situacao, Instant desde);

	long countBySituacao(DenunciaDaComunidade.Situacao situacao);

}
