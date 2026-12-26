package br.com.diagnosticolider.conteudos;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface ClipeRepository extends JpaRepository<Clipe, Long> {

	/** Os clipes sem a miniatura na S3 (o Vimeo não deu na hora de adicionar): a cópia de hora em hora tenta de novo. */
	List<Clipe> findByMiniaturaIsNull();

	@Modifying
	@Query("update Clipe c set c.miniatura = :chave where c.id = :id and c.miniatura is null")
	int definirMiniatura(Long id, String chave);

}
