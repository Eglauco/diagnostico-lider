package br.com.diagnosticolider.portal;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface CertificadoPortalRepository extends JpaRepository<CertificadoPortal, Long> {

	Optional<CertificadoPortal> findByCodigo(String codigo);

	boolean existsByCodigo(String codigo);

	Optional<CertificadoPortal> findByContaIdAndConteudo(Long contaId, String conteudo);

	/** Os certificados da conta, do mais recente para o mais antigo. */
	List<CertificadoPortal> findByContaIdOrderByConcluidoEmDescIdDesc(Long contaId);

	List<CertificadoPortal> findByContaIdIn(Collection<Long> contas);

}
