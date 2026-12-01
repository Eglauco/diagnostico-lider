package br.com.diagnosticolider.palco;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface PalcoRepository extends JpaRepository<Palco, Long> {

	@EntityGraph(attributePaths = { "empresa", "versao" })
	Optional<Palco> findByCodigo(String codigo);

	@EntityGraph(attributePaths = { "empresa", "versao" })
	Optional<Palco> findByChaveTelao(String chaveTelao);

	@EntityGraph(attributePaths = { "empresa", "versao" })
	Optional<Palco> findByIdAndEmpresaId(Long id, Long empresaId);

	/** Os palcos da empresa, o mais recente primeiro. */
	@Query("select p from Palco p where p.empresa.id = :empresaId order by p.criadoEm desc, p.id desc")
	List<Palco> daEmpresa(Long empresaId);

	boolean existsByCodigo(String codigo);

	boolean existsByChaveTelao(String chaveTelao);

}
