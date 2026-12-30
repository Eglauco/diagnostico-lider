package br.com.diagnosticolider.conteudos.videos;

import java.util.Locale;

/** Quem guarda e toca um vídeo. */
public enum Provedor {

	/** Onde os vídeos ficam desde 28/12/2026. */
	PANDA,

	/** Onde ficavam antes. Toca só o que já estava lá: um vídeo novo entra pela Panda Video. */
	VIMEO;

	/** Como o portal e o app o chamam: "panda" ou "vimeo". */
	public String codigo() {
		return name().toLowerCase(Locale.ROOT);
	}

}
