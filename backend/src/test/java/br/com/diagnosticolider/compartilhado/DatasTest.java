package br.com.diagnosticolider.compartilhado;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.Test;

class DatasTest {

	private static final Instant AGORA = Instant.parse("2026-12-23T12:00:00Z");

	@Test
	void aHoraVemPorExtenso() {
		assertThat(Datas.porExtenso(Instant.parse("2026-12-30T17:00:00Z"), AGORA)).isEqualTo("30 de dezembro, às 14h");
		assertThat(Datas.porExtenso(Instant.parse("2026-12-30T03:06:00Z"), AGORA)).isEqualTo("30 de dezembro, às 0h06");
	}

	@Test
	void soAUmaDaManhaENoSingular() {
		assertThat(Datas.porExtenso(Instant.parse("2026-12-30T04:10:00Z"), AGORA)).isEqualTo("30 de dezembro, à 1h10");
		assertThat(Datas.porExtenso(Instant.parse("2026-12-30T16:00:00Z"), AGORA)).isEqualTo("30 de dezembro, às 13h");
	}

	@Test
	void oAnoSoApareceQuandoNaoEOCorrente() {
		assertThat(Datas.porExtenso(Instant.parse("2027-01-06T17:00:00Z"), AGORA)).isEqualTo("6 de janeiro de 2027, às 14h");
	}

}
