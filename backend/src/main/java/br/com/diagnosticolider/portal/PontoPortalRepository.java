package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface PontoPortalRepository extends JpaRepository<PontoPortal, Long> {

	/** Todas as conquistas da conta, da mais antiga para a mais nova (os créditos somam todas). */
	List<PontoPortal> findByContaIdOrderByGanhoEmAscIdAsc(Long contaId);

	/**
	 * Quem pontuou no mês num grupo, já em ordem: mais pontos primeiro e, no empate, quem chegou antes
	 * (a última conquista do mês mais cedo). empresa: o id da empresa ou 0 para os líderes sem empresa. O
	 * grupo de cada líder é a empresa do diagnóstico concluído mais recente que vale (o que não foi trocado
	 * por outra resposta), como no Portal do Líder. Fora: contas desativadas, a equipe do painel e, no
	 * ranking de uma empresa, os gestores dela.
	 *
	 * Cada linha: conta_id, nome, nome_no_ranking, pontos, chegou (a última conquista do mês), e-mail.
	 */
	@Query(nativeQuery = true, value = """
			with soma as (
			    select p.conta_id, sum(p.pontos) as pontos, max(p.ganho_em) as chegou
			    from portal_ponto p
			    where p.ganho_em >= :inicio and p.ganho_em < :fim
			    group by p.conta_id
			    having sum(p.pontos) > 0
			), contas as (
			    select s.conta_id, s.pontos, s.chegou, c.nome, c.nome_no_ranking, lower(c.email) as email
			    from soma s
			    join portal_conta c on c.id = s.conta_id and c.ativa
			), grupo as (
			    select distinct on (lower(d.email)) lower(d.email) as email, d.empresa_id
			    from diagnostico d
			    where d.status = 'CONCLUIDO' and lower(d.email) in (select email from contas)
			    order by lower(d.email), (d.substituido_por is null) desc, d.concluido_em desc, d.id
			)
			select c.conta_id, c.nome, c.nome_no_ranking, c.pontos, c.chegou, c.email
			from contas c
			join grupo g on g.email = c.email
			where coalesce(g.empresa_id, 0) = :empresa
			  and not exists (select 1 from usuario u where lower(u.email) = c.email)
			  and not exists (select 1 from empresa_gestor eg where eg.empresa_id = :empresa and lower(eg.email) = c.email)
			order by c.pontos desc, c.chegou asc, c.conta_id asc
			""")
	List<Object[]> colocados(Instant inicio, Instant fim, long empresa);

	/**
	 * As contas ativas que tiveram atividade (tempo assistido, avaliação, certificado ou o estado do portal)
	 * depois da última conferência dos pontos, a partir de {@code desde} (o começo dos pontos), as mais
	 * antigas na fila primeiro. O tempo assistido conta pela hora: a hora em andamento continua na fila até
	 * acabar.
	 */
	@Query(nativeQuery = true, value = """
			select c.id
			from portal_conta c
			where c.ativa
			  and (exists (select 1 from portal_uso u
			               where u.conta_id = c.id
			                 and u.hora >= date_trunc('hour', greatest(coalesce(c.pontos_conferidos_em, :desde), :desde)))
			    or exists (select 1 from portal_tentativa t
			               where t.conta_id = c.id and t.terminada_em >= greatest(coalesce(c.pontos_conferidos_em, :desde), :desde))
			    or exists (select 1 from portal_certificado ce
			               where ce.conta_id = c.id and ce.emitido_em >= greatest(coalesce(c.pontos_conferidos_em, :desde), :desde))
			    or exists (select 1 from portal_estado e
			               where e.conta_id = c.id and e.atualizado_em >= greatest(coalesce(c.pontos_conferidos_em, :desde), :desde)))
			order by c.pontos_conferidos_em asc nulls first, c.id
			limit :limite
			""")
	List<Long> paraConferir(Instant desde, int limite);

}
