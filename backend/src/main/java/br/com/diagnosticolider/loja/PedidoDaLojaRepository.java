package br.com.diagnosticolider.loja;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

interface PedidoDaLojaRepository extends JpaRepository<PedidoDaLoja, Long> {

	List<PedidoDaLoja> findByContaIdOrderByFeitoEmDescIdDesc(Long contaId);

	/** Todos os pedidos, do mais novo para o mais antigo: os dos líderes de verdade ou os das contas de teste (V64), nunca juntos. */
	@Query("""
			select p from PedidoDaLoja p
			where exists (select 1 from ContaPortal c where c.id = p.contaId and c.teste = :teste)
			order by p.feitoEm desc, p.id desc
			""")
	List<PedidoDaLoja> todos(boolean teste);

	boolean existsByOpcaoId(Long opcaoId);

	Optional<PedidoDaLoja> findByIdAndContaId(Long id, Long contaId);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select p from PedidoDaLoja p where p.id = :id")
	Optional<PedidoDaLoja> travar(Long id);

	/** Os pedidos que valem (nem cancelados nem recusados) de um item, a partir de uma data. O teste não gasta a edição de ninguém. */
	@Query("""
			select p from PedidoDaLoja p
			where p.itemId = :item and p.feitoEm >= :desde and p.situacao in ('ABERTO', 'CONCLUIDO')
			  and exists (select 1 from ContaPortal c where c.id = p.contaId and c.teste = :teste)
			""")
	List<PedidoDaLoja> valendoDoItemDesde(Long item, Instant desde, boolean teste);

	/** Quantos pedidos valem em cada opção (as vagas de cada turma; o teste não ocupa a de ninguém). Cada linha: opcao_id, quantos. */
	@Query("""
			select p.opcaoId, count(p) from PedidoDaLoja p
			where p.opcaoId in :opcoes and p.situacao in ('ABERTO', 'CONCLUIDO')
			  and exists (select 1 from ContaPortal c where c.id = p.contaId and c.teste = :teste)
			group by p.opcaoId
			""")
	List<Object[]> ocupadas(Collection<Long> opcoes, boolean teste);

	/** Quantos pedidos valem de cada item (para "Mais pedidos"). Cada linha: item_id, quantas. */
	@Query("""
			select p.itemId, count(p) from PedidoDaLoja p
			where p.situacao in ('ABERTO', 'CONCLUIDO')
			  and exists (select 1 from ContaPortal c where c.id = p.contaId and c.teste = :teste)
			group by p.itemId
			""")
	List<Object[]> trocasPorItem(boolean teste);

	/** Os pedidos que valem de uma conta. */
	@Query("select p from PedidoDaLoja p where p.contaId = :conta and p.situacao in ('ABERTO', 'CONCLUIDO')")
	List<PedidoDaLoja> valendoDaConta(Long conta);

	/** Os pedidos concluídos, cancelados ou recusados há mais de 90 dias que ainda guardam o endereço. */
	@Query("""
			select p from PedidoDaLoja p
			where p.enderecoRua is not null
			  and ((p.concluidoEm is not null and p.concluidoEm < :antes) or (p.canceladoEm is not null and p.canceladoEm < :antes))
			""")
	List<PedidoDaLoja> comEnderecoVencido(Instant antes);


	/** Os pedidos aprovados de turmas que começam até :ate e ainda não receberam o lembrete com o link da sala. */
	@Query("""
			select p from PedidoDaLoja p, OpcaoDoItem o
			where o.id = p.opcaoId and o.inicio is not null and o.inicio > :agora and o.inicio <= :ate
			  and p.situacao = ABERTO and p.aguardaAprovacao = false and p.lembreteEm is null
			""")
	List<PedidoDaLoja> paraLembrar(Instant agora, Instant ate);

}
