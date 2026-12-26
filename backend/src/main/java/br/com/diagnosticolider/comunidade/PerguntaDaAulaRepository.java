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

/** Toda consulta que mostra perguntas deixa de fora as apagadas por quem perguntou e as que a moderação tirou do ar. */
interface PerguntaDaAulaRepository extends JpaRepository<PerguntaDaAula, Long> {

	/** As perguntas de uma aula (a ordem da tela sai do {@link PerguntasAoMentor}). */
	@Query("""
			select p from PerguntaDaAula p
			where p.conteudo = :conteudo and p.aula = :aula and p.apagadaEm is null and p.ocultaEm is null
			""")
	List<PerguntaDaAula> daAula(@Param("conteudo") String conteudo, @Param("aula") String aula);

	/** As perguntas de uma pessoa, das mais novas para as mais antigas. */
	@Query("""
			select p from PerguntaDaAula p
			where p.contaId = :conta and p.apagadaEm is null and p.ocultaEm is null
			order by p.criadoEm desc, p.id desc
			""")
	List<PerguntaDaAula> daConta(@Param("conta") Long conta);

	/** A fila do painel: as perguntas sem resposta, das mais antigas para as mais novas. */
	@Query("""
			select p from PerguntaDaAula p
			where p.respostaId is null and p.apagadaEm is null and p.ocultaEm is null
			order by p.criadoEm, p.id
			""")
	List<PerguntaDaAula> semResposta();

	@Query("""
			select p from PerguntaDaAula p
			where p.conteudo = :conteudo and p.respostaId is null and p.apagadaEm is null and p.ocultaEm is null
			order by p.criadoEm, p.id
			""")
	List<PerguntaDaAula> semRespostaNoConteudo(@Param("conteudo") String conteudo);

	/** As perguntas ao mentor sem resposta nos conteúdos dele, na comunidade em que ele está. */
	@Query("""
			select p from PerguntaDaAula p
			where p.comunidade = :comunidade and p.conteudo in :conteudos and p.respostaId is null and p.apagadaEm is null and p.ocultaEm is null
			  and p.destino = br.com.diagnosticolider.comunidade.DestinoDaPergunta.MENTOR
			order by p.criadoEm, p.id
			""")
	List<PerguntaDaAula> esperandoOMentor(@Param("comunidade") String comunidade, @Param("conteudos") Collection<String> conteudos);

	/** As conversas: cada primeira pergunta e as que vieram depois, na ordem. */
	@Query("""
			select p from PerguntaDaAula p
			where (p.id in :raizes or p.continuaDeId in :raizes) and p.apagadaEm is null and p.ocultaEm is null
			order by p.criadoEm, p.id
			""")
	List<PerguntaDaAula> conversas(@Param("raizes") Collection<Long> raizes);

	/** Uma conversa inteira, com as apagadas e as escondidas (para a moderação tirar do ar ou devolver). */
	@Query("select p from PerguntaDaAula p where p.id = :raiz or p.continuaDeId = :raiz order by p.criadoEm, p.id")
	List<PerguntaDaAula> conversaInteira(@Param("raiz") Long raiz);

	/** A pergunta travada até o fim da transação: dois mentores (ou o mentor e a equipe) não respondem juntos. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select p from PerguntaDaAula p where p.id = :id")
	Optional<PerguntaDaAula> travar(@Param("id") Long id);

	/** As perguntas sem resposta que chegaram a quem responde depois de uma hora e até outra, da mais antiga à mais nova. */
	@Query("""
			select p from PerguntaDaAula p
			where p.respostaId is null and p.apagadaEm is null and p.ocultaEm is null and p.chegouEm > :desde and p.chegouEm <= :ate
			order by p.chegouEm, p.id
			""")
	List<PerguntaDaAula> semRespostaQueChegaram(@Param("desde") Instant desde, @Param("ate") Instant ate);

	/** As perguntas que esperam um mentor desde antes de uma hora e ainda não tiveram lembrete (travadas: um servidor só). */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("""
			select p from PerguntaDaAula p
			where p.respostaId is null and p.apagadaEm is null and p.ocultaEm is null and p.lembradaEm is null and p.chegouEm <= :antes
			  and p.destino = br.com.diagnosticolider.comunidade.DestinoDaPergunta.MENTOR
			order by p.chegouEm, p.id
			""")
	List<PerguntaDaAula> paradas(@Param("antes") Instant antes);

	/** As perguntas que as respostas dadas cobrem (aqui, todas: quem mostra confere {@link PerguntaDaAula#visivel}). */
	List<PerguntaDaAula> findByRespostaIdInOrderByCriadoEmAscIdAsc(Collection<Long> respostas);

}
