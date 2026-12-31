package br.com.diagnosticolider.conteudos;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.function.IntFunction;
import java.util.stream.Stream;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * Os arquivos do catálogo no armazenamento (S3 em produção, disco em desenvolvimento): as imagens de cada
 * conteúdo, uma para cada lugar em que ele aparece ({@link LugarDaImagem}), o fundo de cada coleção em três
 * tamanhos, a foto de cada mentor em dois (o painel já manda os JPEGs prontos, como a foto de fundo das
 * empresas) e os materiais de apoio. O nome tem a versão: um arquivo nunca muda.
 */
@Component
class ArquivosDoCatalogo {

	private static final Logger log = LoggerFactory.getLogger(ArquivosDoCatalogo.class);

	static final List<Integer> LARGURAS_DA_FOTO = List.of(240, 640);

	/** O fundo da faixa da coleção ocupa a largura da tela: no celular, no notebook e na tela grande. */
	static final List<Integer> LARGURAS_DO_FUNDO = List.of(640, 1280, 1920);

	/** A capa da página do mentor também ocupa a largura da tela. */
	static final List<Integer> LARGURAS_DA_CAPA_DO_MENTOR = List.of(640, 1280, 1920);

	/** A miniatura de cada aula (a imagem do vídeo, copiada para a S3): a lista de aulas e a tela grande. */
	static final List<Integer> LARGURAS_DA_MINIATURA = List.of(640, 1280);

	/** A imagem de um clipe, em pé (9:16): a lista do painel e a tela inteira do celular. */
	static final List<Integer> LARGURAS_DO_CLIPE = List.of(480, 1080);

	private static final int MAXIMO_IMAGEM = 2_500_000;

	static final int MAXIMO_MATERIAL = 20 * 1024 * 1024;

	private static final SecureRandom ACASO = new SecureRandom();

	private final Armazenamento armazenamento;

	ArquivosDoCatalogo(Armazenamento armazenamento) {
		this.armazenamento = armazenamento;
	}

	static String caminhoDaImagem(long conteudoId, LugarDaImagem lugar, int versao, int largura) {
		return "conteudos/" + conteudoId + "/" + lugar.arquivo() + "-v" + versao + "-" + largura + ".jpg";
	}

	static String caminhoDaFoto(long mentorId, int versao, int largura) {
		return "mentores/" + mentorId + "/foto-v" + versao + "-" + largura + ".jpg";
	}

	static String caminhoDoFundo(long colecaoId, int versao, int largura) {
		return "colecoes/" + colecaoId + "/fundo-v" + versao + "-" + largura + ".jpg";
	}

	static String caminhoDaCapaDoMentor(long mentorId, int versao, int largura) {
		return "mentores/" + mentorId + "/capa-v" + versao + "-" + largura + ".jpg";
	}

	/** A imagem de um conteúdo num lugar (nula sem ela). */
	ConteudoDtos.Imagem imagem(Conteudo c, LugarDaImagem lugar) {
		if (!c.tem(lugar)) {
			return null;
		}
		ImagemGuardada i = c.imagem(lugar);
		return new ConteudoDtos.Imagem(urls(l -> caminhoDaImagem(c.getId(), lugar, i.getVersao(), l), lugar.larguras()), valor(i.getLargura()),
				valor(i.getAltura()), c.focoX(lugar), c.focoY(lugar));
	}

	ConteudoDtos.Imagem foto(Mentor m) {
		if (!m.temFoto()) {
			return null;
		}
		return new ConteudoDtos.Imagem(urls(l -> caminhoDaFoto(m.getId(), m.getFotoVersao(), l), LARGURAS_DA_FOTO), valor(m.getFotoLargura()),
				valor(m.getFotoAltura()), m.getFotoFocoX(), m.getFotoFocoY());
	}

	ConteudoDtos.Imagem capa(Mentor m) {
		if (!m.temCapa()) {
			return null;
		}
		return new ConteudoDtos.Imagem(urls(l -> caminhoDaCapaDoMentor(m.getId(), m.getCapaVersao(), l), LARGURAS_DA_CAPA_DO_MENTOR),
				valor(m.getCapaLargura()), valor(m.getCapaAltura()), m.getCapaFocoX(), m.getCapaFocoY());
	}

	static String caminhoDaMiniatura(String chave, int largura) {
		return "conteudos/miniaturas/" + chave + "-" + largura + ".jpg";
	}

	static List<String> caminhosDaMiniatura(String chave) {
		return LARGURAS_DA_MINIATURA.stream().map(l -> caminhoDaMiniatura(chave, l)).toList();
	}

