package br.com.diagnosticolider.conteudos;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.conteudos.videos.Provedor;
import br.com.diagnosticolider.conteudos.videos.Video;

/**
 * As imagens que faltam na S3: as das aulas e dos clipes que a Panda Video não deu na hora de colar o link. Roda ao subir (sem segurar a
 * subida) e de hora em hora. A de um vídeo de aula é copiada uma vez, e a mesma chave vale para todas as aulas dele; cada clipe tem a sua, em pé.
 */
@Component
class MiniaturasDasAulas {

	private static final Logger log = LoggerFactory.getLogger(MiniaturasDasAulas.class);

	private final AulaRepository aulas;

	private final ClipeRepository clipes;

	private final VideosDoCatalogo videos;

	private final TransactionTemplate transacao;

	MiniaturasDasAulas(AulaRepository aulas, ClipeRepository clipes, VideosDoCatalogo videos, TransactionTemplate transacao) {
		this.aulas = aulas;
		this.clipes = clipes;
		this.videos = videos;
		this.transacao = transacao;
	}

	@Async
	@EventListener(ApplicationReadyEvent.class)
	public void aoSubir() {
		copiarAsQueFaltam();
		copiarAsDosClipes();
	}

	@Scheduled(cron = "0 17 * * * *", zone = "America/Sao_Paulo")
	void deHoraEmHora() {
		copiarAsQueFaltam();
		copiarAsDosClipes();
	}

	/** Copia a imagem dos clipes que ficaram sem ela. */
	private synchronized void copiarAsDosClipes() {
		try {
			for (Clipe clipe : clipes.semMiniatura(Provedor.PANDA)) {
				String chave = videos.imagemDoClipe(clipe.getVideo());
				if (chave != null) {
					transacao.executeWithoutResult(s -> clipes.definirMiniatura(clipe.getId(), chave));
				}
			}
		}
		catch (RuntimeException e) {
			log.warn("Imagens dos clipes: a cópia para a S3 falhou e tenta de novo na próxima hora", e);
		}
	}

	/** Copia a miniatura de cada vídeo das aulas sem ela. Devolve quantas aulas ganharam miniatura. */
	synchronized int copiarAsQueFaltam() {
		try {
			Map<Video, List<Long>> porVideo = aulas.semMiniatura(Provedor.PANDA).stream()
				.collect(Collectors.groupingBy(AulaRepository.SemMiniatura::getVideo,
						Collectors.mapping(AulaRepository.SemMiniatura::getId, Collectors.toList())));
			int copiadas = 0;
			for (var video : porVideo.entrySet()) {
				String chave = videos.miniatura(video.getKey());
				if (chave != null) {
					Integer feitas = transacao.execute(s -> aulas.definirMiniatura(video.getValue(), chave));
					copiadas += feitas == null ? 0 : feitas;
				}
			}
			if (copiadas > 0) {
				log.info("Miniaturas das aulas copiadas para a S3: {} aula(s) de {} vídeo(s)", copiadas, porVideo.size());
			}
			return copiadas;
		}
		catch (RuntimeException e) {
			log.warn("Miniaturas das aulas: a cópia para a S3 falhou e tenta de novo na próxima hora", e);
			return 0;
		}
	}

}
