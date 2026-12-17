package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.VimeoService.OEmbed;
import br.com.diagnosticolider.conteudos.VimeoService.Video;
import tools.jackson.databind.json.JsonMapper;

class VimeoServiceTest {

	@Test
	void leOLinkDaPaginaEOSoNumero() {
		assertThat(VimeoService.ler("76979871")).isEqualTo(new Video("76979871", null));
		assertThat(VimeoService.ler("  https://vimeo.com/76979871  ")).isEqualTo(new Video("76979871", null));
		assertThat(VimeoService.ler("https://vimeo.com/76979871?share=copy")).isEqualTo(new Video("76979871", null));
		assertThat(VimeoService.ler("vimeo.com/76979871")).isEqualTo(new Video("76979871", null));
	}

	@Test
	void achaONumeroNoFimDoCaminho() {
		assertThat(VimeoService.ler("https://vimeo.com/channels/staffpicks/76979871")).isEqualTo(new Video("76979871", null));
		assertThat(VimeoService.ler("https://vimeo.com/manage/videos/76979871")).isEqualTo(new Video("76979871", null));
		assertThat(VimeoService.ler("https://vimeo.com/manage/videos/76979871/ab12cd34ef")).isEqualTo(new Video("76979871", "ab12cd34ef"));
	}

	@Test
	void guardaOHashDoVideoNaoListadoEmMinusculas() {
		assertThat(VimeoService.ler("https://vimeo.com/76979871/AB12cd34EF")).isEqualTo(new Video("76979871", "ab12cd34ef"));
		assertThat(VimeoService.ler("https://player.vimeo.com/video/76979871?h=ab12cd34ef&badge=0")).isEqualTo(new Video("76979871", "ab12cd34ef"));
		assertThat(VimeoService.ler("https://player.vimeo.com/video/76979871")).isEqualTo(new Video("76979871", null));
	}

	@Test
	void hashSoComDigitosNaoViraONumeroDoVideo() {
		assertThat(VimeoService.ler("https://vimeo.com/76979871/1234567890")).isEqualTo(new Video("76979871", "1234567890"));
	}

	@Test
	void aceitaOCodigoDeIncorporacaoColadoInteiro() {
		String codigo = "<iframe src=\"https://player.vimeo.com/video/76979871?h=ab12cd34ef&amp;badge=0&amp;autopause=0\""
				+ " width=\"640\" height=\"360\" frameborder=\"0\" allow=\"autoplay; fullscreen\"></iframe>";
		assertThat(VimeoService.ler(codigo)).isEqualTo(new Video("76979871", "ab12cd34ef"));
	}

	@Test
	void montaOLinkComOHash() {
		assertThat(new Video("76979871", "ab12cd34ef").link()).isEqualTo("https://vimeo.com/76979871/ab12cd34ef");
		assertThat(new Video("76979871", null).link()).isEqualTo("https://vimeo.com/76979871");
	}

	@Test
	void vazioNaoEhVideoELinkDeForaEhRecusado() {
		assertThat(VimeoService.ler(null)).isNull();
		assertThat(VimeoService.ler("   ")).isNull();
		assertThatThrownBy(() -> VimeoService.ler("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Cole o link do vídeo no Vimeo");
		assertThatThrownBy(() -> VimeoService.ler("https://vimeo.com/sobre")).isInstanceOf(RegraNegocioException.class);
		assertThatThrownBy(() -> VimeoService.ler("1234")).isInstanceOf(RegraNegocioException.class);
	}

	@Test
	void soAceitaJpegComoMiniatura() {
		assertThat(VimeoService.ehJpeg(new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0 })).isTrue();
		assertThat(VimeoService.ehJpeg(new byte[] { 'R', 'I', 'F', 'F' })).isFalse();
		assertThat(VimeoService.ehJpeg(new byte[] { (byte) 0x89, 'P', 'N', 'G' })).isFalse();
		assertThat(VimeoService.ehJpeg(null)).isFalse();
	}

	@Test
	void aChaveDaMiniaturaQueOPainelMandaPrecisaSerDaS3() {
		assertThat(ConteudoAdminService.chaveDaMiniatura("0123456789abcdef")).isEqualTo("0123456789abcdef");
		assertThat(ConteudoAdminService.chaveDaMiniatura("https://i.vimeocdn.com/video/1-d_640")).isNull();
		assertThat(ConteudoAdminService.chaveDaMiniatura("../empresas/1/lo")).isNull();
		assertThat(ConteudoAdminService.chaveDaMiniatura(null)).isNull();
	}


	private static final JsonMapper JSON = new JsonMapper();

	private static final Video VIDEO = new Video("76979871", null);

	@Test
	void respostaCompletaDoOEmbedViraAInformacaoDoVideo() {
		OEmbed resposta = JSON.readValue("""
				{"type":"video","title":"Aula 1","duration":754,"thumbnail_url":"https://i.vimeocdn.com/video/1-d_640",
				"domain_status_code":200,"video_id":76979871}""", OEmbed.class);
		assertThat(VimeoService.montar(VIDEO, resposta)).isEqualTo(new ConteudoDtos.InfoDoVimeo("76979871", null,
				"https://vimeo.com/76979871", "Aula 1", 754, null, null));
	}

	@Test
	void videoQueNaoIncorporaNoPortalEhRecusado() {
		// O Vimeo responde 200 mesmo assim: só com o player, ou avisando o domínio recusado.
		OEmbed soOPlayer = JSON.readValue("""
				{"type":"video","version":"1.0","provider_name":"Vimeo","provider_url":"https://vimeo.com/",
				"html":"<iframe src=\\"https://player.vimeo.com/video/76979871\\"></iframe>","width":640,"height":360,
				"video_id":76979871,"uri":"/videos/76979871"}""", OEmbed.class);
		OEmbed dominioRecusado = JSON.readValue("""
				{"type":"video","title":"Aula 1","duration":754,"domain_status_code":403}""", OEmbed.class);
		for (OEmbed resposta : new OEmbed[] { soOPlayer, dominioRecusado }) {
			assertThatThrownBy(() -> VimeoService.montar(VIDEO, resposta)).isInstanceOf(RegraNegocioException.class)
				.hasMessageContaining("pode ser incorporado no portal");
		}
	}

}