	/** Grava as larguras de uma miniatura com a chave dela no nome (outra imagem, outra chave: o arquivo nunca muda) e devolve a chave. */
	String gravarMiniatura(String chave, Map<Integer, byte[]> jpegs) {
		jpegs.forEach((largura, jpeg) -> armazenamento.gravar(caminhoDaMiniatura(chave, largura), jpeg, "image/jpeg"));
		return chave;
	}

	/** A miniatura de uma aula (null sem ela). O vídeo é 16:9, e a imagem dele também. */
	ConteudoDtos.Imagem miniatura(String chave) {
		if (chave == null) {
			return null;
		}
		return new ConteudoDtos.Imagem(urls(l -> caminhoDaMiniatura(chave, l), LARGURAS_DA_MINIATURA), 1280, 720, 50, 50);
	}

	static String caminhoDoClipe(String chave, int largura) {
		return "conteudos/clipes/" + chave + "-" + largura + ".jpg";
	}

	/** As imagens de um clipe e, no que está na nossa S3 (Provedor.S3), o vídeo: apagar o que não existe não faz nada. */
	static List<String> caminhosDoClipe(String chave) {
		return Stream.concat(LARGURAS_DO_CLIPE.stream().map(l -> caminhoDoClipe(chave, l)), Stream.of(caminhoDoVideoDoClipe(chave))).toList();
	}

	static String caminhoDoVideoDoClipe(String chave) {
		return "conteudos/clipes/" + chave + ".mp4";
	}

	/** Grava as larguras da imagem de um clipe com uma chave nova no nome e devolve a chave. */
	String gravarImagemDoClipe(Map<Integer, byte[]> jpegs) {
		String chave = HexFormat.of().formatHex(aleatorio(8));
		jpegs.forEach((largura, jpeg) -> armazenamento.gravar(caminhoDoClipe(chave, largura), jpeg, "image/jpeg"));
		return chave;
	}

	/** A imagem de um clipe (null sem ela). */
	ConteudoDtos.Imagem clipe(String chave) {
		if (chave == null) {
			return null;
		}
		return new ConteudoDtos.Imagem(urls(l -> caminhoDoClipe(chave, l), LARGURAS_DO_CLIPE), 1080, 1920, 50, 50);
	}

	ConteudoDtos.Imagem fundo(Colecao c) {
		if (!c.temFundo()) {
			return null;
		}
		return new ConteudoDtos.Imagem(urls(l -> caminhoDoFundo(c.getId(), c.getFundoVersao(), l), LARGURAS_DO_FUNDO),
				valor(c.getFundoLargura()), valor(c.getFundoAltura()), c.getFundoFocoX(), c.getFundoFocoY());
	}

	String url(String caminho) {
		return armazenamento.urlDireta(caminho);
	}

	private Map<Integer, String> urls(IntFunction<String> caminho, List<Integer> larguras) {
		Map<Integer, String> urls = new LinkedHashMap<>();
		for (int largura : larguras) {
			urls.put(largura, url(caminho.apply(largura)));
		}
		return urls;
	}

	/**
	 * A imagem de um conteúdo num lugar, na versão que vem. O tamanho tem de ser o do lugar: uma imagem em outra proporção seria cortada na tela,
	 * e quem a enviou não veria.
	 */
	int[] gravarImagem(long conteudoId, LugarDaImagem lugar, int versao, Map<Integer, byte[]> tamanhos) {
		for (int largura : lugar.larguras()) {
			byte[] jpeg = tamanhos.get(largura);
			if (!ehJpeg(jpeg)) {
				// Falta um tamanho ou não é JPEG: quem diz o quê é a conferência de sempre.
				continue;
			}
			int[] medida = tamanho(jpeg);
			if (!lugar.aceita(medida[0], medida[1]) || medida[0] > largura) {
				throw new RegraNegocioException("A " + lugar.nome() + " precisa ter " + lugar.largura() + " × " + lugar.altura() + " pixels.");
			}
		}
		return gravarImagem(tamanhos, lugar.larguras(), l -> caminhoDaImagem(conteudoId, lugar, versao, l), lugar.nome());
	}

	private static boolean ehJpeg(byte[] bytes) {
		return bytes != null && bytes.length >= 3 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF;
	}

	/**
	 * Confere e grava os tamanhos de uma imagem (largura → JPEG). Devolve a largura e a altura do maior,
	 * para o painel saber a proporção.
	 */
	int[] gravarImagem(Map<Integer, byte[]> tamanhos, List<Integer> larguras, IntFunction<String> caminho, String rotulo) {
		for (int largura : larguras) {
			byte[] jpeg = tamanhos.get(largura);
			if (jpeg == null || jpeg.length == 0) {
				throw new RegraNegocioException("Envie a " + rotulo + " de novo: faltou um dos tamanhos.");
			}
			if (jpeg.length > MAXIMO_IMAGEM) {
				throw new RegraNegocioException("A " + rotulo + " ficou grande demais. Use uma imagem menor.");
			}
			if (!ehJpeg(jpeg)) {
				throw new RegraNegocioException("Envie a " + rotulo + " em JPG.");
			}
		}
		int[] maior = tamanho(tamanhos.get(larguras.get(larguras.size() - 1)));
		for (int largura : larguras) {
			armazenamento.gravar(caminho.apply(largura), tamanhos.get(largura), "image/jpeg");
		}
		return maior;
	}

