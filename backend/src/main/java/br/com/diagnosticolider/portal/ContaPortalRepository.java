package br.com.diagnosticolider.portal;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

interface ContaPortalRepository extends JpaRepository<ContaPortal, Long> {

	Optional<ContaPortal> findByEmail(String email);

	boolean existsByEmail(String email);

	List<ContaPortal> findByEmailIn(Collection<String> emails);

	/**
	 * A conta travada até o fim da transação: a conferência dos pontos de uma conta roda uma de cada vez
	 * (o agendador e a página do ranking podem conferir juntos, e o teto de aulas por dia conta o que já
	 * foi registrado).
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select c from ContaPortal c where c.id = :id")
	Optional<ContaPortal> travar(Long id);

	/**
	 * A trava inteira ("for update"), para excluir a conta: a de cima deixa passar quem grava uma linha ligada à conta (uma mensagem,
	 * por exemplo), e a de quem vai sair não pode deixar.
	 */
	@Query(value = "select id from portal_conta where id = :id for update", nativeQuery = true)
	Optional<Long> travarParaExcluir(Long id);

}
