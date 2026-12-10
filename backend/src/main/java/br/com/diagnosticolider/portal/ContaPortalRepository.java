package br.com.diagnosticolider.portal;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface ContaPortalRepository extends JpaRepository<ContaPortal, Long> {

	Optional<ContaPortal> findByEmail(String email);

	boolean existsByEmail(String email);

	List<ContaPortal> findByEmailIn(Collection<String> emails);

}
