package br.com.diagnosticolider.conteudos;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import br.com.diagnosticolider.conteudos.videos.Provedor;
import br.com.diagnosticolider.conteudos.videos.Video;

interface AulaRepository extends JpaRepository<Aula, Long> {

	/** Uma aula com vídeo e sem a miniatura na S3. */
	interface SemMiniatura {

		Long getId();

		Video getVideo();

	}

	@Query("select a.id as id, a.video as video from Aula a where a.video.provedor = :provedor and a.miniatura is null")
	List<SemMiniatura> semMiniatura(Provedor provedor);

	@Modifying
	@Query("update Aula a set a.miniatura = :chave where a.id in :ids and a.miniatura is null")
	int definirMiniatura(Collection<Long> ids, String chave);

	boolean existsByMiniatura(String miniatura);

}
