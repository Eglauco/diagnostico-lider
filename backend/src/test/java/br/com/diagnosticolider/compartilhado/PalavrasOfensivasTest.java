package br.com.diagnosticolider.compartilhado;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** O que não entra na comunidade nem num pedido de conversa, e o que não pode ser barrado por engano. */
class PalavrasOfensivasTest {

	@ParameterizedTest
	@ValueSource(strings = { "Seu filho da puta", "FDP", "vai tomar no cú", "vou te matar", "Você é um seu merda", "manda nudes", "sua gostosa",
			"você é uma V4D1A", "vai se fuuuuder" })
	void aOfensaPesadaNaoPassaNemDisfarcada(String texto) {
		assertThat(PalavrasOfensivas.pesada(texto)).as(PalavrasOfensivas.limpo(texto)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "puuuta que pariu", "p0rr4", "p.u.t.a", "c a r a l h o", "que merda de dia" })
	void oPalavraoSoNaoEntraNoPrimeiroContato(String texto) {
		assertThat(PalavrasOfensivas.palavrao(texto)).as(PalavrasOfensivas.limpo(texto)).isTrue();
		assertThat(PalavrasOfensivas.pesada(texto)).isFalse();
	}

	@ParameterizedTest
	@ValueSource(strings = { "Faço o curso de comunicação", "A reputação do time caiu", "usei o macaco hidráulico na obra",
			"o que rola na reunião de segunda", "jogamos uma pelada no sábado", "foi uma conversa gostosa", "computador e imputação",
			"me senti um idiota na reunião", "escutei a equipe", "o cuidado com a porta", "a disputa foi boa", "cusco e cuca", "1:1 às 15h",
			"O e-mail é da área", "A e B e C", "Vou te buscar às 8h", "Vou te pegar às 8h no aeroporto", "O retardado do projeto foi o cronograma",
			"fiquei arrombado de trabalho" })
	void aConversaDeTrabalhoPassa(String texto) {
		assertThat(PalavrasOfensivas.palavrao(texto)).as(PalavrasOfensivas.limpo(texto)).isFalse();
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "   ", "👏👏", "..." })
	void semLetraNaoHaOfensa(String texto) {
		assertThat(PalavrasOfensivas.palavrao(texto)).isFalse();
		assertThat(PalavrasOfensivas.palavrao(null)).isFalse();
	}

}
