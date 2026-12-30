package br.com.diagnosticolider.arquivos;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;

class ImagemNasLargurasTest {

	@Test
	void saiNasLargurasPedidasComAMesmaProporcao() throws IOException {
		Map<Integer, byte[]> prontas = ImagemNasLarguras.de(imagem(1920, 1080, "jpg"), List.of(640, 1280));

		assertThat(prontas.keySet()).containsExactly(640, 1280);
		confere(prontas.get(640), 640, 360);
		confere(prontas.get(1280), 1280, 720);
	}

	@Test
	void emPeTambem() throws IOException {
		Map<Integer, byte[]> prontas = ImagemNasLarguras.de(imagem(1080, 1920, "png"), List.of(480, 1080));
		confere(prontas.get(480), 480, 853);
		confere(prontas.get(1080), 1080, 1920);
	}

	/** Esticada, ficaria borrada e mais pesada. */
	@Test
	void nuncaAumenta() throws IOException {
		Map<Integer, byte[]> prontas = ImagemNasLarguras.de(imagem(400, 225, "jpg"), List.of(640, 1280));
		confere(prontas.get(640), 400, 225);
		confere(prontas.get(1280), 400, 225);
	}

	@Test
	void oQueNaoAbreVoltaVazio() throws IOException {
		byte[] cortada = Arrays.copyOf(imagem(1920, 1080, "png"), 60);
		for (byte[] b : new byte[][] { {}, "<?xml version=\"1.0\"?><Error/>".getBytes(), cortada }) {
			assertThat(ImagemNasLarguras.de(b, List.of(640))).isEmpty();
		}
	}

	private static byte[] imagem(int largura, int altura, String formato) throws IOException {
		var i = new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB);
		var g = i.createGraphics();
		g.setColor(new Color(0x0F2B26));
		g.fillRect(0, 0, largura, altura);
		g.dispose();
		var saida = new ByteArrayOutputStream();
		ImageIO.write(i, formato, saida);
		return saida.toByteArray();
	}

	private static void confere(byte[] jpeg, int largura, int altura) throws IOException {
		assertThat(jpeg).startsWith(0xFF, 0xD8, 0xFF);
		BufferedImage lida = ImageIO.read(new ByteArrayInputStream(jpeg));
		assertThat(lida.getWidth()).isEqualTo(largura);
		assertThat(lida.getHeight()).isEqualTo(altura);
	}

}
