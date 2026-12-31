package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assumptions.assumeThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.lang.reflect.Field;
import java.math.BigInteger;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/** Uma imagem para cada lugar em que o conteúdo aparece: as medidas, que o painel repete, e o caminho de cada uma até a S3. */
class ImagensDoConteudoTest {

	private static final Path PAINEL = Path.of("../frontend/src/app/admin/conteudos/imagens-do-conteudo.ts");

	private static final Path SITE = Path.of("../frontend/src/app/portal");

	private static final Path APP = Path.of("../app/src/ui");

	private static final Pattern MEDIDA = Pattern
		.compile("lugar: '([a-z-]+)',\\s+nome: '[^']+',\\s+largura: (\\d+),\\s+altura: (\\d+),\\s+larguras: \\[([\\d, ]+)\\]");

	private final Memoria guardados = new Memoria();

	private final ArquivosDoCatalogo arquivos = new ArquivosDoCatalogo(guardados);

	@Test
	void oPainelPedeAsMesmasMedidasQueOServidorAceita() throws IOException {
		assumeThat(PAINEL).exists();
		Matcher painel = MEDIDA.matcher(Files.readString(PAINEL));

		List<String> doPainel = painel.results().map(m -> m.group(1) + " " + m.group(2) + "x" + m.group(3) + " " + m.group(4).replace(" ", "")).toList();

		assertThat(doPainel).containsExactlyElementsOf(Arrays.stream(LugarDaImagem.values())
			.map(l -> l.codigo() + " " + l.largura() + "x" + l.altura() + " "
					+ l.larguras().stream().map(String::valueOf).collect(Collectors.joining(",")))
			.toList());
	}

	/** O pôster e o destaque do celular aparecem inteiros porque a caixa de cada tela tem a proporção da imagem que o painel pede ao designer. */
	@Test
	void asTelasTemAProporcaoDaImagemPedida() throws IOException {
		assumeThat(SITE).exists();
		assumeThat(APP).exists();
		String cartao = proporcao(LugarDaImagem.CARTAO);
		String poster = proporcao(LugarDaImagem.POSTER);
		String emPe = proporcao(LugarDaImagem.DESTAQUE_EM_PE);

		assertThat(achados(SITE.resolve("capa/portal-capa.css"), "aspect-ratio: (\\d+ / \\d+);")).containsExactly(cartao, poster);
		assertThat(achados(APP.resolve("medidas.ts"), "PROPORCAO_DO_CARTAZ = (\\d+ / \\d+);")).containsExactly(poster);
		assertThat(achados(APP.resolve("destaque.tsx"), "altura: l / \\((\\d+ / \\d+)\\)")).containsExactly(emPe);
		// A fileira numerada tem o número na metade esquerda e o pôster na direita: o dobro da largura dele.
		LugarDaImagem p = LugarDaImagem.POSTER;
		assertThat(achados(SITE.resolve("fileira/portal-fileira.css"), "aspect-ratio: (\\d+ / \\d+);")).containsExactly(proporcao(2 * p.largura(), p.altura()));
		// No portal pelo celular, a altura da foto é a largura dela vezes 1,25.
		LugarDaImagem d = LugarDaImagem.DESTAQUE_EM_PE;
		assertThat(achados(SITE.resolve("destaque/portal-destaque.css"), "--da-foto: calc\\(.*\\* ([\\d.]+)\\);"))
			.containsExactly(String.valueOf((double) d.altura() / d.largura()));
	}

	/** No aplicativo, o texto do destaque começa onde o guia do designer diz que ele começa: acima disso, é o rosto. */
	@Test
	void oTextoDoDestaqueNoCelularComecaOndeOGuiaDiz() throws IOException {
		assumeThat(PAINEL).exists();
		assumeThat(APP).exists();
		String emPe = Files.readString(PAINEL).split("lugar: 'destaque-em-pe'")[1];
		Matcher texto = Pattern.compile("texto: \\{ x: 0, y: (\\d+), largura: 100, altura: (\\d+) \\}").matcher(emPe);

		assertThat(texto.find()).isTrue();
		assertThat(achados(APP.resolve("destaque.tsx"), "LIVRE_NO_ALTO = ([\\d.]+);")).containsExactly("0." + texto.group(1));
		assertThat(Integer.parseInt(texto.group(1)) + Integer.parseInt(texto.group(2))).isEqualTo(100);
	}

