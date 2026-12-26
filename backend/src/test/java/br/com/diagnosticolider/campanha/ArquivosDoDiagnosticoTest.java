package br.com.diagnosticolider.campanha;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.FileSystemResource;

/** O HTML do diagnóstico avisa os arquivos da tela dele, e só os dela. */
class ArquivosDoDiagnosticoTest {

	@TempDir
	private Path build;

	@BeforeEach
	void umBuildPequeno() throws IOException {
		arquivo("index.csr.html", "<body><app-root></app-root><script src=\"main-AAAAAAAA.js\" type=\"module\"></script></body>");
		arquivo("main-AAAAAAAA.js", """
				[{path:`privacidade`,title:`Política`,loadComponent:()=>import(`./chunk-privacid.js`).then(e=>e.P)},\
				{path:`diagnostico`,title:`Diagnóstico de carreira do líder`,loadComponent:()=>import(`./chunk-tela0001.js`).then(e=>e.D)},\
				{path:`c/:codigo`,title:`Diagnóstico`,loadComponent:()=>import(`./chunk-tela0001.js`).then(e=>e.D)}]""");
		arquivo("chunk-tela0001.js", "import{a as b}from\"./chunk-curva_-1.js\";import\"./chunk-telefone.js\";const r=()=>import(\"./chunk-resultad.js\");");
		arquivo("chunk-curva_-1.js", "import{n}from\"./chunk-telefone.js\";import{c}from\"./chunk-cores001.js\";export{n as a};");
		arquivo("chunk-telefone.js", "import{a}from\"./chunk-curva_-1.js\";export const t=1;");
		arquivo("chunk-cores001.js", "export const c=1;");
	}

	@Test
	void avisaOPrincipalODaTelaEOsQueElaUsaUmaVezCada() {
		assertThat(avisos()).isEqualTo("""
				  <link rel="modulepreload" href="/main-AAAAAAAA.js">
				  <link rel="modulepreload" href="/chunk-tela0001.js">
				  <link rel="modulepreload" href="/chunk-curva_-1.js">
				  <link rel="modulepreload" href="/chunk-telefone.js">
				  <link rel="modulepreload" href="/chunk-cores001.js">
				""");
	}

	@Test
	void umBuildDeOutroJeitoNaoDerrubaAPagina() throws IOException {
		Files.delete(build.resolve("chunk-cores001.js"));
		assertThat(avisos()).isEmpty();
		arquivo("main-AAAAAAAA.js", "const rotas=carrega(`diagnostico`);");
		assertThat(avisos()).isEmpty();
		arquivo("index.csr.html", "<body>sem o arquivo principal</body>");
		assertThat(avisos()).isEmpty();
	}

	@Test
	void emDesenvolvimentoNaoHaBuild() {
		assertThat(ArquivosDoDiagnostico.avisos(new FileSystemResource(build.resolve("outro.html")))).isEmpty();
	}

	private String avisos() {
		return ArquivosDoDiagnostico.avisos(new FileSystemResource(build.resolve("index.csr.html")));
	}

	private void arquivo(String nome, String texto) throws IOException {
		Files.writeString(build.resolve(nome), texto);
	}

}
