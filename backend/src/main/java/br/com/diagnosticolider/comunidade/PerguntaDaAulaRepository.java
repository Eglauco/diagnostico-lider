package br.com.diagnosticolider.comunidade;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface PerguntaDaAulaRepository extends JpaRepository<PerguntaDaAula, Long> {

	/** As perguntas de uma aula que ainda estão nela (a ordem da tela sai do {@link PerguntasAoMentor}). */
	List<PerguntaDaAula> findByConteudoAndAulaAndApagadaEmIsNull(String conteudo, String aula);

	/** As suas perguntas, das mais novas para as mais antigas. */
	List<PerguntaDaAula> findByContaIdAndApagadaEmIsNullOrderByCriadoEmDescIdDesc(Long contaId);

	/** A fila do painel: as perguntas sem resposta, das mais antigas para as mais novas. */
	List<PerguntaDaAula> findByRespostaIdIsNullAndApagadaEmIsNullOrderByCriadoEmAscIdAsc();

	List<PerguntaDaAula> findByConteudoAndRespostaIdIsNullAndApagadaEmIsNullOrderByCriadoEmAscIdAsc(String conteudo);

	/** As perguntas que as respostas dadas cobrem. */
	List<PerguntaDaAula> findByRespostaIdInOrderByCriadoEmAscIdAsc(Collection<Long> respostas);

	long countByRespostaIdIsNullAndApagadaEmIsNull();

}
