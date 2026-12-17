package br.com.diagnosticolider.loja;

import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * As fotos dos itens da Store no bucket S3. O painel manda
 * cada foto já recortada em 4:3 e reduzida nas duas larguras (o cartão e a galeria); cada foto tem uma chave
 * aleatória no nome, então um arquivo nunca muda.
 */
@Component
class ArquivosDaLoja {

	private static final Logger log = LoggerFactory.getLogger(ArquivosDaLoja.class);

	/**
	 * As larguras da foto: o cartão, a miniatura e a galeria no celular (480) e a galeria no computador e nas
	 * telas densas (1200). As mesmas de LARGURAS_DA_FOTO_DA_LOJA no painel (admin/loja/fotos-do-item.ts).
	 */
	static final List<Integer> LARGURAS = List.of(480, 1200);

	/** O máximo de fotos por item. */
	static final int MAXIMO_DE_FOTOS = 5;

	private static final int MAXIMO_IMAGEM = 2_500_000;

	private static final SecureRandom ACASO = new SecureRandom();

	private final Armazenamento armazenamento;

	ArquivosDaLoja(Armazenamento armazenamento) {
		this.armazenamento = armazenamento;
	}

	static String caminho(long itemId, String chave, int largura) {
		return "loja/itens/" + itemId + "/foto-" + chave + "-" + largura + ".jpg";
	}

	/** O endereço de uma largura: o do bucket, assinado. */
	String url(long itemId, String chave, int largura) {
		return armazenamento.urlDireta(caminho(itemId, chave, largura));
	}

	String srcset(long itemId, String chave) {
		return LARGURAS.stream().map(l -> url(itemId, chave, l) + " " + l + "w").reduce((a, b) -> a + ", " + b).orElse("");
	}

	/** Grava as duas larguras de uma foto nova e devolve a chave. */
	String gravar(long itemId, Map<Integer, byte[]> tamanhos) {
		for (int largura : LARGURAS) {
			byte[] jpeg = tamanhos.get(largura);
			if (jpeg == null || jpeg.length == 0) {
				throw new RegraNegocioException("Envie a foto de novo: faltou um dos tamanhos.");
			}
			if (jpeg.length > MAXIMO_IMAGEM) {
				throw new RegraNegocioException("A foto ficou grande demais. Use uma imagem menor.");
			}
			if (jpeg.length < 3 || (jpeg[0] & 0xFF) != 0xFF || (jpeg[1] & 0xFF) != 0xD8 || (jpeg[2] & 0xFF) != 0xFF) {
				throw new RegraNegocioException("Envie a foto em JPG.");
			}
		}
		byte[] bytes = new byte[6];
		ACASO.nextBytes(bytes);
		String chave = HexFormat.of().formatHex(bytes);
		for (int largura : LARGURAS) {
			armazenamento.gravar(caminho(itemId, chave, largura), tamanhos.get(largura), "image/jpeg");
		}
		return chave;
	}

	/** Os arquivos de uma foto removida só saem depois que o banco confirmar. */
	void apagarDepoisDoCommit(long itemId, String chave) {
		Runnable apagar = () -> {
			for (int largura : LARGURAS) {
				String caminho = caminho(itemId, chave, largura);
				try {
					armazenamento.apagar(caminho);
				}
				catch (RuntimeException e) {
					log.warn("Não foi possível apagar {}: {}", caminho, e.getMessage());
				}
			}
		};
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					apagar.run();
				}
			});
		}
		else {
			apagar.run();
		}
	}

}
