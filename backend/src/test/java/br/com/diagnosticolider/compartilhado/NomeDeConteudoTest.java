package br.com.diagnosticolider.compartilhado;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class NomeDeConteudoTest {

	@ParameterizedTest
	@CsvSource(delimiter = '|', value = {
			"Liderança de Alto Desempenho: Impactando a sua Cultura de Resultados | Liderança de Alto Desempenho",
			// Curto, ele cabe inteiro.
			"Feedback: por onde começar | Feedback: por onde começar",
			"Gestão Além dos Números | Gestão Além dos Números",
			// Antes dos dois-pontos não há nome que se entenda sozinho.
			"Líder: o que muda no primeiro dia de quem vira chefe | Líder: o que muda no primeiro dia de quem vira chefe" })
	void soOCompridoPerdeOComplemento(String nome, String curto) {
		assertThat(NomeDeConteudo.curto(nome)).isEqualTo(curto);
	}

	@ParameterizedTest
	@ValueSource(strings = { "../frontend/src/app/portal/catalogo.ts", "../app/src/dominio/catalogo.ts" })
	void aRegraEAMesmaDoSiteEDoApp(String arquivo) throws IOException {
		assertThat(Files.readString(Path.of(arquivo))).contains("nome.length > 40 && corte >= 10");
	}
}
