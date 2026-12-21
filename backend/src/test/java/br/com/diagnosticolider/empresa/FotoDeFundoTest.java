package br.com.diagnosticolider.empresa;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** A foto da apresentação: versões (o endereço muda a cada troca) e o ponto de foco. */
class FotoDeFundoTest {

	@Test
	void cadaFotoNovaGanhaUmaVersaoEDevolveAAnterior() {
		FotoDaEmpresa foto = new FotoDaEmpresa();

		assertThat(foto.trocar(2000, 1250, 38, 47)).isNull();
		assertThat(foto.getVersao()).isEqualTo(1);
		assertThat(foto.trocar(1600, 900, 50, 50)).isEqualTo(1);
		assertThat(foto.getVersao()).isEqualTo(2);
		assertThat(foto.getLargura()).isEqualTo(1600);
	}

	@Test
	void oFocoFicaEntreZeroECem() {
		FotoDaEmpresa foto = new FotoDaEmpresa();
		foto.trocar(2000, 1250, -10, 140);

		assertThat(foto.getFocoX()).isZero();
		assertThat(foto.getFocoY()).isEqualTo(100);
	}

	@Test
	void removerApagaAFotoEVoltaOFocoAoCentro() {
		FotoDaEmpresa foto = new FotoDaEmpresa();
		foto.trocar(2000, 1250, 20, 80);

		assertThat(foto.remover()).isEqualTo(1);
		assertThat(foto.existe()).isFalse();
		assertThat(foto.getFocoX()).isEqualTo(50);
		assertThat(foto.getFocoY()).isEqualTo(50);
	}

	@Test
	void oCaminhoNoBucketTemAVersao() {
		assertThat(FotoDeFundoService.caminho(5L, 3)).isEqualTo("empresas/5/fundo-v3.jpg");
	}

}
