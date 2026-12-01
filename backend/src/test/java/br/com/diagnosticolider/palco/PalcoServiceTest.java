package br.com.diagnosticolider.palco;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PalcoServiceTest {

	@Test
	void enderecoVisivelSemProtocoloNemWww() {
		assertThat(PalcoService.visivel("https://www.aleprates.com.br/p/k7m2q")).isEqualTo("aleprates.com.br/p/k7m2q");
		assertThat(PalcoService.visivel("http://localhost:4200/p/k7m2q")).isEqualTo("localhost:4200/p/k7m2q");
	}

}
