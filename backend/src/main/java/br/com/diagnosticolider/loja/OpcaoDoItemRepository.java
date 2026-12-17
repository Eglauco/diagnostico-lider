package br.com.diagnosticolider.loja;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface OpcaoDoItemRepository extends JpaRepository<OpcaoDoItem, Long> {

	List<OpcaoDoItem> findByItemIdOrderByOrdemAscInicioAscIdAsc(Long itemId);

	List<OpcaoDoItem> findByItemIdInOrderByOrdemAscInicioAscIdAsc(Collection<Long> itens);

}
