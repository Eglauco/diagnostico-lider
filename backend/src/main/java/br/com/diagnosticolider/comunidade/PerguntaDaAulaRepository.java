package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

interface PerguntaDaAulaRepository extends JpaRepository<PerguntaDaAula, Long> {

	/** As perguntas de uma aula que ainda estão nela (a ordem da tela sai do {@link PerguntasAoMentor}). */
	List<PerguntaDaAula> findByConteudoAndAulaAndApagadaEmIsNull(String conteudo, String aula);

	/** As suas perguntas, das mais novas para as mais antigas. */
	List<PerguntaDaAula> findByContaIdAndApagadaEmIsNullOrderByCriadoEmDescIdDesc(Long contaId);

	/** A fila do painel: as perguntas sem resposta, das mais antigas para as mais novas. */
	List<PerguntaDaAula> findByRespostaIdIsNullAndApagadaEmIsNullOrderByCriadoEmAscIdAsc();

	List<PerguntaDaAula> findByConteudoAndRespostaIdIsNullAndApagadaEmIsNullOrderByCriadoEmAscIdAsc(String conteudo);

	/** As perguntas ao mentor sem resposta em alguns conteúdos (a fila dele). */
	List<PerguntaDaAula> findByConteudoInAndDestinoAndRespostaIdIsNullAndApagadaEmIsNullOrderByCriadoEmAscIdAsc(Collection<String> conteudos,
			DestinoDaPergunta destino);

	long countByConteudoInAndDestinoAndRespostaIdIsNullAndApagadaEmIsNull(Collection<String> conteudos, DestinoDaPergunta destino);

	/** As conversas inteiras: cada primeira pergunta e as que vieram depois, na ordem. */
	@Query("""
			select p from PerguntaDaAula p
			where (p.id in :raizes or p.continuaDeId in :raizes) and p.apagadaEm is null
			order by p.criadoEm, p.id
			""")
	List<PerguntaDaAula> conversas(@Param("raizes") Collection<Long> raizes);

	/** A pergunta travada até o fim da transação: dois mentores (ou o mentor e a equipe) não respondem juntos. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select p from PerguntaDaAula p where p.id = :id")
	Optional<PerguntaDaAula> travar(@Param("id") Long id);

	/** As perguntas sem resposta que chegaram a quem responde depois de uma hora e até outra, da mais antiga à mais nova. */
	@Query("""
			select p from PerguntaDaAula p
			where p.respostaId is null and p.apagadaEm is null and p.chegouEm > :desde and p.chegouEm <= :ate
			order by p.chegouEm, p.id
			""")
	List<PerguntaDaAula> semRespostaQueChegaram(@Param("desde") Instant desde, @Param("ate") Instant ate);

	/** As perguntas que esperam um mentor desde antes de uma hora e ainda não tiveram lembrete (travadas: um servidor só). */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("""
			select p from PerguntaDaAula p
			where p.respostaId is null and p.apagadaEm is null and p.lembradaEm is null and p.chegouEm <= :antes
			  and p.destino = br.com.diagnosticolider.comunidade.DestinoDaPergunta.MENTOR
			order by p.chegouEm, p.id
			""")
	List<PerguntaDaAula> paradas(@Param("antes") Instant antes);

	/** As perguntas que as respostas dadas cobrem. */
	List<PerguntaDaAula> findByRespostaIdInOrderByCriadoEmAscIdAsc(Collection<Long> respostas);

}
