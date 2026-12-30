package br.com.diagnosticolider.conteudos.videos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.mock.http.client.MockClientHttpResponse;
import org.springframework.web.client.RestClient;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/** O link que a equipe cola e o que a Panda Video responde, no formato de verdade do oEmbed dela. */
class PandaTest {

	private static final String BIBLIOTECA = "vz-0a1b2c3d-e4f";

	private static final String CODIGO = "3b101f05-84aa-4de0-9b64-71f1855388af";

	private static final Video VIDEO = new Video(Provedor.PANDA, CODIGO, BIBLIOTECA);

	private static final String DO_PLAYER = "https://player-vz-0a1b2c3d-e4f.tv.pandavideo.com.br/embed/?v=" + CODIGO;

	private static final String RESPOSTA = """
			{"type":"video","version":"1.0","provider_name":"Panda Video","thumbnail_width":560,"thumbnail_height":315,
			 "title":"Aula 1 - Feedback que move.mp4","thumbnail_url":"https://cdn.pandavideo.com/vz-0a1b2c3d-e4f/3b101f05-84aa-4de0-9b64-71f1855388af/thumbnail.jpg",
			 "duration":107.4,"width":1920,"height":1080,"video_id":"b2454087-50d5-4b68-9982-f2c84a8adc14",
			 "video_external_id":"3b101f05-84aa-4de0-9b64-71f1855388af","pullzone_name":"vz-0a1b2c3d-e4f"}""";

	private final Map<String, Object> respostas = new HashMap<>();

	private final List<URI> pedidos = new ArrayList<>();

	private boolean foraDoAr;

	private final Panda panda = new Panda(RestClient.builder().requestFactory((endereco, metodo) -> new MockClientHttpRequest(metodo, endereco) {

		@Override
		protected ClientHttpResponse executeInternal() throws IOException {
			pedidos.add(endereco);
			if (foraDoAr) {
				throw new IOException("sem rede");
			}
			Object r = respostas.getOrDefault(endereco.toString(), 404);
			byte[] corpo = r instanceof byte[] b ? b : r instanceof String s ? s.getBytes(StandardCharsets.UTF_8)
					: "{\"errCode\":\"NotFound\"}".getBytes(StandardCharsets.UTF_8);
			var resposta = new MockClientHttpResponse(corpo, HttpStatusCode.valueOf(r instanceof Integer estado ? estado : 200));
			resposta.getHeaders().setContentType(r instanceof byte[] ? MediaType.APPLICATION_OCTET_STREAM : MediaType.APPLICATION_JSON);
			return resposta;
		}

	}).build());

	// ------------------------------------------------------------------ o link

	@Test
	void oLinkDoPlayerDizTudo() {
		for (String link : List.of(DO_PLAYER, "  " + DO_PLAYER + "  ", "player-vz-0a1b2c3d-e4f.tv.pandavideo.com.br/embed/?v=" + CODIGO,
				"https://player-vz-0a1b2c3d-e4f.tv.pandavideo.com/embed/?v=" + CODIGO,
				"https://player-vz-0a1b2c3d-e4f.tv.pandavideo.com.br/embed?v=" + CODIGO.toUpperCase() + "&autoplay=true",
				"https://player-vz-0a1b2c3d-e4f.tv.pandavideo.com.br/embed/?color=1F8A5B&v=" + CODIGO,
				"https://b-vz-0a1b2c3d-e4f.tv.pandavideo.com.br/" + CODIGO + "/playlist.m3u8")) {
			assertThat(Video.ler(link)).as(link).contains(VIDEO);
		}
	}

	@Test
	void oCodigoDeIncorporarInteiroTambemServe() {
		String iframe = "<iframe id=\"panda-" + CODIGO + "\" src=\"" + DO_PLAYER + "&amp;color=fff\" style=\"border:none;position:absolute;top:0;left:0;\""
				+ " allow=\"accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture\" allowfullscreen=true width=\"100%\" height=\"100%\"></iframe>";
		assertThat(Video.ler(iframe)).contains(VIDEO);
	}

