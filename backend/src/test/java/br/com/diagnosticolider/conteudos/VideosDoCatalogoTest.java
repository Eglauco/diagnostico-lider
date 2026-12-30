package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.AulaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.EstruturaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.InfoDoVideo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ModuloPedido;
import br.com.diagnosticolider.conteudos.videos.Ficha;
import br.com.diagnosticolider.conteudos.videos.Panda;
import br.com.diagnosticolider.conteudos.videos.Provedor;
import br.com.diagnosticolider.conteudos.videos.Video;

/** O link que o painel cola até virar um vídeo guardado, com a imagem dele na S3. */
class VideosDoCatalogoTest {

	private static final Video VIDEO = new Video(Provedor.PANDA, "3b101f05-84aa-4de0-9b64-71f1855388af", "vz-0a1b2c3d-e4f");

	private static final String LINK = VIDEO.link();

	private static final String PAGINA = "https://dashboard.pandavideo.com.br/videos/b2454087-50d5-4b68-9982-f2c84a8adc14";

	private static final String VIMEO = "https://vimeo.com/76979871";

	private final Panda panda = mock(Panda.class);

	private final ArquivosDoCatalogo arquivos = mock(ArquivosDoCatalogo.class);

	private final VideosDoCatalogo videos = new VideosDoCatalogo(panda, arquivos);

	@BeforeEach
	void aPandaResponde() throws IOException {
		var saida = new ByteArrayOutputStream();
		ImageIO.write(new BufferedImage(1920, 1080, BufferedImage.TYPE_INT_RGB), "jpg", saida);
		when(panda.perguntar(anyString())).thenReturn(new Ficha(VIDEO, "Aula 1", 107, 1920, 1080, "https://cdn.pandavideo.com/a/thumbnail.jpg"));
		when(panda.imagem(any())).thenReturn(Optional.of(saida.toByteArray()));
		when(arquivos.gravarMiniatura(anyString(), anyMap())).thenAnswer(i -> i.getArgument(0));
		when(arquivos.gravarImagemDoClipe(anyMap())).thenReturn("fedcba9876543210");
		when(arquivos.url(anyString())).thenAnswer(i -> "https://bucket/" + i.getArgument(0));
	}

	@Test
	void colarOLinkTrazOTituloADuracaoEAImagemNaS3() {
		InfoDoVideo info = videos.info(PAGINA, true);

		assertThat(info.link()).isEqualTo(LINK);
		assertThat(info.titulo()).isEqualTo("Aula 1");
		assertThat(info.segundos()).isEqualTo(107);
		assertThat(ConteudoAdminService.chaveDaMiniatura(info.miniatura())).isNotNull();
		assertThat(info.miniaturaUrl()).isEqualTo("https://bucket/conteudos/miniaturas/" + info.miniatura() + "-640.jpg");
	}

	@Test
	void oTrailerNaoGuardaImagem() {
		InfoDoVideo info = videos.info(LINK, false);
		assertThat(info.segundos()).isEqualTo(107);
		assertThat(info.miniatura()).isNull();
		verify(panda, never()).imagem(any());
		verify(arquivos, never()).gravarMiniatura(anyString(), anyMap());
	}

	/** Um arquivo por imagem: buscar de novo o mesmo vídeo não enche o bucket, e as aulas do mesmo vídeo dividem o dele. */
	@Test
	@SuppressWarnings("unchecked")
	void aMesmaImagemTemSempreAMesmaChaveNasDuasLarguras() {
		assertThat(videos.miniatura(VIDEO)).isEqualTo(videos.info(LINK, true).miniatura());

		ArgumentCaptor<Map<Integer, byte[]>> gravadas = ArgumentCaptor.forClass(Map.class);
		verify(arquivos, times(2)).gravarMiniatura(anyString(), gravadas.capture());
		assertThat(gravadas.getValue().keySet()).containsExactlyElementsOf(ArquivosDoCatalogo.LARGURAS_DA_MINIATURA);
	}

	@Test
	void semAImagemOVideoEntraAssimMesmo() {
		when(panda.imagem(any())).thenReturn(Optional.empty(), Optional.of("<Error/>".getBytes()));
		for (int i = 0; i < 2; i++) {
			InfoDoVideo info = videos.info(LINK, true);
			assertThat(info.segundos()).isEqualTo(107);
			assertThat(info.miniatura()).isNull();
			assertThat(info.miniaturaUrl()).isNull();
		}
		when(panda.perguntar(anyString())).thenThrow(new RegraNegocioException("A Panda Video não respondeu agora."));
		assertThat(videos.miniatura(VIDEO)).isNull();
		assertThat(videos.imagemDoClipe(VIDEO)).isNull();
	}

	@Test
	void umVideoNovoDoVimeoEhRecusado() {
		assertThatThrownBy(() -> videos.info(VIMEO, true)).isInstanceOf(RegraNegocioException.class).hasMessageContaining("agora ficam na Panda Video");
		verify(panda, never()).perguntar(anyString());
	}

	/** Salvar um conteúdo inteiro não pode depender da internet de ninguém: só o link que não diz tudo pergunta. */
	@Test
	void soPerguntaQuandoOLinkNaoDizTudo() {
		assertThat(videos.endereco(null)).isNull();
		assertThat(videos.endereco("  ")).isNull();
		assertThat(videos.endereco(LINK + "&autoplay=true")).isEqualTo(LINK);
		assertThat(videos.endereco(VIMEO + "/AB12CD34EF")).isEqualTo(VIMEO + "/ab12cd34ef");
		verify(panda, never()).perguntar(anyString());

		assertThat(videos.endereco(PAGINA)).isEqualTo(LINK);
		verify(panda).perguntar(PAGINA);
	}

	@Test
	void oErroDizDeQualAulaEh() {
		var pedido = new EstruturaPedido(List.of(new ModuloPedido(1L, "Módulo 1",
				List.of(new AulaPedido(1L, "Aula certa", "", PAGINA, 107, null), new AulaPedido(null, "Aula errada ", "", null, 0, null)), List.of())));
		EstruturaPedido pronto = videos.enderecos(pedido);
		assertThat(pronto.modulos().getFirst().aulas()).extracting(AulaPedido::video).containsExactly(LINK, null);
		assertThat(pronto.modulos().getFirst().aulas()).extracting(AulaPedido::segundos).containsExactly(107, 0);

		var errado = pedido.comVideos(a -> a.nome().startsWith("Aula errada") ? "https://youtube.com/watch?v=abc" : LINK);
		assertThatThrownBy(() -> videos.enderecos(errado)).hasMessageContaining("Aula \"Aula errada\": Cole o link do vídeo na Panda Video.");
	}

	/** O painel devolve todos os links a cada vez que salva: o vídeo que já era do conteúdo fica, e um outro do Vimeo não entra. */
	@Test
	void oVideoDoVimeoSoFicaSeJaEraDoConteudo() {
		Video deAntes = new Video(Provedor.VIMEO, "76979871", null);
		assertThat(ConteudoAdminService.video(VIMEO, Set.of(deAntes))).isEqualTo(deAntes);
		assertThatThrownBy(() -> ConteudoAdminService.video("https://vimeo.com/76979872", Set.of(deAntes))).hasMessageContaining("agora ficam na Panda Video");
		assertThatThrownBy(() -> ConteudoAdminService.video(VIMEO, Set.of())).hasMessageContaining("agora ficam na Panda Video");
		assertThat(ConteudoAdminService.video(LINK, Set.of())).isEqualTo(VIDEO);
		assertThat(ConteudoAdminService.video(" ", Set.of(deAntes))).isNull();
	}

}
