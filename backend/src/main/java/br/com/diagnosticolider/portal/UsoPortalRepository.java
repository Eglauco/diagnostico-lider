package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface UsoPortalRepository extends JpaRepository<UsoPortal, UsoPortal.Chave> {

	/** Soma o aviso do player na hora e na aula dele (uma hora nunca passa de 3600 segundos). */
	@Modifying
	@Query(nativeQuery = true, value = """
			insert into portal_uso (conta_id, hora, conteudo, aula, aparelho, segundos) values (:conta, :hora, :conteudo, :aula, :aparelho, :segundos)
			on conflict (conta_id, hora, conteudo, aula, aparelho) do update set segundos = least(3600, portal_uso.segundos + excluded.segundos)
			""")
	void somar(Long conta, Instant hora, String conteudo, String aula, String aparelho, int segundos);

	@Query("select u from UsoPortal u where u.chave.contaId in :contas and u.chave.hora >= :desde")
	List<UsoPortal> dasContasDesde(Collection<Long> contas, Instant desde);

	/**
	 * O tempo de cada conta num conteúdo, aula a aula, desde sempre: [conta, aula ("" no tempo de antes de
	 * o player dizer a aula), a primeira hora, a última hora, segundos].
	 */
	@Query("""
			select u.chave.contaId, u.chave.aula, min(u.chave.hora), max(u.chave.hora), sum(u.segundos) from UsoPortal u
			where u.chave.contaId in :contas and u.chave.conteudo = :conteudo group by u.chave.contaId, u.chave.aula
			""")
	List<Object[]> noConteudo(Collection<Long> contas, String conteudo);

	/** O total assistido de cada conta, desde sempre: [conta, segundos]. */
	@Query("select u.chave.contaId, sum(u.segundos) from UsoPortal u where u.chave.contaId in :contas group by u.chave.contaId")
	List<Object[]> totais(Collection<Long> contas);

}
