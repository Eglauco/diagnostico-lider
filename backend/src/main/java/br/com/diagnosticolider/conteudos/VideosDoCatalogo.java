package br.com.diagnosticolider.conteudos;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import br.com.diagnosticolider.arquivos.ImagemNasLarguras;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.DadosDoConteudo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.EstruturaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.InfoDoVideo;
import br.com.diagnosticolider.conteudos.videos.Ficha;
import br.com.diagnosticolider.conteudos.videos.Panda;
import br.com.diagnosticolider.conteudos.videos.Provedor;
import br.com.diagnosticolider.conteudos.videos.Video;

/**
 * Os vídeos que o painel cadastra. O link colado vira o vídeo que fica guardado, com o título, a duração e a proporção que a Panda Video diz, e
 * a imagem dele é copiada para a S3 (regra do projeto: nenhuma imagem servida de fora). A Panda Video só toca o vídeo.
 */
@Service
class VideosDoCatalogo {

	private static final Logger log = LoggerFactory.getLogger(VideosDoCatalogo.class);

	static final String AGORA_NA_PANDA = "Os vídeos agora ficam na Panda Video. Suba este lá e cole o link aqui.";

	private final Panda panda;

	private final ArquivosDoCatalogo arquivos;

	VideosDoCatalogo(Panda panda, ArquivosDoCatalogo arquivos) {
		this.panda = panda;
		this.arquivos = arquivos;
	}

	/** O que aparece no painel ao colar um link: o título, a duração e, no de uma aula, a imagem (já na S3; nula se não deu). */
	InfoDoVideo info(String link, boolean comImagem) {
		Ficha ficha = perguntar(link);
		String chave = comImagem ? copiarMiniatura(ficha) : null;
		return new InfoDoVideo(ficha.video().link(), ficha.titulo(), ficha.segundos(), chave,
				chave == null ? null : arquivos.url(ArquivosDoCatalogo.caminhoDaMiniatura(chave, 640)));
	}

	/** O que a Panda Video diz de um vídeo novo. */
	Ficha perguntar(String link) {
		if (Video.ler(link).filter(v -> v.provedor() == Provedor.VIMEO).isPresent()) {
			throw new RegraNegocioException(AGORA_NA_PANDA);
		}
		return panda.perguntar(link);
	}

	/**
	 * O link como ele fica guardado (nulo: vazio). Só pergunta à Panda Video quando o que foi colado não diz tudo, e por isso roda antes da
	 * transação: a conexão do banco não espera a internet.
	 */
	String endereco(String link) {
		if (link == null || link.isBlank()) {
			return null;
		}
		return Video.ler(link).orElseGet(() -> panda.perguntar(link).video()).link();
	}

	/** O mesmo para o trailer. */
	DadosDoConteudo enderecoDoTrailer(DadosDoConteudo pedido) {
		return pedido.comTrailer(noCampo("trailer", () -> endereco(pedido.trailer())));
	}

	/** O mesmo para cada aula, dizendo qual é a do link que não serviu. */
	EstruturaPedido enderecos(EstruturaPedido pedido) {
		return pedido.comVideos(aula -> naAula(aula.nome(), () -> endereco(aula.video())));
	}

	/** O que não serviu num link aparece embaixo do campo em que ele foi colado. */
	static <T> T noCampo(String campo, Supplier<T> conta) {
		try {
			return conta.get();
		}
		catch (RegraNegocioException e) {
			throw e.noCampo(campo);
		}
	}

	static <T> T naAula(String nome, Supplier<T> conta) {
		try {
			return conta.get();
		}
		catch (RegraNegocioException e) {
			throw new RegraNegocioException("Aula \"" + nome.strip() + "\": " + e.getBody().getDetail());
		}
	}

	// ------------------------------------------------------------------ as imagens

	/** A imagem de um vídeo de aula na S3 (a chave), ou nula quando não deu. Para as aulas que ficaram sem ela. */
	String miniatura(Video video) {
		return semDerrubar(video, () -> copiarMiniatura(panda.perguntar(video.link())));
	}

	/** A imagem de um clipe, em pé, na S3 (a chave), ou nula quando não deu: o app mostra a capa do conteúdo. */
	String imagemDoClipe(Ficha ficha) {
		return copiar(ficha, ArquivosDoCatalogo.LARGURAS_DO_CLIPE, (original, jpegs) -> arquivos.gravarImagemDoClipe(jpegs));
	}

	/** A mesma imagem, para os clipes que ficaram sem ela. */
	String imagemDoClipe(Video video) {
		return semDerrubar(video, () -> imagemDoClipe(panda.perguntar(video.link())));
	}

	/**
	 * A chave sai do que há na imagem: as aulas do mesmo vídeo usam o mesmo arquivo, e uma imagem trocada na Panda Video ganha outro ao buscar o
	 * vídeo de novo.
	 */
	private String copiarMiniatura(Ficha ficha) {
		return copiar(ficha, ArquivosDoCatalogo.LARGURAS_DA_MINIATURA, (original, jpegs) -> arquivos.gravarMiniatura(digital(original), jpegs));
	}

	private interface Gravar {

		String em(byte[] original, Map<Integer, byte[]> jpegs);

	}

	private String copiar(Ficha ficha, List<Integer> larguras, Gravar gravar) {
		return panda.imagem(ficha).map(original -> {
			Map<Integer, byte[]> jpegs = ImagemNasLarguras.de(original, larguras);
			if (jpegs.isEmpty()) {
				log.warn("A imagem do vídeo {} não abriu", ficha.video().ref());
				return null;
			}
			try {
				return gravar.em(original, jpegs);
			}
			catch (RuntimeException e) {
				log.warn("A imagem do vídeo {} não foi para o bucket: {}", ficha.video().ref(), e.getMessage());
				return null;
			}
		}).orElse(null);
	}

	private static String semDerrubar(Video video, Supplier<String> copia) {
		try {
			return copia.get();
		}
		catch (RegraNegocioException e) {
			log.warn("A imagem do vídeo {}: {}", video.ref(), e.getBody().getDetail());
			return null;
		}
	}

	private static String digital(byte[] bytes) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes), 0, 8);
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

}
