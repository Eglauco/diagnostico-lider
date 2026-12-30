package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assumptions.assumeThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/** As fileiras de aulas da home seguem as mesmas regras no site e no app, e o painel aceita o código delas. */
class AulasNaOrdemTest {

	private static final Path SITE = Path.of("../frontend/src/app/portal/aulas-na-ordem.ts");

	private static final Path APP = Path.of("../app/src/dominio/aulas-na-ordem.ts");

	private static final Path PAINEL = Path.of("../frontend/src/app/admin/conteudos/vitrine-pagina.ts");

	private static final Pattern CODIGO = Pattern.compile("export const AULAS = '(\\w+)';");

	@Test
	void oSiteEOAppTemAsMesmasRegras() throws IOException {
		assertThat(regras(APP)).isEqualTo(regras(SITE));
	}

	@Test
	void oPainelMostraEOServidorAceitaOCodigoDelas() throws IOException {
		Matcher codigo = CODIGO.matcher(ler(SITE));

		assertThat(codigo.find()).isTrue();
		assertThat(VitrineAdminService.FILEIRAS).contains(codigo.group(1));
		assertThat(ler(PAINEL)).contains("\n  " + codigo.group(1) + ": {");
	}

	/** Do código delas para baixo, os dois arquivos são iguais: só as quebras de linha mudam (o app tem linhas mais compridas). */
	private static String regras(Path arquivo) throws IOException {
		String tudo = ler(arquivo);
		int comeco = tudo.indexOf("/** O código delas no painel");
		assertThat(comeco).as("o começo das regras em %s", arquivo).isPositive();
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
