package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface RespostaDoMentorRepository extends JpaRepository<RespostaDoMentor, Long> {

	/** As respostas dadas desde a data, das mais novas para as mais antigas. */
	List<RespostaDoMentor> findByRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(Instant desde);

	List<RespostaDoMentor> findByConteudoAndRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(String conteudo, Instant desde);

}
