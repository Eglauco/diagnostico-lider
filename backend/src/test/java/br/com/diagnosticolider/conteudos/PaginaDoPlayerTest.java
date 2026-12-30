package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assumptions.assumeThat;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/** A página do player do app é gerada com as peças do player do site: quem muda uma delas gera a página de novo. */
class PaginaDoPlayerTest {

	private static final Path SITE = Path.of("../frontend");

	@Test
	void aPaginaPublicadaSaiuDasFontesDeAgora() throws Exception {
		assumeThat(SITE.resolve("public")).exists();
		Matcher gerada = Pattern.compile("Fontes: (.+)\\s+Marca: ([0-9a-f]{64})").matcher(ler("public/player-do-app.html"));
		assertThat(gerada.find()).as("a página diz de onde saiu").isTrue();

		MessageDigest marca = MessageDigest.getInstance("SHA-256");
		for (String fonte : gerada.group(1).strip().split(" ")) {
			marca.update(ler(fonte).getBytes(StandardCharsets.UTF_8));
		}

		assertThat(gerada.group(2)).as("rode node scripts/player/gerar.mjs").isEqualTo(HexFormat.of().formatHex(marca.digest()));
	}

	/** Com as linhas terminadas como no gerador: o Git desta máquina as troca. */
	private static String ler(String arquivo) throws Exception {
		return Files.readString(SITE.resolve(arquivo)).replace("\r\n", "\n");
	}

}
