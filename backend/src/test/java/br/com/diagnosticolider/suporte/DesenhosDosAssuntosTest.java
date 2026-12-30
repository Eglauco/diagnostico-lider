package br.com.diagnosticolider.suporte;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assumptions.assumeThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;

/** Os desenhos dos assuntos existem em três lugares: a lista que o servidor aceita, o site (com o painel) e o app. */
class DesenhosDosAssuntosTest {

	private static final Path SITE = Path.of("../frontend/src/app/compartilhado/assuntos-do-suporte.ts");

	private static final Path APP = Path.of("../app/src/ui/suporte/icones-dos-assuntos.tsx");

	/** "conta: ['M12…', 'M4…']", numa linha só ou em várias. */
	private static final Pattern DESENHO = Pattern.compile("(\\w+): \\[([^\\]]*)\\]");

	@Test
	void oSiteEOAppDesenhamOsMesmosAssuntosQueOServidorAceita() throws IOException {
		Map<String, List<String>> site = desenhos(SITE, "TRACOS_DO_ASSUNTO");
		Map<String, List<String>> app = desenhos(APP, "const TRACOS");

		assertThat(site).containsOnlyKeys(PainelDosAjustes.ICONES);
		assertThat(app).isEqualTo(site);
	}

	private static Map<String, List<String>> desenhos(Path arquivo, String lista) throws IOException {
		assumeThat(arquivo).exists();
		String codigo = Files.readString(arquivo).replace("\r\n", "\n");
		codigo = codigo.substring(codigo.indexOf(lista));
		return DESENHO.matcher(codigo.substring(0, codigo.indexOf("\n};")))
			.results()
			.collect(Collectors.toMap(r -> r.group(1), r -> Pattern.compile("'([^']+)'").matcher(r.group(2)).results().map(d -> d.group(1)).toList()));
	}

}
