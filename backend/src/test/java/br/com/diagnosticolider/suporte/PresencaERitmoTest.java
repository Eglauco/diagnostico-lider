package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.AS_DEZ;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.suporte.Exemplos.Relogio;

class PresencaERitmoTest {

	private final Relogio relogio = new Relogio(AS_DEZ);

	@Test
	void oLiderSaiDaTelaSozinhoSeParaDeAvisar() {
		var presenca = new PresencaDoLider(relogio);
		assertThat(presenca.aqui(7)).as("acabou de chegar").isTrue();
		relogio.passar(Duration.ofSeconds(20));
		assertThat(presenca.aqui(7)).isFalse();
		relogio.passar(Duration.ofSeconds(49));
		assertThat(presenca.naTela(7L)).isTrue();
		relogio.passar(Duration.ofSeconds(2));
		assertThat(presenca.naTela(7L)).isFalse();
		assertThat(presenca.naTela(null)).isFalse();
		presenca.aqui(7);
		presenca.saiu(7);
		assertThat(presenca.naTela(7L)).isFalse();
	}

	@Test
	void oFreioSoltaDepoisDaJanela() {
		var ritmo = new RitmoDoSuporte(relogio);
		for (int i = 0; i < 20; i++) {
			ritmo.escrever(7);
		}
		assertThatThrownBy(() -> ritmo.escrever(7)).hasMessageContaining("rápido demais");
		ritmo.escrever(8);
		ritmo.imagem(7);
		relogio.passar(Duration.ofSeconds(31));
		ritmo.escrever(7);
	}

}
