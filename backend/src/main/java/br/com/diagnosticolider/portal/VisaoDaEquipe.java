package br.com.diagnosticolider.portal;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import jakarta.persistence.EntityManager;

/**
 * O que a equipe do painel escolhe ao entrar no Portal do Líder: qual empresa quer ver (ou os líderes sem empresa),
 * com quantos líderes de cada uma têm conta no portal. A escolha fica no acesso ({@link PortalService#verComo}).
 */
@Service
public class VisaoDaEquipe {

	/** Uma empresa da lista. lideres: os líderes dela com conta ativa no portal (a empresa do diagnóstico que vale). */
	public record Opcao(Long id, String nome, long lideres) {
	}

	/** As empresas por nome e quantos líderes sem empresa têm conta. */
	public record Opcoes(List<Opcao> empresas, long semEmpresa) {
	}

	private final EmpresaRepository empresas;

	private final EntityManager em;

	VisaoDaEquipe(EmpresaRepository empresas, EntityManager em) {
		this.empresas = empresas;
		this.em = em;
	}

	@Transactional(readOnly = true)
	public Opcoes opcoes(PortalService.Pessoa pessoa) {
		if (!pessoa.equipe()) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN,
					"Só a equipe do painel escolhe a empresa: o portal já mostra a da sua conta.");
		}
		Map<Long, Long> porEmpresa = new HashMap<>();
		long semEmpresa = 0;
		// A empresa de cada líder é a do diagnóstico mais recente que vale, como no ranking e na comunidade. Quem é da
		// equipe do painel não conta como líder.
		@SuppressWarnings("unchecked")
		List<Object[]> linhas = em.createNativeQuery("""
				with grupo as (
				    select distinct on (lower(d.email)) lower(d.email) as email, d.empresa_id
				    from diagnostico d
				    where d.status = 'CONCLUIDO'
				    order by lower(d.email), (d.substituido_por is null) desc, d.concluido_em desc, d.id
				)
				select g.empresa_id, count(*)
				from grupo g
				join portal_conta c on lower(c.email) = g.email and c.ativa
				where not exists (select 1 from usuario u where lower(u.email) = g.email)
				group by g.empresa_id
				""").getResultList();
		for (Object[] l : linhas) {
			long quantos = ((Number) l[1]).longValue();
			if (l[0] == null) {
				semEmpresa = quantos;
			}
			else {
				porEmpresa.put(((Number) l[0]).longValue(), quantos);
			}
		}
		List<Opcao> lista = empresas.findAll(Sort.by(Sort.Order.asc("nome").ignoreCase()))
			.stream()
			.map(e -> new Opcao(e.getId(), e.getNome(), porEmpresa.getOrDefault(e.getId(), 0L)))
			.toList();
		return new Opcoes(lista, semEmpresa);
	}

}
