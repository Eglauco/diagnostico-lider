package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assumptions.assumeThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;

/** As aulas vistas seguem a mesma regra no site, no app e aqui: cada aula conta sozinha, com a mesma parte assistida. */
class AulasVistasTest {

	private static final Path SITE = Path.of("../frontend/src/app/portal/aulas-vistas.ts");

	private static final Path APP = Path.of("../app/src/dominio/aulas-vistas.ts");

	private static final Pattern PARTE = Pattern.compile("export const PARTE_VISTA = ([\\d.]+);");

	private static final List<String> AULAS = List.of("a1", "a2", "a3");

	@Test
	void oSiteEOAppTemAMesmaRegra() throws IOException {
		assertThat(regra(APP)).isEqualTo(regra(SITE));
	}

	@Test
	void aParteQueContaComoVistaEAMesma() throws IOException {
		Matcher parte = PARTE.matcher(ler(SITE));

		assertThat(parte.find()).isTrue();
		assertThat(Double.parseDouble(parte.group(1))).isEqualTo(AulasVistas.PARTE_VISTA);
	}

	@Test
	void viuQuemChegouA90PorCentoOuAoUltimoSegundo() {
		assertThat(AulasVistas.viu(89, 100)).isFalse();
		assertThat(AulasVistas.viu(90, 100)).isTrue();
		assertThat(AulasVistas.viu(3.9, 5)).isFalse();
		assertThat(AulasVistas.viu(4, 5)).isTrue();
		assertThat(AulasVistas.viu(0, 0)).isFalse();
	}

	@Test
	void valemAsDoRegistroNaOrdemESemAsQueSairam() {
		assertThat(AulasVistas.de(registro("a2", 5, null, List.of("a3", "a99", "a1")), AULAS)).containsExactly("a1", "a3");
	}

	@Test
	void nosRegistrosDeAntesValemAsAnterioresAoPonto() {
		assertThat(AulasVistas.de(registro("a3", 5, null, null), AULAS)).containsExactly("a1", "a2");
		assertThat(AulasVistas.de(registro("a3", 95, null, null), AULAS)).containsExactly("a1", "a2", "a3");
		assertThat(AulasVistas.de(registro("a1", 5, true, null), AULAS)).containsExactly("a1", "a2", "a3");
		assertThat(AulasVistas.de(registro("a99", 5, null, null), AULAS)).isEmpty();
	}

	private static Progresso registro(String aula, double segundos, Boolean concluido, List<String> vistas) {
		return new Progresso(aula, segundos, 100d, 1L, concluido, null, vistas);
	}

	/** Da regra para baixo, os dois arquivos são iguais: só as quebras de linha mudam (o app tem linhas mais compridas). */
	private static String regra(Path arquivo) throws IOException {
		String tudo = ler(arquivo);
		int comeco = tudo.indexOf("/** A aula conta como vista com esta parte dela");
		assertThat(comeco).as("o começo da regra em %s", arquivo).isPositive();
		return tudo.substring(comeco)
			.replaceAll("(?s)/\\*.*?\\*/", "")
			.replaceAll("(?m)^\\s*//.*$", "")
			.replaceAll("\\s+", "")
			.replaceAll(",(?=[)\\]}])", "");
	}

	private static String ler(Path arquivo) throws IOException {
		assumeThat(arquivo).exists();
		return Files.readString(arquivo).replace("\r\n", "\n");
	}

}
