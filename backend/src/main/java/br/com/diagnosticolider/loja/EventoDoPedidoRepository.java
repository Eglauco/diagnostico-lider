package br.com.diagnosticolider.loja;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface EventoDoPedidoRepository extends JpaRepository<EventoDoPedido, Long> {

	List<EventoDoPedido> findByPedidoIdOrderByEmAscIdAsc(Long pedidoId);

	List<EventoDoPedido> findByPedidoIdInOrderByEmAscIdAsc(Collection<Long> pedidos);

}
