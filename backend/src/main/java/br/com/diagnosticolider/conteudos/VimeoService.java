package br.com.diagnosticolider.conteudos;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;

/**
 * Os vídeos no Vimeo: lê o link que o painel cola (vimeo.com/123, vimeo.com/123/abc no vídeo não
 * listado, player.vimeo.com/video/123?h=abc) e pergunta ao oEmbed do Vimeo o título, a duração e a
 * imagem. Vai com o endereço do portal como origem: o vídeo restrito ao domínio do portal responde.
 * A imagem do vídeo é copiada para a S3 (regra do projeto: nenhuma imagem servida de fora, nem do CDN
 * do Vimeo); o Vimeo só toca o vídeo.
 */
@Service
class VimeoService {

	private static final Logger log = LoggerFactory.getLogger(VimeoService.class);

	/** O único lugar de onde o servidor baixa imagem: o CDN de miniaturas do Vimeo. */
	private static final String CDN = "i.vimeocdn.com";

	/** O tamanho no endereço da miniatura ("-d_295x166"), que o CDN troca por qualquer largura. */
	private static final Pattern TAMANHO = Pattern.compile("-d_\\d+(?:x\\d+)?");

	private static final int MAXIMO_MINIATURA = 3_000_000;

	/** Um vídeo do Vimeo: o número e, no vídeo não listado, o hash do link. */
	record Video(String id, String hash) {

		String link() {
			return "https://vimeo.com/" + id + (hash == null ? "" : "/" + hash);
		}

	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record OEmbed(String title, Integer duration, Integer width, Integer height, @JsonProperty("thumbnail_url") String thumbnailUrl,
			@JsonProperty("domain_status_code") Integer statusDoDominio) {
	}

	/** O que o Vimeo diz de um clipe: a duração, a proporção (a largura e a altura já com o giro) e a imagem no CDN. */
	record VideoDoClipe(Video video, int segundos, int largura, int altura, String imagem) {
	}

	private static final String NAO_INCORPORA = "O Vimeo não mostrou esse vídeo: confira se ele pode ser incorporado no portal"
			+ " (Compartilhar › Incorporar › Domínios específicos).";

	private static final String SEM_RESPOSTA = "O Vimeo não respondeu agora. Tente de novo em instantes.";

	private static final Pattern SO_NUMERO = Pattern.compile("\\d{5,12}");

	private static final Pattern PLAYER = Pattern.compile("player\\.vimeo\\.com/video/(\\d{5,12})(?:[^#]*[?&]h=([0-9a-fA-F]{6,20}))?");

	/** vimeo.com/123 e vimeo.com/123/abc: o número logo depois do domínio (o hash pode ter só dígitos). */
	private static final Pattern DIRETO = Pattern.compile("vimeo\\.com/(\\d{5,12})(?:/([0-9a-fA-F]{6,20}))?(?:[/?#]|$)");

	/** vimeo.com/channels/…/123, vimeo.com/manage/videos/123: o número no fim do caminho. */
	private static final Pattern PAGINA = Pattern.compile("vimeo\\.com/(?:[^?#]*/)?(\\d{5,12})(?:/([0-9a-fA-F]{6,20}))?(?:[/?#]|$)");

	private final RestClient http;

	private final String origem;

	private final ArquivosDoCatalogo arquivos;

	private final AulaRepository aulas;

	VimeoService(AppProperties propriedades, ArquivosDoCatalogo arquivos, AulaRepository aulas) {
		this.arquivos = arquivos;
		this.aulas = aulas;
		var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
		factory.setReadTimeout(Duration.ofSeconds(8));
		this.http = RestClient.builder().requestFactory(factory).build();
		String url = propriedades.urlPublica();
		this.origem = url == null || url.isBlank() ? "http://localhost:4200/" : (url.endsWith("/") ? url : url + "/");
	}