	@Test
	void oLinkGuardadoVoltaASerOMesmoVideo() {
		assertThat(VIDEO.link()).isEqualTo(DO_PLAYER);
		assertThat(Video.de(VIDEO.link())).isEqualTo(VIDEO);
	}

	/** O painel dela mostra outro número, que só ela sabe traduzir. */
	@Test
	void umLinkDelaQueNaoDizTudoFicaParaPerguntar() {
		for (String link : List.of("https://dashboard.pandavideo.com.br/videos/b2454087-50d5-4b68-9982-f2c84a8adc14",
				"https://dashboard.pandavideo.com.br/#/videos/b2454087-50d5-4b68-9982-f2c84a8adc14", "https://player.pandavideo.com.br/embed/?v=" + CODIGO,
				"b2454087-50d5-4b68-9982-f2c84a8adc14")) {
			assertThat(Video.ler(link)).as(link).isEmpty();
		}
	}

	@Test
	void umLinkDeOutroLugarNaoServe() {
		for (String link : List.of("https://www.youtube.com/watch?v=abc", "aula 1", "", "   ", "https://pandavideo.com.br.exemplo.test/embed/?v=" + CODIGO)) {
			assertThatThrownBy(() -> Video.ler(link)).as(link).isInstanceOf(RegraNegocioException.class).hasMessageContaining("Cole o link do vídeo na Panda Video");
		}
		assertThatThrownBy(() -> Video.ler(null)).isInstanceOf(RegraNegocioException.class);
	}

	/** O que já estava no Vimeo: o painel devolve o link ao salvar, e ele precisa ser o mesmo vídeo. */
	@Test
	void oLinkDoVimeoContinuaValendoParaOQueJaEstavaLa() {
		assertThat(Video.ler("https://vimeo.com/76979871")).contains(new Video(Provedor.VIMEO, "76979871", null));
		assertThat(Video.ler("https://vimeo.com/76979871/AB12cd34ef")).contains(new Video(Provedor.VIMEO, "76979871", "ab12cd34ef"));
		assertThat(Video.ler("https://player.vimeo.com/video/76979871?h=ab12cd34ef&badge=0")).contains(new Video(Provedor.VIMEO, "76979871", "ab12cd34ef"));
		for (Video v : List.of(new Video(Provedor.VIMEO, "76979871", null), new Video(Provedor.VIMEO, "76979871", "1234567890"))) {
			assertThat(Video.de(v.link())).isEqualTo(v);
		}
		assertThatThrownBy(() -> Video.ler("https://vimeo.com/manage/videos")).isInstanceOf(RegraNegocioException.class);
	}

	// ------------------------------------------------------------------ o que ela responde

	private static String pergunta(String link) {
		return "https://api-v2.pandavideo.com.br/oembed?url=" + java.net.URLEncoder.encode(link, StandardCharsets.UTF_8);
	}

	@Test
	void aFichaTrazOTituloADuracaoEAProporcao() {
		respostas.put(pergunta(DO_PLAYER), RESPOSTA);

		Ficha ficha = panda.perguntar(DO_PLAYER + "&autoplay=true");

		assertThat(ficha.video()).isEqualTo(VIDEO);
		assertThat(ficha.titulo()).isEqualTo("Aula 1 - Feedback que move");
		assertThat(ficha.segundos()).isEqualTo(107);
		assertThat(ficha.largura()).isEqualTo(1920);
		assertThat(ficha.altura()).isEqualTo(1080);
	}

	@Test
	void aPaginaDoPainelDelaViraOVideoDeVerdade() {
		String pagina = "https://dashboard.pandavideo.com.br/videos/b2454087-50d5-4b68-9982-f2c84a8adc14";
		respostas.put(pergunta(pagina), RESPOSTA);
		assertThat(panda.perguntar(pagina).video()).isEqualTo(VIDEO);
		assertThat(panda.perguntar("dashboard.pandavideo.com.br/videos/b2454087-50d5-4b68-9982-f2c84a8adc14").video()).isEqualTo(VIDEO);
	}

