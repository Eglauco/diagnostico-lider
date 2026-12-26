package br.com.diagnosticolider.suporte;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.suporte.SuporteDtos.Avaliacoes;

/** A conta do NPS: de 9 a 10 recomenda, de 0 a 6 não, e só com dez respostas. */
class NumerosDoSuporteTest {

	@Test
	void oNpsEQuemRecomendaMenosQuemNao() {
		Avaliacoes v = NumerosDoSuporte.contar(120, Map.of(10, 20, 9, 6, 8, 5, 7, 1, 6, 2, 0, 4), 25, 6, 5);
		assertThat(v.responderam()).isEqualTo(38);
		assertThat(v.promotores()).isEqualTo(26);
		assertThat(v.neutros()).isEqualTo(6);
		assertThat(v.detratores()).isEqualTo(6);
		assertThat(v.nps()).isEqualTo(53);
		assertThat(v.media()).isEqualTo(8.2);
		assertThat(v.notas()).hasSize(11).startsWith(4, 0).endsWith(6, 20);
		assertThat(v.poucas()).as("menos de 50 respostas ainda balançam muito").isTrue();
	}

	@Test
	void comMenosDeDezRespostasSoAMedia() {
		Avaliacoes v = NumerosDoSuporte.contar(30, Map.of(10, 9), 9, 0, 0);
		assertThat(v.nps()).isNull();
		assertThat(v.media()).isEqualTo(10.0);
		assertThat(NumerosDoSuporte.contar(30, Map.of(10, 10), 9, 0, 0).nps()).isEqualTo(100);
	}

	@Test
	void semRespostaNaoHaMedia() {
		Avaliacoes v = NumerosDoSuporte.contar(3, Map.of(), 0, 0, 0);
		assertThat(v.media()).isNull();
		assertThat(v.poucas()).isFalse();
	}

}
