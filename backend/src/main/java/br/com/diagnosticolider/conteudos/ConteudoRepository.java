package br.com.diagnosticolider.conteudos;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import br.com.diagnosticolider.conteudos.videos.Provedor;

interface ConteudoRepository extends JpaRepository<Conteudo, Long> {

	/** Uma aula, só com o que diz qual é, quanto dura e se já tem vídeo (nulo: ainda não). */
	interface AulaNaOrdem {

		String getConteudo();

		Long getId();

		int getSegundos();

		Provedor getProvedor();

	}

	@Query("""
			select c.slug as conteudo, a.id as id, a.segundos as segundos, a.video.provedor as provedor
			from Conteudo c join c.modulos m join m.aulas a
			where c.slug in :slugs order by m.ordem, a.ordem""")
	List<AulaNaOrdem> aulasNaOrdem(Collection<String> slugs);

	List<Conteudo> findAllByOrderByAtualizadoEmDesc();

	List<Conteudo> findByEstadoIn(Collection<Conteudo.Estado> estados);

	Optional<Conteudo> findBySlug(String slug);

	List<Conteudo> findBySlugIn(Collection<String> slugs);

	boolean existsBySlug(String slug);

	boolean existsBySlugAndIdNot(String slug, Long id);

	long countByMentoresContains(Mentor mentor);

	long countByCategoria(Categoria categoria);

}