	@Test
	void aMaiorLarguraGuardadaEADoTamanhoExato() {
		assertThat(LugarDaImagem.values()).allSatisfy(l -> {
			assertThat(l.larguras()).isSorted().last().isEqualTo(l.largura());
			assertThat(l.aceita(l.largura(), l.altura())).isTrue();
			// As menores são a mesma imagem, com a altura arredondada.
			l.larguras().forEach(largura -> assertThat(l.aceita(largura, Math.round((float) largura * l.altura() / l.largura()))).isTrue());
		});
	}

	@Test
	void cadaLugarSoAceitaASuaProporcao() {
		assertThat(LugarDaImagem.values()).allSatisfy(l -> assertThat(LugarDaImagem.values()).filteredOn(outro -> outro.aceita(l.largura(), l.altura()))
			.containsExactly(l));
		assertThat(LugarDaImagem.CARTAO.aceita(1920, 0)).isFalse();
		assertThat(LugarDaImagem.POSTER.aceita(1000, 1500)).isFalse();
	}

	@Test
	void oEnderecoDeCadaLugar() {
		assertThat(LugarDaImagem.de("destaque-em-pe")).isEqualTo(LugarDaImagem.DESTAQUE_EM_PE);
		assertThatThrownBy(() -> LugarDaImagem.de("capa")).isInstanceOf(RegraNegocioException.class);

		// O cartão continua no endereço da capa de antes: o que já estava na S3 vale sem copiar nada.
		assertThat(ArquivosDoCatalogo.caminhosDaImagem(7, LugarDaImagem.CARTAO, 3)).containsExactly("conteudos/7/capa-v3-640.jpg",
				"conteudos/7/capa-v3-1280.jpg", "conteudos/7/capa-v3-1920.jpg");
		assertThat(ArquivosDoCatalogo.caminhosDaImagem(7, LugarDaImagem.DESTAQUE_EM_PE, 1)).containsExactly("conteudos/7/destaque-em-pe-v1-750.jpg",
				"conteudos/7/destaque-em-pe-v1-1080.jpg");
		assertThat(ArquivosDoCatalogo.caminhosDaImagem(7, LugarDaImagem.POSTER, null)).isEmpty();
	}

	@Test
	void trocarSobeAVersaoETirarNaoDeixaElaVoltar() {
		Conteudo c = conteudo();
		assertThat(c.trocarImagem(LugarDaImagem.POSTER, 1000, 1400)).isNull();
		assertThat(c.trocarImagem(LugarDaImagem.POSTER, 771, 1080)).isEqualTo(1);
		assertThat(c.imagem(LugarDaImagem.POSTER).getVersao()).isEqualTo(2);
		assertThat(c.imagem(LugarDaImagem.POSTER).getLargura()).isEqualTo(771);
		// Um lugar não mexe no outro.
		assertThat(c.tem(LugarDaImagem.CARTAO)).isFalse();

		assertThat(c.imagem(LugarDaImagem.POSTER).tirar()).isEqualTo(2);
		assertThat(c.tem(LugarDaImagem.POSTER)).isFalse();
		assertThat(c.imagem(LugarDaImagem.POSTER).tirar()).isNull();
		assertThat(c.trocarImagem(LugarDaImagem.POSTER, 1000, 1400)).isNull();
		assertThat(c.imagem(LugarDaImagem.POSTER).getVersao()).isEqualTo(3);
	}

	@Test
	void aImagemSaiComOsEnderecosEOFocoDoLugar() {
		Conteudo c = conteudo();
		assertThat(arquivos.imagem(c, LugarDaImagem.DESTAQUE_LARGO)).isNull();
		c.trocarImagem(LugarDaImagem.DESTAQUE_LARGO, 2560, 1080);

		ConteudoDtos.Imagem imagem = arquivos.imagem(c, LugarDaImagem.DESTAQUE_LARGO);

		assertThat(imagem.urls()).containsOnlyKeys(1280, 1920, 2560);
		assertThat(imagem.urls().get(1920)).isEqualTo("https://bucket.exemplo/conteudos/7/destaque-largo-v1-1920.jpg");
		assertThat(List.of(imagem.largura(), imagem.altura(), imagem.focoX(), imagem.focoY())).containsExactly(2560, 1080, 50, 20);
	}

	@Test
	void apagarOConteudoLevaTodasAsImagensQueEleTem() {
		Conteudo c = conteudo();
		assertThat(ArquivosDoCatalogo.caminhosDasImagens(c)).isEmpty();
		c.trocarImagem(LugarDaImagem.CARTAO, 1920, 1080);
		c.trocarImagem(LugarDaImagem.POSTER, 1000, 1400);
		c.trocarImagem(LugarDaImagem.POSTER, 1000, 1400);
		c.trocarImagem(LugarDaImagem.DESTAQUE_EM_PE, 1080, 1350);
		c.imagem(LugarDaImagem.DESTAQUE_EM_PE).tirar();

		assertThat(ArquivosDoCatalogo.caminhosDasImagens(c)).containsExactly("conteudos/7/capa-v1-640.jpg", "conteudos/7/capa-v1-1280.jpg",
				"conteudos/7/capa-v1-1920.jpg", "conteudos/7/poster-v2-480.jpg", "conteudos/7/poster-v2-1000.jpg");
	}

