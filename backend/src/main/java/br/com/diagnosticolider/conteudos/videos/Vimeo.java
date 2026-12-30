package br.com.diagnosticolider.conteudos.videos;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Os vídeos que já estavam no Vimeo quando eles passaram para a Panda Video. O servidor não fala mais com o Vimeo: só entende o link que o
 * painel devolve, para um conteúdo antigo continuar podendo ser salvo.
 */
final class Vimeo {

	private static final Pattern PLAYER = Pattern.compile("player\\.vimeo\\.com/video/(\\d{5,12})(?:[^#]*[?&]h=([0-9a-fA-F]{6,20}))?");

	/** vimeo.com/123 e vimeo.com/123/abc: o número logo depois do domínio (o hash pode ter só dígitos). */
	private static final Pattern PAGINA = Pattern.compile("vimeo\\.com/(\\d{5,12})(?:/([0-9a-fA-F]{6,20}))?(?:[/?#]|$)");

	private Vimeo() {
	}

	static String link(Video video) {
		return "https://vimeo.com/" + video.ref() + (video.chave() == null ? "" : "/" + video.chave());
	}

	static Optional<Video> ler(String link) {
		String limpo = link == null ? "" : link.strip();
		for (Pattern padrao : new Pattern[] { PLAYER, PAGINA }) {
			Matcher achado = padrao.matcher(limpo);
			if (achado.find()) {
				String hash = achado.group(2);
				return Optional.of(new Video(Provedor.VIMEO, achado.group(1), hash == null ? null : hash.toLowerCase(Locale.ROOT)));
			}
		}
		return Optional.empty();
	}

}