	/** O vídeo de um link colado (null: vazio). */
	static Video ler(String texto) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		String limpo = texto.strip();
		if (SO_NUMERO.matcher(limpo).matches()) {
			return new Video(limpo, null);
		}
		Matcher player = PLAYER.matcher(limpo);
		if (player.find()) {
			return new Video(player.group(1), minusculo(player.group(2)));
		}
		if (limpo.contains("vimeo.com")) {
			for (Pattern padrao : new Pattern[] { DIRETO, PAGINA }) {
				Matcher pagina = padrao.matcher(limpo);
				if (pagina.find()) {
					return new Video(pagina.group(1), minusculo(pagina.group(2)));
				}
			}
		}
		throw new RegraNegocioException("Cole o link do vídeo no Vimeo (vimeo.com/…).");
	}

	/** O título, a duração e a miniatura (já copiada para a S3) de um vídeo, pelo link colado no painel. */
	ConteudoDtos.InfoDoVimeo info(String link) {
		Video video = ler(link);
		if (video == null) {
			throw new RegraNegocioException("Cole o link do vídeo no Vimeo (vimeo.com/…).");
		}
		OEmbed resposta = oembed(video);
		ConteudoDtos.InfoDoVimeo info = montar(video, resposta);
		String chave = guardada(video);
		if (chave == null) {
			chave = copiarMiniatura(resposta.thumbnailUrl());
		}
		return chave == null ? info : info.comMiniatura(chave, arquivos.url(ArquivosDoCatalogo.caminhoDaMiniatura(chave, 640)));
	}

	/** A miniatura de um vídeo copiada para a S3 (a chave), ou nula quando o Vimeo não deu. Para as aulas sem ela. */
	String miniatura(Video video) {
		String chave = guardada(video);
		if (chave != null) {
			return chave;
		}
		try {
			return copiarMiniatura(oembed(video).thumbnailUrl());
		}
		catch (RegraNegocioException e) {
			log.warn("Miniatura do vídeo {} no Vimeo: {}", video.id(), e.getMessage());
			return null;
		}
	}

	/** A duração e a proporção de um vídeo que vai virar clipe (o ClipesAdminService confere se é em pé e curto). */
	VideoDoClipe clipe(Video video) {
		OEmbed resposta = oembed(video);
		ConteudoDtos.InfoDoVimeo info = montar(video, resposta);
		return new VideoDoClipe(video, info.segundos(), resposta.width() == null ? 0 : resposta.width(),
				resposta.height() == null ? 0 : resposta.height(), resposta.thumbnailUrl());
	}

	/** A imagem do clipe, em pé, copiada para a S3 (a chave), ou nula quando o Vimeo não deu: o app mostra a capa do conteúdo. */
	String miniaturaDoClipe(VideoDoClipe clipe) {
		return copiarMiniatura(clipe.imagem(), ArquivosDoCatalogo.LARGURAS_DO_CLIPE, arquivos::gravarImagemDoClipe);
	}

	/** A mesma imagem, para os clipes que ficaram sem ela. */
	String miniaturaDoClipe(Video video) {
		try {
			return miniaturaDoClipe(clipe(video));
		}
		catch (RegraNegocioException e) {
			log.warn("Imagem do clipe {} no Vimeo: {}", video.id(), e.getMessage());
			return null;
		}
	}

	private OEmbed oembed(Video video) {
		try {
			OEmbed resposta = http.get()
				.uri(URI.create("https://vimeo.com/api/oembed.json?url=" + URLEncoder.encode(video.link(), StandardCharsets.UTF_8)))
				.header("Referer", origem)
				.retrieve()
				.body(OEmbed.class);
			if (resposta == null) {
				throw new RegraNegocioException(SEM_RESPOSTA);
			}
			return resposta;
		}
		catch (RestClientResponseException e) {
			HttpStatusCode status = e.getStatusCode();
			if (status.value() == 404) {
				throw new RegraNegocioException("Não achamos esse vídeo no Vimeo. Confira o link.");
			}
			if (status.value() == 403 || status.value() == 401) {
				throw new RegraNegocioException(NAO_INCORPORA);
			}
			throw new RegraNegocioException(SEM_RESPOSTA);
		}
		catch (RestClientException e) {
			throw new RegraNegocioException(SEM_RESPOSTA);
		}
	}

