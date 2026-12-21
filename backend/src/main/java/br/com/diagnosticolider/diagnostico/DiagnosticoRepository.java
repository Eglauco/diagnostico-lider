package br.com.diagnosticolider.diagnostico;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.empresa.ContagemCargo;

public interface DiagnosticoRepository extends JpaRepository<Diagnostico, UUID>, JpaSpecificationExecutor<Diagnostico> {

	@Transactional
	@Modifying(clearAutomatically = true)
	@Query("update Diagnostico d set d.statusEmail = :status, d.emailEnviadoEm = :enviadoEm where d.id = :id")
	int atualizarStatusEmail(UUID id, StatusEmail status, Instant enviadoEm);

	/** Lista do painel: já traz campanha, empresa e faixa para não fazer uma consulta por linha. */
	@Override
	@EntityGraph(attributePaths = { "campanha", "empresa", "faixa", "cargo" })
	Page<Diagnostico> findAll(Specification<Diagnostico> filtro, Pageable pagina);

	/** A lista do painel inteira (exportação), com o mesmo carregamento antecipado. */
	@Override
	@EntityGraph(attributePaths = { "campanha", "empresa", "faixa", "cargo" })
	List<Diagnostico> findAll(Specification<Diagnostico> filtro, Sort ordem);

	@Query("""
			select new br.com.diagnosticolider.diagnostico.LinhaResumo(d.status, f.codigo, d.pontuacao)
			from Diagnostico d left join d.faixa f
			where d.inativadoEm is null
			""")
	List<LinhaResumo> resumoGeral();

	@Query("""
			select new br.com.diagnosticolider.diagnostico.LinhaResumo(d.status, f.codigo, d.pontuacao)
			from Diagnostico d left join d.faixa f
			where d.campanha.codigo = :campanha and d.inativadoEm is null
			""")
	List<LinhaResumo> resumoDaCampanha(String campanha);

	@Query("""
			select new br.com.diagnosticolider.diagnostico.LinhaResumo(d.status, f.codigo, d.pontuacao)
			from Diagnostico d left join d.faixa f
			where d.campanha.codigo = :campanha and d.cargo.id = :cargo and d.inativadoEm is null
			""")
	List<LinhaResumo> resumoDaCampanhaNoCargo(String campanha, Long cargo);

	@Query("""
			select new br.com.diagnosticolider.diagnostico.LinhaResumo(d.status, f.codigo, d.pontuacao)
			from Diagnostico d left join d.faixa f
			where d.campanha.codigo = :campanha and d.cargoOutro = true and d.inativadoEm is null
			""")
	List<LinhaResumo> resumoDaCampanhaOutroCargo(String campanha);

	/** Quantos diagnósticos do link escolheram cada cargo (para os filtros do painel). */
	@Query("""
			select new br.com.diagnosticolider.empresa.ContagemCargo(c.id, count(d))
			from Diagnostico d join d.cargo c
			where d.campanha.codigo = :campanha and d.inativadoEm is null
			group by c.id
			""")
	List<ContagemCargo> contagemPorCargoDaCampanha(String campanha);

	long countByCampanhaCodigoAndCargoOutroTrueAndInativadoEmIsNull(String campanha);

	@Query("""
			select new br.com.diagnosticolider.diagnostico.ContagemPorCampanha(c.codigo, count(d))
			from Diagnostico d join d.campanha c
			where d.inativadoEm is null
			group by c.codigo
			""")
	List<ContagemPorCampanha> contagemPorCampanha();

	@Query("""
			select new br.com.diagnosticolider.diagnostico.LinhaResumo(d.status, f.codigo, d.pontuacao)
			from Diagnostico d left join d.faixa f
			where d.empresa.id = :empresa and d.inativadoEm is null
			""")
	List<LinhaResumo> resumoDaEmpresa(Long empresa);

	@Query("""
			select new br.com.diagnosticolider.diagnostico.ContagemPorEmpresa(e.id, count(d),
				sum(case when d.status = br.com.diagnosticolider.diagnostico.StatusDiagnostico.CONCLUIDO then 1 else 0 end),
				max(d.iniciadoEm),
				avg(case when d.status = br.com.diagnosticolider.diagnostico.StatusDiagnostico.CONCLUIDO then d.pontuacao end))
			from Diagnostico d join d.empresa e
			where d.inativadoEm is null
			group by e.id
			""")
	List<ContagemPorEmpresa> contagemPorEmpresa();

