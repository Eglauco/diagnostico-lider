package br.com.diagnosticolider.suporte;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.function.Function;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Imagem;

/**
 * As imagens das conversas e as fotos da equipe, na S3. Toda imagem é redesenhada aqui: sai em JPEG, no tamanho da tela e sem o que o
 * celular guarda junto (o lugar da foto, o aparelho). O nome do arquivo é a impressão digital do que há dentro dele, e o registro para
 * auditoria guarda esse nome: um arquivo trocado aparece na conferência.
 */
@Component
class ImagensDoSuporte {

	private static final Logger log = LoggerFactory.getLogger(ImagensDoSuporte.class);

	/** O arquivo que chega. O site, o app e o painel já mandam reduzida: isto só barra o que não é uma foto de tela. */
	static final int MAXIMO = 5 * 1024 * 1024;

	/** O lado maior do que fica guardado: dá para ler o texto de uma captura de tela inteira. */
	private static final int LADO = 2_000;

	private static final int NO_PAPEL = 1_000;

	private static final int ROSTO = 256;

	/** Um JPEG progressivo abre inteiro na memória, mesmo pulando pontos: 25 milhões cabem, e nenhuma tela passa disso. */
	private static final long PONTOS = 25_000_000L;

	/** Quantas imagens de uma conversa a conferência lê da S3 ao mesmo tempo. */
	private static final int LER_DE_UMA_VEZ = 8;

	private static final float QUALIDADE = 0.85f;

	/** Abrir uma imagem grande gasta memória: duas por vez, e as outras esperam. */
	private final Semaphore vagas = new Semaphore(2, true);

	private final Armazenamento armazenamento;

	private final BancoDoSuporte banco;

	ImagensDoSuporte(Armazenamento armazenamento, BancoDoSuporte banco) {
		this.armazenamento = armazenamento;
		this.banco = banco;
	}

	/**
	 * Prepara, grava na S3 e só então chama quem grava a mensagem: uma mensagem nunca aponta para um arquivo que não existe. Se ela não
	 * for gravada, o arquivo sai.
	 */
	<T> T enviar(long atendimento, byte[] arquivo, Function<Imagem, T> gravar) {
		byte[][] pronta = new byte[1][];
		Imagem imagem = preparar(arquivo, "arquivo", (lida) -> desenhar(lida, 0, 0, lida.getWidth(), lida.getHeight(), LADO), pronta);
		armazenamento.gravar(caminho(atendimento, imagem.chave()), pronta[0], "image/jpeg");
		try {
			return gravar.apply(imagem);
		}
		catch (RuntimeException e) {
			if (!banco.temImagem(atendimento, imagem.chave())) {
				apagar(atendimento, imagem.chave());
			}
			throw e;
		}
	}

	Optional<byte[]> ler(long atendimento, String chave) {
		return chave.matches("[0-9a-f]{32}") && banco.temImagem(atendimento, chave) ? armazenamento.ler(caminho(atendimento, chave)) : Optional.empty();
	}

	/** Uma cópia pequena para o PDF: dá para ler, e um atendimento cheio de imagens não vira um arquivo enorme. */
	Optional<byte[]> paraOPapel(long atendimento, String chave) {
		return ler(atendimento, chave).map(bytes -> {
			byte[][] pronta = new byte[1][];
			preparar(bytes, "arquivo", lida -> desenhar(lida, 0, 0, lida.getWidth(), lida.getHeight(), NO_PAPEL), pronta);
			return pronta[0];
		});
	}

	/** As mensagens cuja imagem não é mais a que foi mandada: o arquivo sumiu da S3, ou o que há nele mudou. */
	Set<Long> trocadas(long atendimento, List<MensagemDoSuporte> mensagens) {
		List<MensagemDoSuporte> comImagem = mensagens.stream().filter(m -> m.imagem() != null && m.imagem().chave() != null).toList();
		if (comImagem.isEmpty()) {
			return Set.of();
		}
		try (var leitores = Executors.newFixedThreadPool(LER_DE_UMA_VEZ, Thread.ofVirtual().factory())) {
			Map<Long, Future<Boolean>> contas = new HashMap<>();
			comImagem.forEach(m -> contas.put(m.seq(), leitores.submit(() -> confere(atendimento, m.imagem().chave()))));
			Set<Long> trocadas = new HashSet<>();
			for (var conta : contas.entrySet()) {
				if (!conta.getValue().get()) {
					trocadas.add(conta.getKey());
				}
			}
			return trocadas;
		}
		catch (ExecutionException e) {
			throw new IllegalStateException("Não deu para ler as imagens do atendimento " + atendimento, e.getCause());
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(e);
		}
	}

	private boolean confere(long atendimento, String chave) {
		return armazenamento.ler(caminho(atendimento, chave)).map(bytes -> digital(bytes).equals(chave)).orElse(false);
	}