	@Test
	void gravaUmArquivoPorLarguraNoBucket() {
		int[] medida = arquivos.gravarImagem(7, LugarDaImagem.POSTER, 4, Map.of(480, jpeg(480, 672), 1000, jpeg(1000, 1400)));

		assertThat(medida).containsExactly(1000, 1400);
		assertThat(guardados.arquivos).containsOnlyKeys("conteudos/7/poster-v4-480.jpg", "conteudos/7/poster-v4-1000.jpg");
	}

	@Test
	void umaImagemMenorQueAIdealEntraSemSerAmpliada() {
		// O corte de uma capa antiga: o pôster tem 771 pixels de largura, e o arquivo da maior largura também.
		assertThat(arquivos.gravarImagem(7, LugarDaImagem.POSTER, 1, Map.of(480, jpeg(480, 672), 1000, jpeg(771, 1080)))).containsExactly(771, 1080);
	}

	@Test
	void aProporcaoErradaEOQueFaltaSaoRecusadosSemGravarNada() {
		assertThatThrownBy(() -> arquivos.gravarImagem(7, LugarDaImagem.POSTER, 1, Map.of(480, jpeg(480, 672), 1000, jpeg(1080, 1350))))
			.hasMessageContaining("A imagem do pôster precisa ter 1000 × 1400 pixels.");
		assertThatThrownBy(() -> arquivos.gravarImagem(7, LugarDaImagem.POSTER, 1, Map.of(480, jpeg(1000, 1400), 1000, jpeg(1000, 1400))))
			.hasMessageContaining("A imagem do pôster precisa ter 1000 × 1400 pixels.");
		assertThatThrownBy(() -> arquivos.gravarImagem(7, LugarDaImagem.POSTER, 1, Map.of(1000, jpeg(1000, 1400))))
			.isInstanceOf(RegraNegocioException.class);
		assertThatThrownBy(() -> arquivos.gravarImagem(7, LugarDaImagem.POSTER, 1, Map.of(480, new byte[] { 1, 2, 3, 4 }, 1000, jpeg(1000, 1400))))
			.isInstanceOf(RegraNegocioException.class);
		assertThat(guardados.arquivos).isEmpty();
	}

	private static List<String> achados(Path arquivo, String trecho) throws IOException {
		return Pattern.compile(trecho).matcher(Files.readString(arquivo)).results().map(m -> m.group(1)).toList();
	}

	private static String proporcao(LugarDaImagem lugar) {
		return proporcao(lugar.largura(), lugar.altura());
	}

	private static String proporcao(int largura, int altura) {
		int divisor = BigInteger.valueOf(largura).gcd(BigInteger.valueOf(altura)).intValue();
		return largura / divisor + " / " + altura / divisor;
	}

	private static Conteudo conteudo() {
		Conteudo c = new Conteudo(new Categoria("trilhas", 1, Instant.EPOCH), "Feedback que funciona", "feedback-que-funciona", 2026, Instant.EPOCH, "Teste");
		try {
			Field id = Conteudo.class.getDeclaredField("id");
			id.setAccessible(true);
			id.set(c, 7L);
		}
		catch (ReflectiveOperationException e) {
			throw new IllegalStateException(e);
		}
		return c;
	}

	private static byte[] jpeg(int largura, int altura) {
		ByteArrayOutputStream saida = new ByteArrayOutputStream();
		try {
			ImageIO.write(new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB), "jpg", saida);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return saida.toByteArray();
	}

	/** Um bucket de mentira, que guarda o que recebe. */
	private static final class Memoria implements Armazenamento {

		private final Map<String, byte[]> arquivos = new LinkedHashMap<>();

		@Override
		public void gravar(String caminho, byte[] conteudo, String tipo) {
			arquivos.put(caminho, conteudo);
		}

		@Override
		public Optional<byte[]> ler(String caminho) {
			return Optional.ofNullable(arquivos.get(caminho));
		}

		@Override
		public String urlDireta(String caminho) {
			return "https://bucket.exemplo/" + caminho;
		}

		@Override
		public void apagar(String caminho) {
			arquivos.remove(caminho);
		}

		@Override
		public void preparar() {
		}

		@Override
		public String descricao() {
			return "memória do teste";
		}

	}

}
