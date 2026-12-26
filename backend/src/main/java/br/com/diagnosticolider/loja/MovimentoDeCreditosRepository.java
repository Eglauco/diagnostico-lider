package br.com.diagnosticolider.loja;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface MovimentoDeCreditosRepository extends JpaRepository<MovimentoDeCreditos, Long> {

	List<MovimentoDeCreditos> findByContaIdOrderByEmAscIdAsc(Long contaId);

	@Query("select coalesce(sum(m.valor), 0) from MovimentoDeCreditos m where m.contaId = :conta")
	int soma(Long conta);

	/**
	 * As boas-vindas (30 créditos, uma vez por conta) de quem já concluiu um conteúdo, na data do primeiro
	 * conteúdo. conta: uma conta só, ou nula para todas (o agendador). A chave única não deixa repetir.
	 */
	@Modifying
	@Query(nativeQuery = true, value = """
			insert into loja_movimento (conta_id, tipo, valor, titulo, detalhe, em)
			select p.conta_id, 'BOAS_VINDAS', :valor, 'Boas-vindas', 'Pelo seu primeiro conteúdo concluído', min(p.ganho_em)
			from portal_ponto p
			where p.tipo = 'CONTEUDO' and (cast(:conta as bigint) is null or p.conta_id = :conta)
			group by p.conta_id
			on conflict (conta_id) where tipo = 'BOAS_VINDAS' do nothing
			""")
	int darBoasVindas(Long conta, int valor);

	/** Os créditos que vieram dos pontos (para o resumo do painel): a soma de cada conta, já dividida. teste: só as contas de teste. */
	@Query(nativeQuery = true, value = """
			select coalesce(sum(t.creditos), 0) from (
			    select sum(p.pontos) / :porCredito as creditos from portal_ponto p
			    join portal_conta c on c.id = p.conta_id and c.teste = :teste group by p.conta_id
			) t
			""")
	long creditosDosPontos(int porCredito, boolean teste);

	@Query("""
			select coalesce(sum(m.valor), 0) from MovimentoDeCreditos m
			where exists (select 1 from ContaPortal c where c.id = m.contaId and c.teste = :teste)
			""")
	long somaDeTodos(boolean teste);

	@Query("select coalesce(sum(m.valor), 0) from MovimentoDeCreditos m where m.tipo = :tipo and m.em >= :desde")
	long somaDoTipoDesde(MovimentoDeCreditos.Tipo tipo, Instant desde);

}
