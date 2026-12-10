package br.com.diagnosticolider.conteudos;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface CategoriaRepository extends JpaRepository<Categoria, Long> {

	/** Na ordem do painel (a do menu e das páginas do portal). */
	List<Categoria> findAllByOrderByPosicaoAscIdAsc();

	Optional<Categoria> findBySlug(String slug);

	boolean existsBySlug(String slug);

	Optional<Categoria> findFirstByNomeIgnoreCase(String nome);

	Optional<Categoria> findFirstByPluralIgnoreCase(String plural);

	/** A última posição ocupada (0: ainda não há categoria). Uma nova entra depois dela. */
	@Query("select coalesce(max(c.posicao), 0) from Categoria c")
	int ultimaPosicao();

}
