package br.com.diagnosticolider.conteudos;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface ColecaoRepository extends JpaRepository<Colecao, Long> {

	List<Colecao> findAllByOrderByNomeAsc();

	List<Colecao> findByPublicadaTrue();

	boolean existsBySlug(String slug);

	List<Colecao> findByConteudosContains(Conteudo conteudo);

}
