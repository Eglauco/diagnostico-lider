package br.com.diagnosticolider.conteudos.videos;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * A Panda Video, que guarda e toca os vídeos. É a única classe do servidor que sabe como ela funciona: lê o link que o painel cola e pergunta
 * a ela o título, a duração, a proporção e a imagem. Isso é público (o oEmbed), então não pede chave: quem protege o vídeo são os domínios
 * permitidos na nossa conta de lá, que o player dela confere na hora de tocar.
 */
@Component
public class Panda {

	private static final Logger log = LoggerFactory.getLogger(Panda.class);

	private static final String CODIGO = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

	private static final String BIBLIOTECA = "vz-[0-9a-z]+-[0-9a-z]+";

	private static final String CASA = "\\.tv\\.pandavideo\\.com(?:\\.br)?";

	/** O link do player, sozinho ou dentro do código de incorporar. */
	private static final Pattern PLAYER = Pattern.compile("//player-(" + BIBLIOTECA + ")" + CASA + "/embed/?\\?(?:[^\\s\"'<>#]*[&;])?v=(" + CODIGO + ")",
			Pattern.CASE_INSENSITIVE);

	/** O link do arquivo (HLS), que o painel dela também dá para copiar. */
	private static final Pattern ARQUIVO = Pattern.compile("//b-(" + BIBLIOTECA + ")" + CASA + "/(" + CODIGO + ")/", Pattern.CASE_INSENSITIVE);

	private static final Pattern DAQUI = Pattern.compile("(?:https?://)?[0-9a-z.-]*\\bpandavideo\\.com(?:\\.br)?/[^\\s\"'<>]*", Pattern.CASE_INSENSITIVE);

	private static final Pattern SO_O_CODIGO = Pattern.compile(CODIGO, Pattern.CASE_INSENSITIVE);

	/** O nome do vídeo é o do arquivo que subiu: "Aula 1.mp4" vira "Aula 1". */
	private static final Pattern EXTENSAO = Pattern.compile("\\.(?:mp4|m4v|mov|mkv|avi|webm|wmv|mpe?g)$", Pattern.CASE_INSENSITIVE);

	private static final int MAXIMO_DA_IMAGEM = 8 * 1024 * 1024;

	private static final String SEM_RESPOSTA = "A Panda Video não respondeu agora. Tente de novo em instantes.";

	@JsonIgnoreProperties(ignoreUnknown = true)
	record OEmbed(String title, BigDecimal duration, Integer width, Integer height, @JsonProperty("thumbnail_url") String imagem,
			@JsonProperty("video_external_id") String codigo, @JsonProperty("pullzone_name") String biblioteca) {
	}

	private final RestClient rede;

	@Autowired
	Panda() {
		this(rede());
	}

	Panda(RestClient rede) {
		this.rede = rede;
	}

	/** Quem espera do outro lado é a equipe, com o painel aberto. */
	private static RestClient rede() {
		var fabrica = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
		fabrica.setReadTimeout(Duration.ofSeconds(10));
		return RestClient.builder().requestFactory(fabrica).build();
	}

	static String link(Video video) {
		return "https://player-" + video.chave() + ".tv.pandavideo.com.br/embed/?v=" + video.ref();
	}

	static Optional<Video> ler(String link) {
		String limpo = link == null ? "" : link.strip();
		String comBarras = limpo.contains("//") ? limpo : "//" + limpo;
		for (Pattern padrao : new Pattern[] { PLAYER, ARQUIVO }) {
			Matcher achado = padrao.matcher(comBarras);
			if (achado.find()) {
				return Optional.of(new Video(Provedor.PANDA, minusculo(achado.group(2)), minusculo(achado.group(1))));
			}
		}
		return Optional.empty();
	}

	/** É de lá, mesmo que o link não diga o vídeo inteiro (a página do painel dela, ou só o código do vídeo). */
	static boolean reconhece(String link) {
		return link != null && (DAQUI.matcher(link).find() || SO_O_CODIGO.matcher(link.strip()).matches());
	}

