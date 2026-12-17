package br.com.diagnosticolider.loja;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface FotoDoItemRepository extends JpaRepository<FotoDoItem, Long> {

	/** As fotos que já estão na S3 (as que aparecem), na ordem da galeria. */
	List<FotoDoItem> findByItemIdAndChaveIsNotNullOrderByOrdemAscIdAsc(Long itemId);

	List<FotoDoItem> findByItemIdInAndChaveIsNotNullOrderByOrdemAscIdAsc(Collection<Long> itens);

	long countByItemId(Long itemId);

	/** As fotos iniciais que ainda não foram para a S3. */
	List<FotoDoItem> findByVistaIsNotNullOrderByItemIdAscOrdemAsc();

}
