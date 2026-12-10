package br.com.diagnosticolider.conteudos;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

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
 */
@Service
class VimeoService {

	/** Um vídeo do Vimeo: o número e, no vídeo não listado, o hash do link. */
	record Video(String id, String hash) {

		String link() {
			return "https://vimeo.com/" + id + (hash == null ? "" : "/" + hash);
		}

	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record OEmbed(String title, Integer duration, @JsonProperty("thumbnail_url") String thumbnailUrl,
			@JsonProperty("domain_status_code") Integer statusDoDominio) {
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

	VimeoService(AppProperties propriedades) {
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

	ConteudoDtos.InfoDoVimeo info(String link) {
		Video video = ler(link);
		if (video == null) {
			throw new RegraNegocioException("Cole o link do vídeo no Vimeo (vimeo.com/…).");
		}
		try {
			OEmbed resposta = http.get()
				.uri(URI.create("https://vimeo.com/api/oembed.json?url=" + URLEncoder.encode(video.link(), StandardCharsets.UTF_8)))
				.header("Referer", origem)
				.retrieve()
				.body(OEmbed.class);
			return montar(video, resposta);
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
				resposta.duration() == null ? 0 : resposta.duration(), resposta.thumbnailUrl());
	}

	private static String minusculo(String hash) {
		return hash == null ? null : hash.toLowerCase();
	}

}
