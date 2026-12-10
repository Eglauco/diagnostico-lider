package br.com.diagnosticolider.conteudos;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface MentorRepository extends JpaRepository<Mentor, Long> {

	/** Na ordem da página Mentores (a do painel). */
	List<Mentor> findAllByOrderByPosicaoAscNomeAsc();

	Optional<Mentor> findFirstByNomeIgnoreCase(String nome);

	/** A última posição ocupada (0: ainda não há mentor). Um mentor novo entra depois dela. */
	@Query("select coalesce(max(m.posicao), 0) from Mentor m")
	int ultimaPosicao();

}
