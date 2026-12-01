package br.com.diagnosticolider.palco;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface PalcoRespostaRepository extends JpaRepository<PalcoResposta, UUID> {

	@EntityGraph(attributePaths = { "palco", "faixa" })
	Optional<PalcoResposta> findByIdAndPalcoId(UUID id, Long palcoId);

	/** Todas as respostas do palco, a mais recente primeiro, com as escolhas (para a planilha). */
	@EntityGraph(attributePaths = { "faixa", "escolhas" })
	@Query("select r from PalcoResposta r where r.palco.id = :palcoId order by r.respondidoEm desc")
	List<PalcoResposta> doPalco(Long palcoId);

	/** O que o telão desenha, na ordem de chegada: id, pontuação e código da faixa. */
	@Query("""
			select r.id, r.pontuacao, f.codigo from PalcoResposta r join r.faixa f
			where r.palco.id = :palcoId
			order by r.respondidoEm, r.id""")
	List<Object[]> pontosDoTelao(Long palcoId);

	/** Quantas pessoas escolheram cada opção (opção → quantas). */
	@Query(value = """
			select o.opcao_id, count(*) from palco_resposta_opcao o
			join palco_resposta r on r.id = o.resposta_id
			where r.palco_id = :palcoId
			group by o.opcao_id""", nativeQuery = true)
	List<Object[]> escolhasDoTelao(Long palcoId);

	/** O resumo de cada palco da empresa por faixa: palco, código da faixa, quantas, soma dos índices. */
	@Query("""
			select r.palco.id, f.codigo, count(r), sum(r.pontuacao) from PalcoResposta r join r.faixa f
			where r.palco.empresa.id = :empresaId
			group by r.palco.id, f.codigo""")
	List<Object[]> resumoDaEmpresa(Long empresaId);

	/** O mesmo resumo de um palco só. */
	@Query("""
			select r.palco.id, f.codigo, count(r), sum(r.pontuacao) from PalcoResposta r join r.faixa f
			where r.palco.id = :palcoId
			group by r.palco.id, f.codigo""")
	List<Object[]> resumoDoPalco(Long palcoId);

	/** Quem respondeu (ou trocou a resposta) depois de um instante: o "no último minuto" do telão. */
	long countByPalcoIdAndRespondidoEmAfter(Long palcoId, Instant desde);

	/** Apaga as respostas do palco (as escolhas saem junto, pela chave com cascade). */
	@Modifying
	@Query(value = "delete from palco_resposta where palco_id = :palcoId", nativeQuery = true)
	int apagarDoPalco(Long palcoId);

}
