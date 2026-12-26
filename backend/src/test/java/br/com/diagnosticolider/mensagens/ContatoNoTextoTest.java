package br.com.diagnosticolider.mensagens;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import java.time.Duration;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** O primeiro contato vai sem link, e-mail nem telefone. */
class ContatoNoTextoTest {

	@ParameterizedTest
	@ValueSource(strings = { "veja https://x.io/a", "www.site.com", "meusite.com.br", "acesse curso.com", "wa.me/5511988887777", "bit.ly/3abc",
			"t.me/grupo1", "me escreve em ana@exemplo.com", "meu insta é @fulano.silva", "11 98888-7777", "(11) 98888 7777", "+55 11 988887777",
			"11988887777", "98888-7777", "3333-4444", "meu número: 9 8888 7777", "liga 41.3333.4444", "me acha no sub.minha-empresa.com.br",
			"a@meu-site.com" })
	void achaOQueLevaParaForaDaqui(String texto) {
		assertThat(ContatoNoTexto.tem(texto)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "Fiz a reunião.Com a equipe toda", "Como você divide as pessoas na semana da concretagem?",
			"de 2019-2020 eu liderei 22 pessoas", "R$ 1.000.000,00 de obra", "são 3 turnos de 12 h", "às 8:30 da segunda, dia 11/01/2027", "e/ou",
			"1:1 com 5 pessoas", "a meta é 10.000 e fizemos 9.850", "entre 2019 2020", "arroba @ do café", "NR-35 e ISO 9001/2015",
			"Falei com ela.Me ajudou muito" })
	void naoConfundeUmTextoDeTrabalho(String texto) {
		assertThat(ContatoNoTexto.tem(texto)).isFalse();
	}

	@Test
	void oEmailEContatoMasNaoELink() {
		assertThat(ContatoNoTexto.temLink("escreve para a@meu-site.com")).isFalse();
		assertThat(ContatoNoTexto.temLink("escreve para ana.prado@exemplo.com.br")).isFalse();
		assertThat(ContatoNoTexto.temLink("está em meu-site.com")).isTrue();
	}

	/** Um texto do tamanho máximo, feito para a busca voltar atrás milhares de vezes, custa como os outros. */
	@ParameterizedTest
	@ValueSource(strings = { "a-", "a.", "a", "-", "aa.", "a@", "ab-cd.", "1 ", "a.b-", "é.", "@", "11 9" })
	void umTextoCompridoFeitoDePropositoNaoTravaOServidor(String pedaco) {
		String texto = pedaco.repeat(4_000 / pedaco.length());
		assertTimeoutPreemptively(Duration.ofSeconds(2), () -> {
			for (int i = 0; i < 20; i++) {
				ContatoNoTexto.tem(texto + "!");
				ContatoNoTexto.tem(texto + "@");
				ContatoNoTexto.temLink(texto + ".");
			}
		});
	}

	@Test
	void semTextoNaoTemNada() {
		assertThat(ContatoNoTexto.tem(null)).isFalse();
		assertThat(ContatoNoTexto.tem(" ")).isFalse();
	}

}
