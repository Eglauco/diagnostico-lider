package br.com.diagnosticolider.loja;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

interface ItemDaLojaRepository extends JpaRepository<ItemDaLoja, Long> {

	Optional<ItemDaLoja> findBySlug(String slug);

	boolean existsBySlug(String slug);

	List<ItemDaLoja> findBySituacaoInOrderByPrecoAscIdAsc(Collection<ItemDaLoja.Situacao> situacoes);

	List<ItemDaLoja> findAllByOrderByPrecoAscIdAsc();

	/** O item travado até o fim da transação: duas trocas ao mesmo tempo não levam a última unidade. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select i from ItemDaLoja i where i.id = :id")
	Optional<ItemDaLoja> travar(Long id);

}
