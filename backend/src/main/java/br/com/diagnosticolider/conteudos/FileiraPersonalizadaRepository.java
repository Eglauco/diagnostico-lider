package br.com.diagnosticolider.conteudos;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

interface FileiraPersonalizadaRepository extends JpaRepository<FileiraPersonalizada, Long> {

	List<FileiraPersonalizada> findByConteudosContains(Conteudo conteudo);

}
