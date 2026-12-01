package br.com.diagnosticolider.portal;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface AcessoPortalRepository extends JpaRepository<AcessoPortal, Long> {

	Optional<AcessoPortal> findByTokenHash(String tokenHash);

}