	/** Diagnósticos (ativos) de uma empresa; as respostas e dimensões vêm em lote, pelo batch fetch. */
	@EntityGraph(attributePaths = { "faixa", "versao", "cargo" })
	List<Diagnostico> findByEmpresaIdAndStatusAndInativadoEmIsNull(Long empresa, StatusDiagnostico status);

	long countByEmpresaIdAndStatusAndInativadoEmIsNull(Long empresa, StatusDiagnostico status);

	/** As respostas de uma pessoa (pelo e-mail) nos links de uma empresa, a mais antiga primeiro. */
	@Query("select d from Diagnostico d where d.empresa.id = :empresaId and lower(d.respondente.email) = lower(:email) order by d.iniciadoEm, d.id")
	List<Diagnostico> daEmpresaPorEmail(Long empresaId, String email);

	/** Os concluídos ativos de uma empresa, só o id: a base da foto do resultado. */
	@Query("""
			select d.id from Diagnostico d
			where d.empresa.id = :empresa and d.inativadoEm is null
			  and d.status = br.com.diagnosticolider.diagnostico.StatusDiagnostico.CONCLUIDO
			""")
	List<UUID> concluidosAtivos(Long empresa);

	/**
	 * De onde veio o líder de cada diagnóstico (planilha, cadastro manual ou link), pelo cadastro de
	 * líderes. Quem não está no cadastro (tentativa substituída, por exemplo) fica de fora.
	 */
	@Query("select c.diagnostico.id, c.origem from Convite c where c.diagnostico.id in :ids")
	List<Object[]> origensDosDiagnosticos(java.util.Collection<UUID> ids);

	/**
	 * Quantos diagnósticos ativos de cada empresa batem com a busca (nome, e-mail ou empresa
	 * informada): o "também encontrado em" do Diagnóstico Geral. Mais resultados primeiro.
	 */
	@Query("""
			select e.id, e.nome, count(d) from Diagnostico d join d.campanha c join c.empresa e
			where d.inativadoEm is null
			  and (lower(d.respondente.nome) like :termo escape '\\'
			    or lower(d.respondente.email) like :termo escape '\\'
			    or lower(d.respondente.empresaInformada) like :termo escape '\\')
			group by e.id, e.nome
			order by count(d) desc, e.nome
			""")
	List<Object[]> encontradosNasEmpresas(String termo);

	/** Os diagnósticos de uma foto do resultado; respostas e dimensões vêm em lote, pelo batch fetch. */
	@EntityGraph(attributePaths = { "faixa", "versao", "cargo" })
	List<Diagnostico> findByIdIn(java.util.Collection<UUID> ids);

	/**
	 * Portal do Líder: quem concluiu o diagnóstico individual (o link geral, sem empresa) com este e-mail cria o acesso. O
	 * diagnóstico pela empresa não libera o portal (desde 20/12/2026).
	 */
	@Query("""
			select count(d) > 0 from Diagnostico d
			where lower(d.respondente.email) = lower(:email)
			  and d.empresa is null
			  and d.status = br.com.diagnosticolider.diagnostico.StatusDiagnostico.CONCLUIDO
			""")
	boolean concluiuIndividualComEmail(String email);

	/** Portal do Líder: os diagnósticos concluídos do e-mail, do mais recente ao mais antigo (a faixa e a dimensão mais fraca saem do primeiro). */
	@Query("""
			select d from Diagnostico d
			where lower(d.respondente.email) = lower(:email)
			  and d.status = br.com.diagnosticolider.diagnostico.StatusDiagnostico.CONCLUIDO
			order by d.concluidoEm desc, d.id
			""")
	List<Diagnostico> concluidosDoEmail(String email);

	long countByEmpresaIdAndInativadoEmIsNull(Long empresa);

	@Query("""
			select new br.com.diagnosticolider.diagnostico.MediaGeral(avg(d.pontuacao), count(d))
			from Diagnostico d
			where d.status = br.com.diagnosticolider.diagnostico.StatusDiagnostico.CONCLUIDO and d.inativadoEm is null
			""")
	MediaGeral mediaGeral();

	@Query("""
			select new br.com.diagnosticolider.diagnostico.MediaDimensao(dd.dimensao.codigo, avg(dd.pontuacao))
			from DiagnosticoDimensao dd
			where dd.diagnostico.inativadoEm is null
			group by dd.dimensao.codigo
			""")
	List<MediaDimensao> mediaGeralPorDimensao();

}
