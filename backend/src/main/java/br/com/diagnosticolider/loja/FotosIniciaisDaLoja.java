package br.com.diagnosticolider.loja;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sobe para a S3 as fotos iniciais dos itens da Store (os JPEG de resources/loja/fotos-iniciais, gerados por
 * scripts/fotos-da-loja) e grava a chave no lugar da vista. Roda ao subir, sem segurar a subida, e só mexe nas fotos
 * que ainda estão com a vista: depois do primeiro envio, não faz nada. Uma foto que falhar tenta de novo na próxima
 * subida e, até lá, não aparece.
 */
@Component
class FotosIniciaisDaLoja {

	private static final Logger log = LoggerFactory.getLogger(FotosIniciaisDaLoja.class);

	private final FotoDoItemRepository fotos;

	private final ArquivosDaLoja arquivos;

	private final TransactionTemplate transacao;

	FotosIniciaisDaLoja(FotoDoItemRepository fotos, ArquivosDaLoja arquivos, TransactionTemplate transacao) {
		this.fotos = fotos;
		this.arquivos = arquivos;
		this.transacao = transacao;
	}

	@Async
	@EventListener(ApplicationReadyEvent.class)
	public void aoSubir() {
		enviarAsQueFaltam();
	}

	/** Devolve quantas fotos foram para a S3. */
	synchronized int enviarAsQueFaltam() {
		int enviadas = 0;
		for (FotoDoItem foto : fotos.findByVistaIsNotNullOrderByItemIdAscOrdemAsc()) {
			try {
				String chave = arquivos.gravar(foto.getItemId(), tamanhos(foto.getVista()));
				transacao.executeWithoutResult(s -> fotos.findById(foto.getId()).ifPresent(f -> {
					f.enviada(chave);
					fotos.save(f);
				}));
				enviadas++;
			}
			catch (IOException | RuntimeException e) {
				log.warn("Foto inicial da Store {} (item {}): o envio para a S3 falhou e tenta de novo na próxima subida",
						foto.getVista(), foto.getItemId(), e);
			}
		}
		if (enviadas > 0) {
			log.info("Fotos iniciais da Store enviadas para a S3: {}", enviadas);
		}
		return enviadas;
	}

	/** As duas larguras do JPEG de uma vista. */
	static Map<Integer, byte[]> tamanhos(String vista) throws IOException {
		if (!vista.matches("[a-z0-9-]{1,40}")) {
			throw new IOException("Nome de foto inicial inválido: " + vista);
		}
		Map<Integer, byte[]> tamanhos = new HashMap<>();
		for (int largura : ArquivosDaLoja.LARGURAS) {
			var arquivo = new ClassPathResource("loja/fotos-iniciais/" + vista + "-" + largura + ".jpg");
			try (InputStream entrada = arquivo.getInputStream()) {
				tamanhos.put(largura, entrada.readAllBytes());
			}
		}
		return tamanhos;
	}

}