	/** O que ela diz do vídeo deste link. */
	public Ficha perguntar(String link) {
		RegraNegocioException recusa = null;
		for (String endereco : enderecos(link)) {
			try {
				return ficha(rede.get()
					.uri(URI.create("https://api-v2.pandavideo.com.br/oembed?url=" + URLEncoder.encode(endereco, StandardCharsets.UTF_8)))
					.retrieve()
					.body(OEmbed.class));
			}
			catch (RestClientResponseException e) {
				if (e.getStatusCode().value() != 404) {
					log.warn("A Panda Video respondeu {} ao perguntar de um vídeo", e.getStatusCode().value());
					throw new RegraNegocioException(SEM_RESPOSTA);
				}
				recusa = new RegraNegocioException("Não achamos esse vídeo na Panda Video. Confira o link. Se ele acabou de subir, espere alguns minutos.");
			}
			catch (RestClientException e) {
				log.warn("A Panda Video não respondeu: {}", e.getMessage());
				throw new RegraNegocioException(SEM_RESPOSTA);
			}
		}
		throw recusa == null ? new RegraNegocioException(Video.COLE_O_LINK) : recusa;
	}

	/** Os endereços que ela entende para o que foi colado. Só o código pode ser o do player ou o da página do painel dela. */
	private static List<String> enderecos(String link) {
		Optional<Video> video = ler(link);
		if (video.isPresent()) {
			return List.of(link(video.get()));
		}
		String limpo = link == null ? "" : link.strip();
		if (SO_O_CODIGO.matcher(limpo).matches()) {
			String codigo = minusculo(limpo);
			return List.of("https://player.pandavideo.com.br/embed/?v=" + codigo, "https://dashboard.pandavideo.com.br/videos/" + codigo);
		}
		Matcher daqui = DAQUI.matcher(limpo);
		if (!daqui.find()) {
			return List.of();
		}
		String achado = daqui.group().replace("&amp;", "&");
		return List.of(achado.contains("://") ? achado : "https://" + achado);
	}

	static Ficha ficha(OEmbed r) {
		if (r == null || r.codigo() == null || r.biblioteca() == null || !r.codigo().matches(CODIGO) || !r.biblioteca().matches(BIBLIOTECA)) {
			throw new RegraNegocioException(SEM_RESPOSTA);
		}
		int segundos = r.duration() == null ? 0 : r.duration().setScale(0, RoundingMode.HALF_UP).intValue();
		if (segundos <= 0) {
			throw new RegraNegocioException("A Panda Video ainda está preparando esse vídeo. Tente de novo em alguns minutos.");
		}
		String titulo = r.title() == null ? "" : EXTENSAO.matcher(r.title().strip()).replaceFirst("").strip();
		return new Ficha(new Video(Provedor.PANDA, r.codigo(), r.biblioteca()), titulo, segundos, r.width() == null ? 0 : r.width(),
				r.height() == null ? 0 : r.height(), r.imagem());
	}

	/** A imagem do vídeo, como ela a guarda (vazio: não deu). O servidor só baixa do endereço dela. */
	public Optional<byte[]> imagem(Ficha ficha) {
		URI endereco;
		try {
			endereco = URI.create(ficha.imagem() == null ? "" : ficha.imagem().strip());
		}
		catch (IllegalArgumentException e) {
			return Optional.empty();
		}
		String casa = endereco.getHost() == null ? "" : endereco.getHost().toLowerCase(Locale.ROOT);
		if (!"https".equals(endereco.getScheme()) || !(casa.endsWith(".pandavideo.com") || casa.endsWith(".pandavideo.com.br"))) {
			return Optional.empty();
		}
		try {
			byte[] bytes = rede.get().uri(endereco).retrieve().body(byte[].class);
			return Optional.ofNullable(bytes).filter(b -> b.length > 0 && b.length <= MAXIMO_DA_IMAGEM);
		}
		catch (RestClientException e) {
			log.warn("A imagem do vídeo {} não veio da Panda Video: {}", ficha.video().ref(), e.getMessage());
			return Optional.empty();
		}
	}

	private static String minusculo(String texto) {
		return texto.toLowerCase(Locale.ROOT);
	}

}
