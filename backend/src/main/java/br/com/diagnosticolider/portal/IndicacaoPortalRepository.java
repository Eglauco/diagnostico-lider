package br.com.diagnosticolider.portal;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface IndicacaoPortalRepository extends JpaRepository<IndicacaoPortal, Long> {

	Optional<IndicacaoPortal> findByEmailAndConteudo(String email, String conteudo);

	List<IndicacaoPortal> findByEmailOrderByIndicadaEmDesc(String email);

	long deleteByEmailAndConteudo(String email, String conteudo);

}