	/** Só o código: primeiro como o do player; se ela não achar, como o da página do painel. */
	@Test
	void soOCodigoTambemAcha() {
		respostas.put(pergunta("https://dashboard.pandavideo.com.br/videos/b2454087-50d5-4b68-9982-f2c84a8adc14"), RESPOSTA);
		assertThat(panda.perguntar("B2454087-50d5-4b68-9982-f2c84a8adc14").video()).isEqualTo(VIDEO);
		assertThat(pedidos).hasSize(2);
	}

	@Test
	void osErrosDizemOQueFazer() {
		assertThatThrownBy(() -> panda.perguntar(DO_PLAYER)).hasMessageContaining("Não achamos esse vídeo na Panda Video");
		respostas.put(pergunta(DO_PLAYER), 500);
		assertThatThrownBy(() -> panda.perguntar(DO_PLAYER)).hasMessageContaining("não respondeu agora");
		respostas.put(pergunta(DO_PLAYER), RESPOSTA.replace("\"duration\":107.4", "\"duration\":null"));
		assertThatThrownBy(() -> panda.perguntar(DO_PLAYER)).hasMessageContaining("ainda está preparando");
		respostas.put(pergunta(DO_PLAYER), "{\"title\":\"sem o resto\"}");
		assertThatThrownBy(() -> panda.perguntar(DO_PLAYER)).hasMessageContaining("não respondeu agora");
		foraDoAr = true;
		assertThatThrownBy(() -> panda.perguntar(DO_PLAYER)).isInstanceOf(RegraNegocioException.class).hasMessageContaining("não respondeu agora");
	}

	/** A biblioteca vira parte de um endereço no navegador de quem assiste: só entra no formato dela. */
	@Test
	void umaBibliotecaEstranhaNaoEntra() {
		respostas.put(pergunta(DO_PLAYER), RESPOSTA.replace("\"pullzone_name\":\"vz-0a1b2c3d-e4f\"", "\"pullzone_name\":\"vz-0a1b2c3d-e4f.exemplo.test/\""));
		assertThatThrownBy(() -> panda.perguntar(DO_PLAYER)).isInstanceOf(RegraNegocioException.class);
	}

	// ------------------------------------------------------------------ a imagem

	@Test
	void aImagemSoVemDoEnderecoDela() {
		byte[] jpeg = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1 };
		String nela = "https://cdn.pandavideo.com/" + BIBLIOTECA + "/" + CODIGO + "/thumbnail.jpg";
		respostas.put(nela, jpeg);
		assertThat(panda.imagem(ficha(nela))).hasValue(jpeg);

		pedidos.clear();
		for (String fora : new String[] { null, "", "http://cdn.pandavideo.com/a.jpg", "https://exemplo.test/a.jpg", "https://pandavideo.com.exemplo.test/a.jpg",
				"https://naopandavideo.com/a.jpg", "não é um endereço", "https://localhost/a.jpg" }) {
			assertThat(panda.imagem(ficha(fora))).as(String.valueOf(fora)).isEmpty();
		}
		assertThat(pedidos).isEmpty();
	}

	@Test
	void semImagemOuGrandeDemaisSegueSemEla() {
		String nela = "https://cdn.pandavideo.com/a/thumbnail.jpg";
		assertThat(panda.imagem(ficha(nela))).isEmpty();
		respostas.put(nela, new byte[8 * 1024 * 1024 + 1]);
		assertThat(panda.imagem(ficha(nela))).isEmpty();
		foraDoAr = true;
		assertThat(panda.imagem(ficha(nela))).isEmpty();
	}

	private static Ficha ficha(String imagem) {
		return new Ficha(VIDEO, "Aula 1", 107, 1920, 1080, imagem);
	}

}
