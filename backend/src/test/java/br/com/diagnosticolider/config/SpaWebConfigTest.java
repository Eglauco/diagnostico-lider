package br.com.diagnosticolider.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assumptions.assumeThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;

class SpaWebConfigTest {

	/** Depois de um deploy o navegador precisa notar que o HTML mudou, mesmo com a data igual. */
	@Test
	void etagSegueOConteudoENaoAData() {
		String antes = SpaWebConfig.etag(new ByteArrayResource("<script src=\"main-L7N5OXGZ.js\">".getBytes(StandardCharsets.UTF_8)));
		String depois = SpaWebConfig.etag(new ByteArrayResource("<script src=\"main-DGYOKN7H.js\">".getBytes(StandardCharsets.UTF_8)));
		String deNovo = SpaWebConfig.etag(new ByteArrayResource("<script src=\"main-DGYOKN7H.js\">".getBytes(StandardCharsets.UTF_8)));
		assertThat(antes).isNotEqualTo(depois);
		assertThat(depois).isEqualTo(deNovo);
	}

	/** Com o ETag forte, o Tomcat manda o script de 390 KB sem comprimir. */
	@Test
	void etagEFraco() {
		assertThat(SpaWebConfig.etag(new ByteArrayResource(new byte[] { 1 }))).startsWith("W/\"").endsWith("\"");
	}

	@Test
	void soOsEnderecosDoSiteRecebemAPagina() {
		assertThat(Set.of("diagnostico", "resultado/8d1f", "portal-lider/conteudo/x", "administrador", "privacidade/"))
			.allMatch(SpaWebConfig::ehDoSite);
		assertThat(Set.of("", "portal-gestor", "wp-login.php", "api/portal/estado", "main-L7N5OXGZ.js", "portal-lider/x.js", "resultados"))
			.noneMatch(SpaWebConfig::ehDoSite);
	}

	/** Uma rota nova no front precisa entrar aqui: sem isso, ela abre, mas responde 404. */
	@Test
	void asRotasSaoAsMesmasDoFront() throws IOException {
		Path rotas = Path.of("../frontend/src/app/app.routes.ts");
		assumeThat(rotas).exists();

		Set<String> doFront = Pattern.compile("^ {4}path: '([^'/]*)", Pattern.MULTILINE)
			.matcher(Files.readString(rotas))
			.results()
			.map(r -> r.group(1))
			.filter(r -> !r.isEmpty() && !r.equals("**"))
			.collect(Collectors.toSet());
		assertThat(SpaWebConfig.ROTAS_DO_SITE).isEqualTo(doFront);
	}

}
