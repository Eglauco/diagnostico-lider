package br.com.diagnosticolider.comunidade;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface MembroDaComunidadeRepository extends JpaRepository<MembroDaComunidade, Long> {

	Optional<MembroDaComunidade> findByCodigo(String codigo);

}
