package br.com.diagnosticolider.arquivos;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;

/**
 * Uma imagem que veio de fora num tamanho só, refeita em JPEG nas larguras que as telas pedem. Nunca aumenta nem deforma: a que chega menor
 * que a largura pedida fica do tamanho que tem.
 */
public final class ImagemNasLarguras {

	/** Abrir uma imagem gasta memória: 25 milhões de pontos é bem mais do que qualquer uma daqui. */
	private static final long PONTOS = 25_000_000L;

	private static final float QUALIDADE = 0.82f;

	private ImagemNasLarguras() {
	}

	/** Largura → JPEG. Vazio: não é um JPG nem um PNG que dê para abrir. */
	public static Map<Integer, byte[]> de(byte[] original, List<Integer> larguras) {
		try {
			BufferedImage inteira = abrir(original);
			if (inteira == null) {
				return Map.of();
			}
			Map<Integer, byte[]> prontas = new LinkedHashMap<>();
			for (int largura : larguras) {
				prontas.put(largura, jpeg(reduzir(inteira, largura)));
			}
			return prontas;
		}
		catch (IOException | RuntimeException e) {
			return Map.of();
		}
	}

	/** O tamanho é lido antes de abrir: uma imagem de dimensões absurdas é recusada sem gastar a memória dela. */
	private static BufferedImage abrir(byte[] original) throws IOException {
		try (var entrada = ImageIO.createImageInputStream(new ByteArrayInputStream(original))) {
			var leitores = ImageIO.getImageReaders(entrada);
			if (!leitores.hasNext()) {
				return null;
			}
			ImageReader leitor = leitores.next();
			try {
				leitor.setInput(entrada, true, true);
				if ((long) leitor.getWidth(0) * leitor.getHeight(0) > PONTOS) {
					return null;
				}
				return leitor.read(0);
			}
			finally {
				leitor.dispose();
			}
		}
	}

	/** De metade em metade até perto da largura, e só então o ajuste final: de uma vez só, os detalhes finos serrilham. */
	private static BufferedImage reduzir(BufferedImage inteira, int largura) {
		int nova = Math.min(largura, inteira.getWidth());
		int altura = Math.max(1, Math.round((float) inteira.getHeight() * nova / inteira.getWidth()));
		BufferedImage atual = inteira;
		while (atual.getWidth() / 2 >= nova && atual.getHeight() / 2 >= altura) {
			atual = desenhar(atual, atual.getWidth() / 2, atual.getHeight() / 2, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
		}
		return desenhar(atual, nova, altura, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
	}

	private static BufferedImage desenhar(BufferedImage de, int largura, int altura, Object interpolacao) {
		var para = new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = para.createGraphics();
		try {
			g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, interpolacao);
			g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
			g.drawImage(de, 0, 0, largura, altura, null);
		}
		finally {
			g.dispose();
		}
		return para;
	}

	private static byte[] jpeg(BufferedImage imagem) throws IOException {
		ImageWriter escritor = ImageIO.getImageWritersByFormatName("jpeg").next();
		var saida = new ByteArrayOutputStream();
		try (var destino = ImageIO.createImageOutputStream(saida)) {
			escritor.setOutput(destino);
			ImageWriteParam parametros = escritor.getDefaultWriteParam();
			parametros.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
			parametros.setCompressionQuality(QUALIDADE);
			escritor.write(null, new IIOImage(imagem, null, null), parametros);
		}
		finally {
			escritor.dispose();
		}
		return saida.toByteArray();
	}

}
