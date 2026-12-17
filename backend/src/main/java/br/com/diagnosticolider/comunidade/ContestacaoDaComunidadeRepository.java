package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

interface ContestacaoDaComunidadeRepository extends JpaRepository<ContestacaoDaComunidade, Long> {

	/** A contestação travada até o fim da transação: duas pessoas da equipe não decidem a mesma ao mesmo tempo. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select c from ContestacaoDaComunidade c where c.id = :id")
	Optional<ContestacaoDaComunidade> travar(Long id);

	Optional<ContestacaoDaComunidade> findByDenunciaId(Long denunciaId);

	List<ContestacaoDaComunidade> findByDenunciaIdIn(Collection<Long> denuncias);

	/** As abertas, a mais antiga primeiro (o prazo de 24 horas corre desde que chegou). */
	List<ContestacaoDaComunidade> findBySituacaoOrderByCriadaEmAscIdAsc(ContestacaoDaComunidade.Situacao situacao);

	/** As decididas desde a data, as mais recentes primeiro. */
	List<ContestacaoDaComunidade> findBySituacaoNotAndDecididaEmGreaterThanEqualOrderByDecididaEmDescIdDesc(
			ContestacaoDaComunidade.Situacao situacao, Instant desde);

	long countBySituacao(ContestacaoDaComunidade.Situacao situacao);

}
