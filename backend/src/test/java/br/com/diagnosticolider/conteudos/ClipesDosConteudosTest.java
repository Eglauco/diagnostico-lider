package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.function.Consumer;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.videos.Ficha;
import br.com.diagnosticolider.conteudos.videos.Panda;
import br.com.diagnosticolider.conteudos.videos.Provedor;
import br.com.diagnosticolider.conteudos.videos.Video;

/** Os clipes de um conteúdo: só vídeo em pé e curto, a ordem, a frase e a imagem que sai da S3 com o clipe. */
class ClipesDosConteudosTest {

	private static final String BIBLIOTECA = "vz-0a1b2c3d-e4f";

	private static final Video VIDEO = video(1);

	private final ConteudoAdminService conteudos = mock(ConteudoAdminService.class);

	private final Panda panda = mock(Panda.class);

	private final ArquivosDoCatalogo arquivos = mock(ArquivosDoCatalogo.class);

	private final VideosDoCatalogo videos = spy(new VideosDoCatalogo(panda, arquivos));

	private final ClipesAdminService servico = new ClipesAdminService(conteudos, mock(ConteudoRepository.class), videos, arquivos,
			mock(QuemEsta.class), new TransactionTemplate(mock(PlatformTransactionManager.class)));

	private Conteudo conteudo;

	@BeforeEach
	void umConteudo() {
		conteudo = new Conteudo(new Categoria("trilhas", 1, Instant.EPOCH), "Feedback", "feedback", 2026, Instant.EPOCH, "Teste");
		when(conteudos.buscar(1L)).thenReturn(conteudo);
		when(panda.perguntar(any())).thenAnswer(i -> ficha(Video.de(i.getArgument(0)), 31, 1080, 1920));
		doReturn("0123456789abcdef").when(videos).imagemDoClipe(any(Ficha.class));
	}

	@Test
	void oVideoEmPeEntraComADuracaoAFraseEAImagem() {
		servico.adicionar(1L, link(1), "  O erro que trava\n a sua promoção  ");
		servico.adicionar(1L, link(2) + "&autoplay=true", null);

		assertThat(conteudo.getClipes()).extracting(Clipe::getOrdem, Clipe::getVideo, Clipe::getSegundos, Clipe::getFrase, Clipe::getMiniatura)
			.containsExactly(tuple(1, video(1), 31, "O erro que trava a sua promoção", "0123456789abcdef"),
					tuple(2, video(2), 31, "", "0123456789abcdef"));
	}

	@Test
	void soEntraVideoEmPeECurto() {
		// 9:16, a tela inteira de um celular comprido (9:19,5) e o 10:16.
		for (int[] medida : new int[][] { { 240, 426 }, { 1080, 2340 }, { 1000, 1600 } }) {
			assertThatCode(() -> ClipesAdminService.conferir(ficha(VIDEO, 60, medida[0], medida[1]))).doesNotThrowAnyException();
		}
		recusa(ficha(VIDEO, 60, 426, 240), "está deitado");
		recusa(ficha(VIDEO, 60, 240, 240), "está deitado");
		recusa(ficha(VIDEO, 60, 240, 300), "não está no formato 9:16");
		recusa(ficha(VIDEO, 60, 0, 0), "não está no formato 9:16");
		recusa(ficha(VIDEO, 181, 240, 426), "passa de 3 minutos");
		assertThatCode(() -> ClipesAdminService.conferir(ficha(VIDEO, 180, 240, 426))).doesNotThrowAnyException();
	}

	@Test
	void oVideoRecusadoNaoCopiaImagemNemEntra() {
		doReturn(ficha(VIDEO, 60, 1920, 1080)).when(panda).perguntar(any());
		assertThatThrownBy(() -> servico.adicionar(1L, link(1), null)).satisfies(noCampo("video"));
		verify(videos, never()).imagemDoClipe(any(Ficha.class));
		assertThat(conteudo.getClipes()).isEmpty();
	}

	@Test
	void oMesmoVideoNaoEntraDuasVezesEOLimiteEhDez() {
		servico.adicionar(1L, link(1), null);
		assertThatThrownBy(() -> servico.adicionar(1L, "https://b-vz-0a1b2c3d-e4f.tv.pandavideo.com.br/" + video(1).ref() + "/playlist.m3u8", null))
			.hasMessageContaining("já é um clipe deste conteúdo").satisfies(noCampo("video"));

		for (int i = 1; i < ClipesAdminService.MAXIMO_POR_CONTEUDO; i++) {
			servico.adicionar(1L, link(10 + i), null);
		}
		assertThatThrownBy(() -> servico.adicionar(1L, link(99), null)).hasMessageContaining("Use até 10 clipes");
	}

