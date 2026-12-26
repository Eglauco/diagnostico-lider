package br.com.diagnosticolider.compartilhado;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** O endereço de uma casa de apostas não entra; a palavra, sim. */
class LinksDeApostasTest {

	@ParameterizedTest
	@ValueSource(strings = { "https://www.bet365.com/promo", "Entra em casa.bet.br e usa meu código", "BETANO.COM", "veja sportingbet.com.",
			"www.qualquercoisa.casino", "1xbet.com/pt", "(stake.com)" })
	void oLinkDeUmaCasaDeApostasNaoEntra(String texto) {
		assertThat(LinksDeApostas.tem(texto)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "A aposta que fizemos no estagiário deu certo", "Vamos apostar na Ana para a vaga", "bet365", "https://www.alphabet.com",
			"diabetes.com.br", "betterup.com", "ana@betania.com.br", "maria@bet365.com", "Reunião às 9h. Betano é o sobrenome dele",
			"liderancaadulta.com.br/termos", "" })
	void aConversaDeTrabalhoPassa(String texto) {
		assertThat(LinksDeApostas.tem(texto)).isFalse();
	}

}
