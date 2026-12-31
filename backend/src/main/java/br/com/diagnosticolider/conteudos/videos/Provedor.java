package br.com.diagnosticolider.conteudos.videos;

import java.util.Locale;

/** Quem guarda e toca um vídeo. */
public enum Provedor {

	/** Onde os vídeos ficam desde 28/12/2026. */
	PANDA,

	/** Onde ficavam antes. Toca só o que já estava lá: um vídeo novo entra pela Panda Video. */
	VIMEO,

	/**
	 * Atalho provisório (31/12/2026): os primeiros clipes do app, em MP4 na nossa S3, até a Panda Video ter os vídeos em pé. Só serve a um
	 * clipe, e não entra pelo painel. Quando nenhum clipe usar mais, sai inteiro (README, "O atalho dos primeiros clipes").
	 */
	S3;

	/** Como o portal e o app o chamam: "panda", "vimeo" ou "s3". */
	public String codigo() {
		return name().toLowerCase(Locale.ROOT);
	}

}
