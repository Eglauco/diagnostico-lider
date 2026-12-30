package br.com.diagnosticolider.loja;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface OpcaoDoItemRepository extends JpaRepository<OpcaoDoItem, Long> {

	List<OpcaoDoItem> findByItemIdOrderByOrdemAscInicioAscIdAsc(Long itemId);

	List<OpcaoDoItem> findByItemIdInOrderByOrdemAscInicioAscIdAsc(Collection<Long> itens);

	/** Os encontros de todos os itens a partir de uma data, do mais antigo para o mais novo. */
	@Query("select o from OpcaoDoItem o where o.inicio >= :desde order by o.inicio, o.id")
	List<OpcaoDoItem> comInicioDesde(Instant desde);

}
