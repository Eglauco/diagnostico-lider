package br.com.diagnosticolider.comunidade;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assumptions.assumeThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import br.com.diagnosticolider.portal.TermosDeUso;

/**
 * O que está escrito em mais de um lugar e precisa dizer o mesmo: as regras da comunidade (nos Termos de uso e no portal), os motivos de
 * uma denúncia e a versão dos Termos (no site e no app).
 */
class TextosIguaisTest {

	private static final Path SITE = Path.of("../frontend/src/app");

	private static final Path APP = Path.of("../app/src");

	/** Um texto entre aspas simples (ou duplas, quando ele tem uma simples dentro). */
	private static final Pattern TEXTO = Pattern.compile("'([^'\\n]*)'|\"([^\"\\n]*)\"");

	@Test
	void asRegrasDaComunidadeSaoAsDosTermos() throws IOException {
		String arquivo = ler(SITE.resolve("compartilhado/regras-da-comunidade.ts"));
		String regras = arquivo.substring(arquivo.indexOf("REGRAS_DA_COMUNIDADE ="), arquivo.indexOf("} as const"));

		assertThat(textos(regras)).containsExactlyElementsOf(Stream
			.of(RegrasDaComunidade.REGRAS, RegrasDaComunidade.PROIBIDO, List.of(RegrasDaComunidade.CONSEQUENCIAS))
			.flatMap(List::stream)
			.toList());
	}

	@ParameterizedTest
	@ValueSource(strings = { "../frontend/src/app/portal/comunidade/motivos-da-denuncia.ts", "../app/src/dominio/comunidade.ts" })
	void osMotivosDaDenunciaSaoOsMesmosNaMesmaOrdem(String caminho) throws IOException {
		String arquivo = ler(Path.of(caminho));
		String lista = arquivo.substring(arquivo.indexOf("const MOTIVOS"));
		lista = lista.substring(0, lista.indexOf("\n];"));

		List<String> achados = Pattern.compile("id: '(\\w+)',\\s+rotulo: '([^']+)',\\s+horas: (\\d+)((?:,\\s+(?:grave|soPerfil): true|,\\s+ajuda:\\s+'[^']+')*)")
			.matcher(lista)
			.results()
			.map(r -> String.join("|", r.group(1), r.group(2), r.group(3), String.valueOf(r.group(4).contains("grave: true")),
					String.valueOf(r.group(4).contains("soPerfil: true"))))
			.toList();

		assertThat(achados).containsExactlyElementsOf(Arrays.stream(MotivoDaDenuncia.values())
			.map(m -> String.join("|", m.id(), m.nome(), String.valueOf(m.prazo().toHours()), String.valueOf(m.ocultaNaHora()),
					String.valueOf(m.soPerfil())))
			.toList());
	}

	@Test
	void aVersaoDosTermosEAMesmaNosTres() throws IOException {
		String versao = "VERSAO_DOS_TERMOS = '" + TermosDeUso.VERSAO + "'";

		assertThat(ler(SITE.resolve("compartilhado/termos.ts"))).contains(versao);
		assertThat(ler(APP.resolve("dominio/termos.ts"))).contains(versao);
	}

	/** O arquivo do outro projeto, sem os comentários. Fora do repositório inteiro (na imagem do servidor), o teste não se aplica. */
	private static String ler(Path arquivo) throws IOException {
		assumeThat(arquivo).exists();
		return Files.readString(arquivo).replace("\r\n", "\n").replaceAll("(?s)/\\*.*?\\*/", "");
	}

	private static List<String> textos(String codigo) {
		return TEXTO.matcher(codigo).results().map(r -> r.group(1) != null ? r.group(1) : r.group(2)).toList();
	}

}
