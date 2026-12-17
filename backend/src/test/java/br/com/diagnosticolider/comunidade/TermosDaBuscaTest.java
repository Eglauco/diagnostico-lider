package br.com.diagnosticolider.comunidade;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

/** A busca da comunidade: sem acentos nem maiúsculas, todas as palavras e o plural simples. */
class TermosDaBuscaTest {

	@Test
	void normalizaSemAcentosNemMaiusculasNemPontuacao() {
		assertThat(TermosDaBusca.normalizar("Decisões sob PRESSÃO: e-mail, 1:1!")).isEqualTo("decisoes sob pressao e mail 1 1");
		assertThat(TermosDaBusca.normalizar("Juliana Rocha", "Como você dá feedback?")).isEqualTo("juliana rocha como voce da feedback");
		assertThat(TermosDaBusca.normalizar((String) null)).isEmpty();
	}

	@Test
	void cadaPalavraViraARaizSemRepetirEPalavraDeUmaLetraFicaDeFora() {
		assertThat(TermosDaBusca.termos("  Conversas   DIFÍCEIS e feedback ")).containsExactly("conversa", "dific", "feedback");
		// Plural simples só a partir de 4 letras ("mês" fica como está).
		assertThat(TermosDaBusca.termos("mês metas")).containsExactly("mes", "meta");
		assertThat(TermosDaBusca.termos("Feedback feedbacks FEEDBACK")).containsExactly("feedback");
		assertThat(TermosDaBusca.termos("a e o")).isEmpty();
		assertThat(TermosDaBusca.termos(null)).isEmpty();
	}

	@Test
	void casaSoComTodasAsPalavrasSemLigarParaAcentosEComOPlural() {
		String texto = TermosDaBusca.normalizar("Juliana Rocha", "Como vocês dão feedback em conversas difíceis com o time?");

		assertThat(TermosDaBusca.casa(texto, TermosDaBusca.termos("FEEDBACK Conversa"))).isTrue();
		assertThat(TermosDaBusca.casa(texto, TermosDaBusca.termos("conversas dificeis"))).isTrue();
		// O nome de quem escreveu também conta.
		assertThat(TermosDaBusca.casa(texto, TermosDaBusca.termos("juliana feedback"))).isTrue();
		// Plural simples: "times" acha "time".
		assertThat(TermosDaBusca.casa(texto, TermosDaBusca.termos("times"))).isTrue();
		// Todas as palavras: falta "reunião".
		assertThat(TermosDaBusca.casa(texto, TermosDaBusca.termos("feedback reunião"))).isFalse();
		assertThat(TermosDaBusca.casa(texto, List.of())).isFalse();
	}

	@Test
	void oPluralDoPortuguesCasaComOSingularNosDoisSentidos() {
		String reunioes = TermosDaBusca.normalizar("Minhas reuniões de segunda");
		String reuniao = TermosDaBusca.normalizar("Uma reunião em pé");
		assertThat(TermosDaBusca.casa(reunioes, TermosDaBusca.termos("reunião"))).isTrue();
		assertThat(TermosDaBusca.casa(reuniao, TermosDaBusca.termos("Reuniões"))).isTrue();
		assertThat(TermosDaBusca.casa(TermosDaBusca.normalizar("conversas difíceis"), TermosDaBusca.termos("difícil"))).isTrue();
		assertThat(TermosDaBusca.casa(TermosDaBusca.normalizar("o meu papel"), TermosDaBusca.termos("papéis"))).isTrue();
		assertThat(TermosDaBusca.termos("não mês")).containsExactly("nao", "mes");
	}

	@Test
	void contaQuantasPalavrasOTextoTem() {
		assertThat(TermosDaBusca.quantas("fico em silencio na reuniao", TermosDaBusca.termos("silêncio reunião feedback"))).isEqualTo(2);
	}

	@Test
	void oTrechoMostraAPalavraAchadaComReticencias() {
		String texto = "Começo da conversa. ".repeat(12) + "Aqui está o ponto sobre o feedback difícil que eu queria dividir com vocês. "
				+ "E depois mais um bocado de texto que ninguém precisa ler agora. ".repeat(4);

		String trecho = TermosDaBusca.trecho(texto, TermosDaBusca.termos("feedback"));

		assertThat(trecho).startsWith("…").endsWith("…").contains("feedback difícil");
		assertThat(trecho.length()).isLessThanOrEqualTo(TermosDaBusca.TRECHO + 2);
		// Texto curto: inteiro, numa linha só.
		assertThat(TermosDaBusca.trecho("Uma pergunta\nsobre   feedback.", List.of("feedback"))).isEqualTo("Uma pergunta sobre feedback.");
	}

}
