package br.com.diagnosticolider.conteudos;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface AulaRepository extends JpaRepository<Aula, Long> {

	/** Uma aula com vídeo e sem a miniatura na S3. */
	interface SemMiniatura {

		Long getId();

		String getVimeoId();

		String getVimeoHash();

	}

	@Query("select a.id as id, a.vimeoId as vimeoId, a.vimeoHash as vimeoHash from Aula a where a.vimeoId is not null and a.miniatura is null")
	List<SemMiniatura> semMiniatura();

	@Modifying
	@Query("update Aula a set a.miniatura = :chave where a.id in :ids and a.miniatura is null")
	int definirMiniatura(Collection<Long> ids, String chave);

	boolean existsByMiniatura(String miniatura);

	/** As miniaturas que já estão na S3 para um vídeo (as aulas do mesmo vídeo usam a mesma). */
	@Query("select distinct a.miniatura from Aula a where a.vimeoId = :vimeoId and a.miniatura is not null")
	List<String> miniaturasDoVideo(String vimeoId);

}
