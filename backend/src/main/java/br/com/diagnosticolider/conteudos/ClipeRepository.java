package br.com.diagnosticolider.conteudos;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import br.com.diagnosticolider.conteudos.videos.Provedor;

interface ClipeRepository extends JpaRepository<Clipe, Long> {

	/** Os clipes sem a imagem na S3 (ela não veio na hora de adicionar): a cópia de hora em hora tenta de novo. */
	@Query("select c from Clipe c where c.video.provedor = :provedor and c.miniatura is null")
	List<Clipe> semMiniatura(Provedor provedor);

	@Modifying
	@Query("update Clipe c set c.miniatura = :chave where c.id = :id and c.miniatura is null")
	int definirMiniatura(Long id, String chave);

}
