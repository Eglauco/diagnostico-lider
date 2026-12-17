package br.com.diagnosticolider.comunidade;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface PerguntaDeSegundaRepository extends JpaRepository<PerguntaDeSegunda, Long> {

	/** A lista na ordem do rodízio. */
	List<PerguntaDeSegunda> findAllByOrderByOrdemAscIdAsc();

}
