package br.com.diagnosticolider.conteudos.videos;

import java.util.Optional;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/**
 * Um vídeo, onde ele estiver: quem o toca, o código dele lá e a chave que o player pede junto (na Panda Video, a biblioteca; no Vimeo, o hash
 * do vídeo não listado). O painel cola e recebe de volta o link; o portal e o app recebem as três partes.
 */
@Embeddable
public record Video(@Enumerated(EnumType.STRING) Provedor provedor, String ref, String chave) {

	static final String COLE_O_LINK = "Cole o link do vídeo na Panda Video.";

	/** O link que o painel mostra. Ele volta a ser este mesmo vídeo ao salvar. */
	public String link() {
		return switch (provedor) {
			case PANDA -> Panda.link(this);
			case VIMEO -> Vimeo.link(this);
			case S3 -> "/api/public/player/clipe/" + ref;
		};
	}

	/** O vídeo de um link como ele fica guardado ({@link #link()}). */
	public static Video de(String link) {
		return ler(link).orElseThrow(() -> new RegraNegocioException(COLE_O_LINK));
	}

	/**
	 * O vídeo que o link já diz inteiro, sem perguntar a ninguém. Vazio: é um link da Panda Video que não basta, como o da página do painel dela,
	 * que só traz um número interno ({@link Panda#perguntar} resolve). Um link de outro lugar é recusado.
	 */
	public static Optional<Video> ler(String link) {
		Optional<Video> video = Panda.ler(link).or(() -> Vimeo.ler(link));
		if (video.isEmpty() && !Panda.reconhece(link)) {
			throw new RegraNegocioException(COLE_O_LINK);
		}
		return video;
	}

}