	/** Uma falha aqui deixa só um arquivo sem dono, nunca derruba quem chamou. */
	void apagar(long atendimento, String chave) {
		apagar(caminho(atendimento, chave));
	}

	// ------------------------------------------------------------------ as fotos da equipe

	/** A foto de quem atende: o quadrado do meio. Devolve a chave. */
	String gravarRosto(long usuario, byte[] arquivo) {
		byte[][] pronta = new byte[1][];
		String chave = preparar(arquivo, "foto", (lida) -> {
			int lado = Math.min(lida.getWidth(), lida.getHeight());
			return desenhar(lida, (lida.getWidth() - lado) / 2, (lida.getHeight() - lado) / 2, lado, lado, ROSTO);
		}, pronta).chave().substring(0, 16);
		armazenamento.gravar(caminhoDoRosto(usuario, chave), pronta[0], "image/jpeg");
		return chave;
	}

	Optional<byte[]> rosto(long usuario, String chave) {
		return chave.matches("[0-9a-f]{16}") ? armazenamento.ler(caminhoDoRosto(usuario, chave)) : Optional.empty();
	}

	void apagarRosto(long usuario, String chave) {
		apagar(caminhoDoRosto(usuario, chave));
	}

	// ------------------------------------------------------------------ apoio

	static String caminho(long atendimento, String chave) {
		return "suporte/atendimentos/" + atendimento + "/" + chave + ".jpg";
	}

	private static String caminhoDoRosto(long usuario, String chave) {
		return "suporte/equipe/" + usuario + "/" + chave + ".jpg";
	}

	private void apagar(String caminho) {
		try {
			armazenamento.apagar(caminho);
		}
		catch (RuntimeException e) {
			log.warn("Um arquivo do Suporte não foi apagado: {}", e.getMessage());
		}
	}

	private Imagem preparar(byte[] arquivo, String campo, Function<BufferedImage, BufferedImage> desenho, byte[][] pronta) {
		if (arquivo == null || arquivo.length == 0) {
			throw ErrosDoSuporte.invalido("Escolha uma imagem.", campo);
		}
		if (arquivo.length > MAXIMO) {
			throw ErrosDoSuporte.grande("A imagem é grande demais. Mande uma de até 5 MB.");
		}
		if (!jpeg(arquivo) && !png(arquivo)) {
			throw ErrosDoSuporte.invalido("Mande uma imagem em JPG ou PNG.", campo);
		}
		vagas.acquireUninterruptibly();
		try {
			BufferedImage saida = desenho.apply(abrir(arquivo, campo));
			pronta[0] = jpeg(saida);
			return new Imagem(digital(pronta[0]), saida.getWidth(), saida.getHeight());
		}
		catch (IOException | IllegalArgumentException e) {
			throw ErrosDoSuporte.invalido("Não conseguimos abrir esta imagem. Tente outra.", campo);
		}
		finally {
			vagas.release();
		}
	}

	/** O tamanho é lido antes de abrir: uma imagem de dimensões absurdas é recusada sem gastar a memória dela. */
	private static BufferedImage abrir(byte[] arquivo, String campo) throws IOException {
		try (var entrada = ImageIO.createImageInputStream(new ByteArrayInputStream(arquivo))) {
			var leitores = ImageIO.getImageReaders(entrada);
			if (!leitores.hasNext()) {
				throw new IOException("sem leitor para esta imagem");
			}
			ImageReader leitor = leitores.next();
			try {
				leitor.setInput(entrada, true, true);
				int largura = leitor.getWidth(0);
				int altura = leitor.getHeight(0);
				if (largura < 1 || altura < 1 || (long) largura * altura > PONTOS) {
					throw ErrosDoSuporte.invalido("A imagem é grande demais. Mande uma menor.", campo);
				}
				var parametros = leitor.getDefaultReadParam();
				int pular = Math.max(1, Math.max(largura, altura) / LADO);
				parametros.setSourceSubsampling(pular, pular, 0, 0);
				return leitor.read(0, parametros);
			}
			finally {
				leitor.dispose();
			}
		}
	}

	/** Um pedaço da imagem num fundo branco, com o lado maior até o limite. Nunca aumenta. */
	private static BufferedImage desenhar(BufferedImage de, int x, int y, int largura, int altura, int limite) {
		double escala = Math.min(1, (double) limite / Math.max(largura, altura));
		int l = Math.max(1, (int) Math.round(largura * escala));
		int a = Math.max(1, (int) Math.round(altura * escala));
		var para = new BufferedImage(l, a, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = para.createGraphics();
		try {
			g.setColor(Color.WHITE);
			g.fillRect(0, 0, l, a);
			g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
			g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
			g.drawImage(de, 0, 0, l, a, x, y, x + largura, y + altura, null);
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

	private static String digital(byte[] bytes) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes), 0, 16);
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	private static boolean jpeg(byte[] b) {
		return b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF;
	}

	private static boolean png(byte[] b) {
		return b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
	}

}
