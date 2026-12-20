package br.com.diagnosticolider.portal;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface IndicacaoPortalRepository extends JpaRepository<IndicacaoPortal, Long> {

	Optional<IndicacaoPortal> findByEmpresaIdAndEmailAndConteudo(Long empresaId, String email, String conteudo);

	List<IndicacaoPortal> findByEmpresaId(Long empresaId);

	List<IndicacaoPortal> findByEmailOrderByIndicadaEmDesc(String email);

	long deleteByEmpresaIdAndEmailAndConteudo(Long empresaId, String email, String conteudo);

	// As indicações do painel aos líderes sem empresa (empresa nula).

	Optional<IndicacaoPortal> findByEmpresaIdIsNullAndEmailAndConteudo(String email, String conteudo);

	List<IndicacaoPortal> findByEmpresaIdIsNull();

	long deleteByEmpresaIdIsNullAndEmailAndConteudo(String email, String conteudo);

	long deleteByEmailAndConteudo(String email, String conteudo);

}
