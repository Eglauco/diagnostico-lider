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

/**
 * As miniaturas que faltam na S3: as aulas de antes da regra (a imagem vinha do CDN do Vimeo) e as aulas e os clipes que
 * o Vimeo não deu na hora de colar o link. Roda ao subir (sem segurar a subida) e de hora em hora. Cada vídeo de aula é
 * copiado uma vez, e a mesma chave vale para todas as aulas dele; cada clipe tem a sua, em pé.
 */
@Component
class MiniaturasDasAulas {

	private static final Logger log = LoggerFactory.getLogger(MiniaturasDasAulas.class);

	private final AulaRepository aulas;

	private final ClipeRepository clipes;

	private final VimeoService vimeo;

	private final TransactionTemplate transacao;

	MiniaturasDasAulas(AulaRepository aulas, ClipeRepository clipes, VimeoService vimeo, TransactionTemplate transacao) {
		this.aulas = aulas;
		this.clipes = clipes;
		this.vimeo = vimeo;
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
			for (Clipe clipe : clipes.findByMiniaturaIsNull()) {
				String chave = vimeo.miniaturaDoClipe(clipe.video());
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
			Map<VimeoService.Video, List<Long>> porVideo = aulas.semMiniatura().stream()
				.collect(Collectors.groupingBy(a -> new VimeoService.Video(a.getVimeoId(), a.getVimeoHash()),
						Collectors.mapping(AulaRepository.SemMiniatura::getId, Collectors.toList())));
			int copiadas = 0;
			for (var video : porVideo.entrySet()) {
				String chave = vimeo.miniatura(video.getKey());
				if (chave != null) {
					Integer feitas = transacao.execute(s -> aulas.definirMiniatura(video.getValue(), chave));
					copiadas += feitas == null ? 0 : feitas;
				}
			}
			if (copiadas > 0) {
				log.info("Miniaturas das aulas copiadas do Vimeo para a S3: {} aula(s) de {} vídeo(s)", copiadas, porVideo.size());
			}
			return copiadas;
		}
		catch (RuntimeException e) {
			log.warn("Miniaturas das aulas: a cópia para a S3 falhou e tenta de novo na próxima hora", e);
			return 0;
		}
	}

}
