package br.com.diagnosticolider.portal;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface CodigoPortalRepository extends JpaRepository<CodigoPortal, Long> {

	/** O código mais recente do e-mail para aquela finalidade (só ele vale). */
	Optional<CodigoPortal> findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(String email,
			FinalidadeCodigo finalidade);

}