	@Test
	void oLinkErradoApontaOCampo() {
		for (String link : new String[] { "https://youtube.com/shorts/abc", "  ", "https://vimeo.com/1218539975" }) {
			assertThatThrownBy(() -> servico.adicionar(1L, link, null)).satisfies(noCampo("video"));
		}
		doThrow(new RegraNegocioException("Não achamos esse vídeo na Panda Video.")).when(panda).perguntar(any());
		assertThatThrownBy(() -> servico.adicionar(1L, link(1), null)).satisfies(noCampo("video"));
	}

	@Test
	void aFraseTemAte200Caracteres() {
		assertThat(ClipesAdminService.frase(null)).isEmpty();
		assertThat(ClipesAdminService.frase("  " + "x".repeat(200) + " ")).hasSize(200);
		assertThatThrownBy(() -> ClipesAdminService.frase("x".repeat(201))).satisfies(noCampo("frase"));
	}

	@Test
	void mudaAOrdemETirarRenumeraEApagaAImagem() {
		clipe(11L, 1, 1, "aaaaaaaaaaaaaaaa");
		clipe(12L, 2, 2, "bbbbbbbbbbbbbbbb");
		clipe(13L, 3, 3, null);

		servico.ordenar(1L, List.of(13L, 11L, 12L));
		assertThat(conteudo.getClipes()).extracting(Clipe::getId, Clipe::getOrdem).containsExactly(tuple(13L, 1), tuple(11L, 2), tuple(12L, 3));

		servico.tirar(1L, 11L);
		assertThat(conteudo.getClipes()).extracting(Clipe::getId, Clipe::getOrdem).containsExactly(tuple(13L, 1), tuple(12L, 2));
		verify(arquivos).apagarDepoisDoCommit(List.of("conteudos/clipes/aaaaaaaaaaaaaaaa-480.jpg", "conteudos/clipes/aaaaaaaaaaaaaaaa-1080.jpg",
				"conteudos/clipes/aaaaaaaaaaaaaaaa.mp4"));
	}

	/** O atalho provisório dos primeiros clipes: o player pede o arquivo aqui, e ele vem da S3. */
	@Test
	void oClipeDaS3LevaAoArquivo() {
		String chave = "aaaaaaaaaaaaaaaa";
		assertThat(new Video(Provedor.S3, chave, null).link()).isEqualTo("/api/public/player/clipe/" + chave);
		when(arquivos.url("conteudos/clipes/aaaaaaaaaaaaaaaa.mp4")).thenReturn("https://bucket.exemplo/clipe.mp4?assinado=1");

		var resposta = new PlayerDoAppController(mock(BilhetesDoPlayer.class), arquivos).clipe(chave);

		assertThat(resposta.getStatusCode().value()).isEqualTo(302);
		assertThat(resposta.getHeaders().getLocation()).hasToString("https://bucket.exemplo/clipe.mp4?assinado=1");
	}

	@Test
	void aOrdemComClipesQueMudaramPedeParaRecarregar() {
		clipe(11L, 1, 1, null);
		clipe(12L, 2, 2, null);
		for (List<Long> ids : List.of(List.of(11L), List.of(11L, 11L), List.of(11L, 99L))) {
			assertThatThrownBy(() -> servico.ordenar(1L, ids)).isInstanceOf(RegraNegocioException.class).hasMessageContaining("Recarregue");
		}
	}

	private void clipe(long id, int ordem, int numero, String miniatura) {
		Clipe c = new Clipe(conteudo, ordem, video(numero), 30, "", miniatura, Instant.EPOCH);
		ReflectionTestUtils.setField(c, "id", id);
		conteudo.getClipes().add(c);
	}

	private static Video video(int numero) {
		return new Video(Provedor.PANDA, "3b101f05-84aa-4de0-9b64-%012d".formatted(numero), BIBLIOTECA);
	}

	private static String link(int numero) {
		return video(numero).link();
	}

	private static Ficha ficha(Video video, int segundos, int largura, int altura) {
		return new Ficha(video, "Clipe", segundos, largura, altura, null);
	}

	private static void recusa(Ficha video, String mensagem) {
		assertThatThrownBy(() -> ClipesAdminService.conferir(video)).hasMessageContaining(mensagem).satisfies(noCampo("video"));
	}

	private static Consumer<Throwable> noCampo(String campo) {
		return e -> assertThat(((RegraNegocioException) e).getBody().getProperties()).containsKey("campos")
			.extractingByKey("campos").asInstanceOf(org.assertj.core.api.InstanceOfAssertFactories.MAP).containsKey(campo);
	}

}