	/** Grava um material de apoio com um nome que não se repete. Devolve o caminho. */
	String gravarMaterial(long conteudoId, long aulaId, String nomeDoArquivo, String tipo, byte[] conteudo) {
		String pasta = "conteudos/" + conteudoId + "/materiais/" + aulaId + "-" + HexFormat.of().formatHex(aleatorio(6));
		String caminho = pasta + "/" + nomeSeguro(nomeDoArquivo);
		armazenamento.gravar(caminho, conteudo, tipo);
		return caminho;
	}

	/** Os arquivos antigos só saem depois que o banco confirmar a troca. */
	void apagarDepoisDoCommit(List<String> caminhos) {
		if (caminhos.isEmpty()) {
			return;
		}
		List<String> lista = new ArrayList<>(caminhos);
		Runnable apagar = () -> {
			for (String caminho : lista) {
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

	static List<String> caminhosDaImagem(long conteudoId, LugarDaImagem lugar, Integer versao) {
		return versao == null ? List.of() : lugar.larguras().stream().map(l -> caminhoDaImagem(conteudoId, lugar, versao, l)).toList();
	}

	/** Todas as imagens que um conteúdo tem agora, para quando ele é apagado. */
	static List<String> caminhosDasImagens(Conteudo c) {
		return Arrays.stream(LugarDaImagem.values())
			.filter(c::tem)
			.flatMap(lugar -> caminhosDaImagem(c.getId(), lugar, c.imagem(lugar).getVersao()).stream())
			.toList();
	}

	static List<String> caminhosDaFoto(long mentorId, Integer versao) {
		return versao == null ? List.of() : LARGURAS_DA_FOTO.stream().map(l -> caminhoDaFoto(mentorId, versao, l)).toList();
	}

	static List<String> caminhosDoFundo(long colecaoId, Integer versao) {
		return versao == null ? List.of() : LARGURAS_DO_FUNDO.stream().map(l -> caminhoDoFundo(colecaoId, versao, l)).toList();
	}

	static List<String> caminhosDaCapaDoMentor(long mentorId, Integer versao) {
		return versao == null ? List.of()
				: LARGURAS_DA_CAPA_DO_MENTOR.stream().map(l -> caminhoDaCapaDoMentor(mentorId, versao, l)).toList();
	}

	/** "Guia do líder (v2).pdf" → "guia-do-lider-v2.pdf". */
	static String nomeSeguro(String nome) {
		String base = Normalizer.normalize(nome == null ? "material" : nome, Normalizer.Form.NFD)
			.replaceAll("\\p{M}", "")
			.toLowerCase(Locale.ROOT);
		int ponto = base.lastIndexOf('.');
		String extensao = ponto > 0 ? base.substring(ponto + 1).replaceAll("[^a-z0-9]", "") : "";
		String semExtensao = (ponto > 0 ? base.substring(0, ponto) : base).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
		if (semExtensao.isEmpty()) {
			semExtensao = "material";
		}
		if (semExtensao.length() > 60) {
			semExtensao = semExtensao.substring(0, 60).replaceAll("-$", "");
		}
		return extensao.isEmpty() ? semExtensao : semExtensao + "." + extensao;
	}

	private static byte[] aleatorio(int bytes) {
		byte[] valor = new byte[bytes];
		ACASO.nextBytes(valor);
		return valor;
	}

	private static int valor(Integer numero) {
		return numero == null ? 0 : numero;
	}

	/** Largura e altura lidas só do cabeçalho do JPEG. */
	private static int[] tamanho(byte[] jpeg) {
		try (var entrada = ImageIO.createImageInputStream(new ByteArrayInputStream(jpeg))) {
			var leitores = ImageIO.getImageReaders(entrada);
			if (!leitores.hasNext()) {
				throw new RegraNegocioException("Não conseguimos ler a imagem. Tente outro arquivo.");
			}
			ImageReader leitor = leitores.next();
			try {
				leitor.setInput(entrada);
				return new int[] { leitor.getWidth(0), leitor.getHeight(0) };
			}
			finally {
				leitor.dispose();
			}
		}
		catch (IOException e) {
			throw new RegraNegocioException("Não conseguimos ler a imagem. Tente outro arquivo.");
		}
	}

}
