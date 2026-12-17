package br.com.diagnosticolider.loja;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;

class FotosIniciaisDaLojaTest {

	/** O item e a última coluna das linhas de fotos das migrações: ('slug', ordem, 'legenda', 'vista'). */
	private static final Pattern VISTA = Pattern.compile("^\\s*\\('([a-z-]+)', \\d, '.*', '([a-z0-9-]+)'\\),?$", Pattern.MULTILINE);

	/**
	 * Os itens que a V43 apaga antes de as fotos subirem (a doação saiu da Store em 16/12/2026): as vistas deles
	 * nunca vão para a S3 e os JPEG saíram de resources/loja/fotos-iniciais.
	 */
	private static final Set<String> ITENS_APAGADOS = Set.of("doacao");

	@Test
	void todaFotoInicialDasMigracoesTemOsDoisJpegNoTamanhoDaLoja() throws IOException {
		Set<String> vistas = new LinkedHashSet<>();
		for (String migracao : new String[] { "V35__store.sql", "V42__fotos_iniciais_da_loja.sql" }) {
			Path arquivo = Files.list(Path.of("src/main/resources/db/migration"))
				.filter(p -> p.getFileName().toString().startsWith(migracao.substring(0, migracao.indexOf("__") + 2)))
				.findFirst()
				.orElseThrow();
			Matcher m = VISTA.matcher(Files.readString(arquivo));
			while (m.find()) {
				if (!ITENS_APAGADOS.contains(m.group(1))) {
					vistas.add(m.group(2));
				}
			}
		}
		// As 12 vistas dos itens físicos (uma repete) e as 24 dos itens que só tinham o ícone (sem as 3 da doação).
		assertThat(vistas).hasSize(35);
		for (String vista : vistas) {
			Map<Integer, byte[]> tamanhos = FotosIniciaisDaLoja.tamanhos(vista);
			for (int largura : ArquivosDaLoja.LARGURAS) {
				var imagem = ImageIO.read(new ByteArrayInputStream(tamanhos.get(largura)));
				assertThat(imagem.getWidth()).as(vista + " em " + largura).isEqualTo(largura);
				assertThat(imagem.getHeight()).as(vista + " em " + largura).isEqualTo(largura * 3 / 4);
				assertThat(tamanhos.get(largura)[0] & 0xFF).isEqualTo(0xFF);
				assertThat(tamanhos.get(largura)[1] & 0xFF).isEqualTo(0xD8);
			}
		}
	}

	@Test
	void soLeFotoInicialPeloNome() {
		assertThatThrownBy(() -> FotosIniciaisDaLoja.tamanhos("../relatorio/fontes")).isInstanceOf(IOException.class);
		assertThatThrownBy(() -> FotosIniciaisDaLoja.tamanhos("nao-existe")).isInstanceOf(IOException.class);
	}

}
