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
 * uma denúncia, a versão dos Termos (no site e no app) e a chave do diagnóstico individual.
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

	/**
	 * O plano pago só aparece nas páginas públicas junto de Termos que falam dele (a versão muda no mesmo dia), e o app que as lojas publicam
	 * só fala dele depois disso: é o endereço dos Termos que a tela do plano mostra.
	 */
	@Test
	void oPlanoPagoVaiAoArComTermosNovos() throws IOException {
		if (ligada("PLANOS_NO_AR")) {
			assertThat(TermosDeUso.VERSAO).as("a versão dos Termos que fala do plano pago").isGreaterThan("2026-12-27");
		}
		else {
			assertThat(appDasLojas()).as("o app das lojas fala do plano, e as páginas públicas ainda não (PLANOS_NO_AR)")
				.doesNotContain("EXPO_PUBLIC_PLANOS");
		}
	}

	/**
	 * A venda começa pelo site. As páginas públicas citam a App Store e o Google Play na cobrança, no cancelamento e na devolução só quando o
	 * app das lojas também vende, e então precisam citar: quem assina no iPhone cancela em outro lugar.
	 */
	@Test
	void asPaginasFalamDasLojasQuandoOAppVende() throws IOException {
		boolean nosApps = ligada("PLANO_NOS_APPS");

		assertThat(appDasLojas().contains("\"EXPO_PUBLIC_PLANOS\": \"sim\"")).as("o app das lojas vende (PLANO_NOS_APPS)").isEqualTo(nosApps);
		if (nosApps) {
			assertThat(ligada("PLANOS_NO_AR")).as("o plano pago é público (PLANOS_NO_AR)").isTrue();
		}
	}

	/** O diagnóstico individual liga e desliga na mesma entrega: o servidor fecha o link geral, e o site deixa de falar dele. */
	@Test
	void oDiagnosticoIndividualEstaIgualNoServidorNoSiteENoApp() throws IOException {
		String configuracao = Files.readString(Path.of("src/main/resources/application.yml"));
		boolean noServidor = configuracao.contains("\n  diagnostico-individual: true");
		assertThat(noServidor || configuracao.contains("\n  diagnostico-individual: false")).isTrue();

		assertThat(ler(SITE.resolve("compartilhado/nomes.ts"))).contains("DIAGNOSTICO_INDIVIDUAL: boolean = " + noServidor + ";");
		// No app já publicado, só muda com uma versão nova: a chave dele esquece o que o servidor mandar do diagnóstico.
		assertThat(ler(APP.resolve("dominio/diagnostico.ts"))).contains("DIAGNOSTICO_NO_APP: boolean = " + noServidor + ";");
	}

	/** Uma chave do que as páginas públicas dizem do plano, em compartilhado/planos.ts. */
	private static boolean ligada(String chave) throws IOException {
		String arquivo = ler(SITE.resolve("compartilhado/planos.ts"));
		assertThat(arquivo).contains(chave + ": boolean = ");
		return arquivo.contains(chave + ": boolean = true;");
	}

	/** O perfil do eas.json que gera o app publicado nas lojas. */
	private static String appDasLojas() throws IOException {
		String arquivo = ler(Path.of("../app/eas.json"));
		return arquivo.substring(arquivo.indexOf("\"production\""));
	}

	/** Quem é a empresa: o app mostra o mesmo CNPJ da política e dos Termos. */
	@Test
	void oCnpjDoAppEODoSite() throws IOException {
		String cnpj = Pattern.compile("\\d{2}\\.\\d{3}\\.\\d{3}/\\d{4}-\\d{2}")
			.matcher(ler(SITE.resolve("privacidade/responsavel.ts")))
			.results()
			.map(r -> r.group())
			.findFirst()
			.orElseThrow();

		assertThat(ler(APP.resolve("ui/paginas-da-marca.ts"))).contains(cnpj);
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
