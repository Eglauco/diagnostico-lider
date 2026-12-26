package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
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
import br.com.diagnosticolider.conteudos.VimeoService.Video;
import br.com.diagnosticolider.conteudos.VimeoService.VideoDoClipe;

/** Os clipes de um conteúdo: só vídeo em pé e curto, a ordem, a frase e a imagem que sai da S3 com o clipe. */
class ClipesDosConteudosTest {

	private static final Video VIDEO = new Video("1218539975", null);

	private final ConteudoAdminService conteudos = mock(ConteudoAdminService.class);

	private final VimeoService vimeo = mock(VimeoService.class);

	private final ArquivosDoCatalogo arquivos = mock(ArquivosDoCatalogo.class);

	private final ClipesAdminService servico = new ClipesAdminService(conteudos, mock(ConteudoRepository.class), vimeo, arquivos,
			mock(QuemEsta.class), new TransactionTemplate(mock(PlatformTransactionManager.class)));

	private Conteudo conteudo;

	@BeforeEach
	void umConteudo() {
		conteudo = new Conteudo(new Categoria("trilhas", 1, Instant.EPOCH), "Feedback", "feedback", 2026, Instant.EPOCH, "Teste");
		when(conteudos.buscar(1L)).thenReturn(conteudo);
		when(vimeo.clipe(any())).thenAnswer(i -> new VideoDoClipe(i.getArgument(0), 31, 240, 426, "https://i.vimeocdn.com/video/1-d_200x150"));
		when(vimeo.miniaturaDoClipe(any(VideoDoClipe.class))).thenReturn("0123456789abcdef");
	}

	@Test
	void oVideoEmPeEntraComADuracaoAFraseEAImagem() {
		servico.adicionar(1L, "https://vimeo.com/1218539975", "  O erro que trava\n a sua promoção  ");
		servico.adicionar(1L, "https://vimeo.com/1001227737/abc123def4", null);

		assertThat(conteudo.getClipes()).extracting(Clipe::getOrdem, Clipe::getVimeoId, Clipe::getVimeoHash, Clipe::getSegundos, Clipe::getFrase,
				Clipe::getMiniatura)
			.containsExactly(tuple(1, "1218539975", null, 31, "O erro que trava a sua promoção", "0123456789abcdef"),
					tuple(2, "1001227737", "abc123def4", 31, "", "0123456789abcdef"));
	}

	@Test
	void soEntraVideoEmPeECurto() {
		// 9:16, a tela inteira de um celular comprido (9:19,5) e o 10:16.
		for (int[] medida : new int[][] { { 240, 426 }, { 1080, 2340 }, { 1000, 1600 } }) {
			assertThatCode(() -> ClipesAdminService.conferir(new VideoDoClipe(VIDEO, 60, medida[0], medida[1], null))).doesNotThrowAnyException();
		}
		recusa(new VideoDoClipe(VIDEO, 60, 426, 240, null), "está deitado");
		recusa(new VideoDoClipe(VIDEO, 60, 240, 240, null), "está deitado");
		recusa(new VideoDoClipe(VIDEO, 60, 240, 300, null), "não está no formato 9:16");
		recusa(new VideoDoClipe(VIDEO, 60, 0, 0, null), "não está no formato 9:16");
		recusa(new VideoDoClipe(VIDEO, 0, 240, 426, null), "ainda está preparando");
		recusa(new VideoDoClipe(VIDEO, 181, 240, 426, null), "passa de 3 minutos");
		assertThatCode(() -> ClipesAdminService.conferir(new VideoDoClipe(VIDEO, 180, 240, 426, null))).doesNotThrowAnyException();
	}

	@Test
	void oVideoRecusadoNaoCopiaImagemNemEntra() {
		when(vimeo.clipe(any())).thenReturn(new VideoDoClipe(VIDEO, 60, 426, 240, "https://i.vimeocdn.com/video/1-d_295x166"));
		assertThatThrownBy(() -> servico.adicionar(1L, "https://vimeo.com/1218539975", null)).satisfies(noCampo("vimeo"));
		verify(vimeo, never()).miniaturaDoClipe(any(VideoDoClipe.class));
		assertThat(conteudo.getClipes()).isEmpty();
	}

