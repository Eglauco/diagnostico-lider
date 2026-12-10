package br.com.diagnosticolider.portal;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface TentativaPortalRepository extends JpaRepository<TentativaPortal, Long> {

	/** A tentativa já gravada com esta chave (o portal mandou de novo). */
	Optional<TentativaPortal> findByContaIdAndChave(Long contaId, UUID chave);

	/** Quantas vezes a conta já fez a avaliação deste módulo. */
	long countByContaIdAndConteudoAndModulo(Long contaId, String conteudo, int modulo);

	/** As tentativas das contas, da mais antiga para a mais nova (a ordem dá o número de cada uma). */
	List<TentativaPortal> findByContaIdInOrderByTerminadaEmAscIdAsc(Collection<Long> contas);

}
