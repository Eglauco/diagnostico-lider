package br.com.diagnosticolider.suporte;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ContaDaEsperaTest {

	private static String frase(int posicao, int vagas, int ocupadas, double duracaoEmMinutos) {
		return ContaDaEspera.faixa(posicao, vagas, ocupadas, duracaoEmMinutos * 60).map(ContaDaEspera.Faixa::frase).orElse(null);
	}

	@Test
	void comVagaLivreEQuaseNaHora() {
		assertThat(frase(1, 3, 0, 10)).isEqualTo("menos de 5 minutos");
		assertThat(frase(3, 3, 0, 10)).isEqualTo("menos de 5 minutos");
	}

	@Test
	void comTodosOcupadosCresceComAPosicao() {
		// 2 pessoas, 6 conversas acontecendo, terceiro da fila, 10 minutos cada: 1,5 + 3 x 10 / 6 = 6,5 minutos.
		assertThat(frase(3, 6, 6, 10)).isEqualTo("de 5 a 10 minutos");
		assertThat(frase(1, 3, 3, 10)).isEqualTo("de 2 a 10 minutos");
		assertThat(frase(8, 6, 6, 10)).isEqualTo("de 10 a 30 minutos");
		assertThat(frase(10, 3, 3, 10)).isEqualTo("de 30 minutos a 1 hora");
	}

	@Test
	void semNinguemOuPassandoDeUmaHoraNaoMostraNumero() {
		assertThat(frase(1, 0, 0, 10)).isNull();
		assertThat(frase(20, 3, 3, 10)).isNull();
	}

	@Test
	void aDuracaoComecaNoPalpiteEVaiParaAVerdade() {
		assertThat(ContaDaEspera.duracao(0, 0)).isEqualTo(600);
		assertThat(ContaDaEspera.duracao(300, 1)).isBetween(560.0, 570.0);
		assertThat(ContaDaEspera.duracao(100 * 240, 100)).isBetween(240.0, 270.0);
	}

	@Test
	void dizOTempoComoGente() {
		assertThat(ContaDaEspera.tempo(12)).isEqualTo("menos de 1 minuto");
		assertThat(ContaDaEspera.tempo(70)).isEqualTo("1 minuto");
		assertThat(ContaDaEspera.tempo(240)).isEqualTo("4 minutos");
		assertThat(ContaDaEspera.tempo(3600)).isEqualTo("1 hora");
		assertThat(ContaDaEspera.tempo(7860)).isEqualTo("2 horas e 11 minutos");
	}

}
