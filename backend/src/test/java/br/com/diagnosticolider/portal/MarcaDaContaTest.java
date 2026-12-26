package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/** A aba que ainda mostra a conta de antes não faz nada em nome da que entrou depois no mesmo navegador. */
class MarcaDaContaTest {

	@Test
	void aMarcaESempreAMesmaParaAContaENaoMostraONumeroDela() {
		assertThat(MarcaDaConta.de(700)).isEqualTo(MarcaDaConta.de(700)).hasSize(16).isNotEqualTo(MarcaDaConta.de(701));
		assertThat(MarcaDaConta.de(700)).doesNotContain("700");
	}

	@Test
	void aTelaDaPropriaContaEQuemNaoDizDeQuemEPassam() {
		assertThatCode(() -> MarcaDaConta.conferir(MarcaDaConta.de(700), 700)).doesNotThrowAnyException();
		assertThatCode(() -> MarcaDaConta.conferir(null, 700)).doesNotThrowAnyException();
		assertThatCode(() -> MarcaDaConta.conferir(" ", 700)).doesNotThrowAnyException();
	}

	@Test
	void aTelaDeOutraContaERecusada() {
		assertThatThrownBy(() -> MarcaDaConta.conferir(MarcaDaConta.de(700), 701)).isInstanceOfSatisfying(RegraNegocioException.class, e -> {
			assertThat(e.getStatusCode().value()).isEqualTo(412);
			assertThat(e.getBody().getDetail()).startsWith("Outra conta entrou neste navegador.");
		});
	}

}
