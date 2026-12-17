import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;

/**
 * Converte os PNG de uma pasta em JPEG (qualidade 0,88) noutra pasta, com o mesmo nome. Usado pelo gerar.mjs das
 * fotos iniciais da Store: java PngParaJpeg.java <pasta dos png> <pasta dos jpg>
 */
public class PngParaJpeg {

	public static void main(String[] args) throws IOException {
		File origem = new File(args[0]);
		File destino = new File(args[1]);
		File[] pngs = origem.listFiles((pasta, nome) -> nome.endsWith(".png"));
		if (pngs == null || pngs.length == 0) {
			throw new IllegalStateException("Nenhum PNG em " + origem);
		}
		ImageWriter escritor = ImageIO.getImageWritersByFormatName("jpeg").next();
		ImageWriteParam parametros = escritor.getDefaultWriteParam();
		parametros.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
		parametros.setCompressionQuality(0.88f);
		for (File png : pngs) {
			BufferedImage lida = ImageIO.read(png);
			BufferedImage rgb = new BufferedImage(lida.getWidth(), lida.getHeight(), BufferedImage.TYPE_INT_RGB);
			Graphics2D g = rgb.createGraphics();
			g.setColor(Color.BLACK);
			g.fillRect(0, 0, rgb.getWidth(), rgb.getHeight());
			g.drawImage(lida, 0, 0, null);
			g.dispose();
			File jpg = new File(destino, png.getName().replace(".png", ".jpg"));
			jpg.delete();
			try (ImageOutputStream saida = ImageIO.createImageOutputStream(jpg)) {
				escritor.setOutput(saida);
				escritor.write(null, new IIOImage(rgb, null, null), parametros);
			}
		}
		escritor.dispose();
		System.out.println(pngs.length + " fotos em JPEG");
	}

}
