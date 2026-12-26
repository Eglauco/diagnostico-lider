package br.com.diagnosticolider.portal;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface AcessoDoMentorRepository extends JpaRepository<AcessoDoMentor, Long> {

	Optional<AcessoDoMentor> findByMentorId(Long mentorId);

	Optional<AcessoDoMentor> findByEmail(String email);

}