	@Test
	void oMesmoVideoNaoEntraDuasVezesEOLimiteEhDez() {
		servico.adicionar(1L, "https://vimeo.com/1218539975", null);
		assertThatThrownBy(() -> servico.adicionar(1L, "https://player.vimeo.com/video/1218539975", null))
			.hasMessageContaining("já é um clipe deste conteúdo").satisfies(noCampo("vimeo"));

		for (int i = 1; i < ClipesAdminService.MAXIMO_POR_CONTEUDO; i++) {
			servico.adicionar(1L, "https://vimeo.com/100000000" + i, null);
		}
		assertThatThrownBy(() -> servico.adicionar(1L, "https://vimeo.com/2000000000", null)).hasMessageContaining("Use até 10 clipes");
	}

	@Test
	void oLinkErradoApontaOCampo() {
		assertThatThrownBy(() -> servico.adicionar(1L, "https://youtube.com/shorts/abc", null)).satisfies(noCampo("vimeo"));
		assertThatThrownBy(() -> servico.adicionar(1L, "  ", null)).satisfies(noCampo("vimeo"));
	}

	@Test
	void aFraseTemAte200Caracteres() {
		assertThat(ClipesAdminService.frase(null)).isEmpty();
		assertThat(ClipesAdminService.frase("  " + "x".repeat(200) + " ")).hasSize(200);
		assertThatThrownBy(() -> ClipesAdminService.frase("x".repeat(201))).satisfies(noCampo("frase"));
	}

	@Test
	void mudaAOrdemETirarRenumeraEApagaAImagem() {
		clipe(11L, 1, "1000000001", "aaaaaaaaaaaaaaaa");
		clipe(12L, 2, "1000000002", "bbbbbbbbbbbbbbbb");
		clipe(13L, 3, "1000000003", null);

		servico.ordenar(1L, List.of(13L, 11L, 12L));
		assertThat(conteudo.getClipes()).extracting(Clipe::getId, Clipe::getOrdem).containsExactly(tuple(13L, 1), tuple(11L, 2), tuple(12L, 3));

		servico.tirar(1L, 11L);
		assertThat(conteudo.getClipes()).extracting(Clipe::getId, Clipe::getOrdem).containsExactly(tuple(13L, 1), tuple(12L, 2));
		verify(arquivos).apagarDepoisDoCommit(List.of("conteudos/clipes/aaaaaaaaaaaaaaaa-480.jpg", "conteudos/clipes/aaaaaaaaaaaaaaaa-1080.jpg"));
	}

	@Test
	void aOrdemComClipesQueMudaramPedeParaRecarregar() {
		clipe(11L, 1, "1000000001", null);
		clipe(12L, 2, "1000000002", null);
		for (List<Long> ids : List.of(List.of(11L), List.of(11L, 11L), List.of(11L, 99L))) {
			assertThatThrownBy(() -> servico.ordenar(1L, ids)).isInstanceOf(RegraNegocioException.class).hasMessageContaining("Recarregue");
		}
	}

	private void clipe(long id, int ordem, String vimeo, String miniatura) {
		Clipe c = new Clipe(conteudo, ordem, new Video(vimeo, null), 30, "", miniatura, Instant.EPOCH);
		ReflectionTestUtils.setField(c, "id", id);
		conteudo.getClipes().add(c);
	}

	private static void recusa(VideoDoClipe video, String mensagem) {
		assertThatThrownBy(() -> ClipesAdminService.conferir(video)).hasMessageContaining(mensagem).satisfies(noCampo("vimeo"));
	}

	private static Consumer<Throwable> noCampo(String campo) {
		return e -> assertThat(((RegraNegocioException) e).getBody().getProperties()).containsKey("campos")
			.extractingByKey("campos").asInstanceOf(org.assertj.core.api.InstanceOfAssertFactories.MAP).containsKey(campo);
	}

}
