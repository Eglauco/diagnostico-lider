package br.com.diagnosticolider.conteudos;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface TemaRepository extends JpaRepository<Tema, Long> {

	Optional<Tema> findFirstByNomeIgnoreCase(String nome);

}
