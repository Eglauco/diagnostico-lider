package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface PontoPortalRepository extends JpaRepository<PontoPortal, Long> {

	/** Todas as conquistas da conta, da mais antiga para a mais nova (os créditos somam todas). */
	List<PontoPortal> findByContaIdOrderByGanhoEmAscIdAsc(Long contaId);

	/**
	 * Quem pontuou no mês, no ranking de todos os líderes do portal (desde 19/12/2026), já em ordem: mais pontos primeiro e, no empate, quem chegou antes (a última conquista do mês mais
	 * cedo). Só quem fez o diagnóstico ou se cadastrou pelo app Liderança Adulta (que não pede o diagnóstico, V52). Sem empresa nenhuma: desde 20/12/2026 o líder do portal não tem vínculo com
	 * empresa (nem no painel). Fora: contas desativadas e a equipe do painel
	 * (desde 21/12/2026 estar na lista de gestores de uma empresa não tira ninguém: o gestor não tem mais o portal).
	 *
	 * Serve ao mês e ao ano (o período vai de {@code inicio} a {@code fim}). teste: o ranking das contas de teste (V64), que é outro: os
	 * líderes de verdade nunca aparecem com elas.
	 *
	 * Cada linha: conta_id, nome, nome_no_ranking, pontos, chegou (a última conquista do período), e-mail, o código do
	 * perfil na comunidade (nulo: sem perfil que os outros vejam,
	 * porque não aceitou os combinados ou foi ocultado pela moderação) e a chave da foto de perfil (nula: sem foto).
	 */
	@Query(nativeQuery = true, value = """
			with soma as (
			    select p.conta_id, sum(p.pontos) as pontos, max(p.ganho_em) as chegou
			    from portal_ponto p
			    where p.ganho_em >= :inicio and p.ganho_em < :fim
			    group by p.conta_id
			    having sum(p.pontos) > 0
			), contas as (
			    select s.conta_id, s.pontos, s.chegou, c.nome, c.nome_no_ranking, lower(c.email) as email, c.foto,
			           c.cadastro_pelo_app
			    from soma s
			    join portal_conta c on c.id = s.conta_id and c.ativa and c.teste = :teste
			)
			select c.conta_id, c.nome, c.nome_no_ranking, c.pontos, c.chegou, c.email, m.codigo as perfil, c.foto
			from contas c
			left join comunidade_membro m on m.conta_id = c.conta_id
			     and m.aceitou_regras_em is not null and m.oculto_em is null
			where (c.cadastro_pelo_app
			       or exists (select 1 from diagnostico d where d.status = 'CONCLUIDO' and lower(d.email) = c.email))
			  and not exists (select 1 from usuario u where lower(u.email) = c.email)
			  and not exists (select 1 from mentor_acesso ma where ma.email = c.email and ma.ativo)
			order by c.pontos desc, c.chegou asc, c.conta_id asc
			""")
	List<Object[]> colocados(Instant inicio, Instant fim, boolean teste);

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