	/** A miniatura que outra aula do mesmo vídeo já pôs na S3: colar o vídeo de novo não copia outra. */
	private String guardada(Video video) {
		return aulas.miniaturasDoVideo(video.id()).stream().findFirst().orElse(null);
	}

	/**
	 * Baixa a imagem do vídeo no CDN do Vimeo nas larguras pedidas e grava no bucket. Nula se o endereço não é do
	 * CDN, se a resposta não é JPEG ou se o Vimeo não respondeu: fica sem miniatura e a cópia tenta de novo.
	 */

	private String copiarMiniatura(String endereco) {
		return copiarMiniatura(endereco, ArquivosDoCatalogo.LARGURAS_DA_MINIATURA, arquivos::gravarMiniatura);
	}

	private String copiarMiniatura(String endereco, List<Integer> larguras, Function<Map<Integer, byte[]>, String> gravar) {
		if (endereco == null || endereco.isBlank()) {
			return null;
		}
		String base = endereco.strip().split("[?#]", 2)[0];
		URI uri;
		try {
			uri = URI.create(base);
		}
		catch (IllegalArgumentException e) {
			return null;
		}
		if (!"https".equals(uri.getScheme()) || !CDN.equals(uri.getHost())) {
			return null;
		}
		Map<Integer, byte[]> jpegs = new LinkedHashMap<>();
		try {
			for (int largura : larguras) {
				Matcher tamanho = TAMANHO.matcher(base);
				String url = tamanho.find() ? tamanho.replaceFirst("-d_" + largura) : base;
				byte[] jpeg = http.get().uri(URI.create(url)).header("Accept", "image/jpeg").retrieve().body(byte[].class);
				if (!ehJpeg(jpeg)) {
					log.warn("Miniatura do Vimeo sem JPEG em {}", url);
					return null;
				}
				jpegs.put(largura, jpeg);
			}
		}
		catch (RestClientException e) {
			log.warn("Miniatura do Vimeo: não deu para baixar {}: {}", base, e.getMessage());
			return null;
		}
		try {
			return gravar.apply(jpegs);
		}
		catch (RuntimeException e) {
			log.warn("Miniatura do Vimeo: não deu para gravar no bucket: {}", e.getMessage());
			return null;
		}
	}

	static boolean ehJpeg(byte[] bytes) {
		return bytes != null && bytes.length > 3 && bytes.length <= MAXIMO_MINIATURA && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8
				&& (bytes[2] & 0xFF) == 0xFF;
	}

	/**
	 * A resposta do oEmbed vira a informação do vídeo. O vídeo que não incorpora no portal também volta
	 * com 200, só que com o player e nada mais (sem título nem duração) ou com domain_status_code 403:
	 * aceitar seria gravar uma aula que não toca.
	 */
	static ConteudoDtos.InfoDoVimeo montar(Video video, OEmbed resposta) {
		if (resposta == null) {
			throw new RegraNegocioException(SEM_RESPOSTA);
		}
		boolean dominioRecusado = resposta.statusDoDominio() != null && resposta.statusDoDominio() == 403;
		boolean soOPlayer = (resposta.title() == null || resposta.title().isBlank()) && resposta.duration() == null;
		if (dominioRecusado || soOPlayer) {
			throw new RegraNegocioException(NAO_INCORPORA);
		}
		return new ConteudoDtos.InfoDoVimeo(video.id(), video.hash(), video.link(), resposta.title(),
				resposta.duration() == null ? 0 : resposta.duration(), null, null);
	}

	private static String minusculo(String hash) {
		return hash == null ? null : hash.toLowerCase();
	}

}
