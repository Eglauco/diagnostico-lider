package br.com.diagnosticolider.conteudos;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface ConteudoRepository extends JpaRepository<Conteudo, Long> {

	List<Conteudo> findAllByOrderByAtualizadoEmDesc();

	List<Conteudo> findByEstadoIn(Collection<Conteudo.Estado> estados);

	Optional<Conteudo> findBySlug(String slug);

	List<Conteudo> findBySlugIn(Collection<String> slugs);

	boolean existsBySlug(String slug);

	boolean existsBySlugAndIdNot(String slug, Long id);

	long countByMentoresContains(Mentor mentor);

	long countByCategoria(Categoria categoria);

}
