package br.com.diagnosticolider.comunidade;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Set;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Os números dos colegas quando uma conta sai: anotados antes, recontados só depois. */
class ComunidadeAoExcluirContaTest {

	private final ConsultasDaComunidade comunidade = mock(ConsultasDaComunidade.class);

	private final ConsultasDasPerguntas perguntas = mock(ConsultasDasPerguntas.class);

	private final ConsultasDaModeracao moderacao = mock(ConsultasDaModeracao.class);

	private final ComunidadeAoExcluirConta acerto = new ComunidadeAoExcluirConta(comunidade, perguntas, moderacao);

	@Test
	@DisplayName("Anota onde a conta participou e apaga os avisos dos colegas; a recontagem espera a conta sair")
	void anotaAntesERecontaDepois() {
		var participacao = new ConsultasDaComunidade.Participacao(Set.of(1L), Set.of(2L), Set.of(3L));
		when(comunidade.participacaoDe(42L)).thenReturn(participacao);
		when(perguntas.marcadasPor(42L)).thenReturn(Set.of(9L));
		when(perguntas.respostasDasPerguntasDe(42L)).thenReturn(Set.of(5L));

		Runnable depois = acerto.preparar(42L);

		verify(comunidade).apagarAvisosDasConversasDe(42L);
		verify(moderacao).apagarDaConta(42L);
		verify(comunidade, never()).recontar(any());
		verify(perguntas, never()).recontarVarias(any());
		verify(perguntas, never()).apagarSemPergunta(any());

		depois.run();

		var ordem = inOrder(comunidade, perguntas);
		ordem.verify(comunidade).participacaoDe(42L);
		ordem.verify(perguntas).marcadasPor(42L);
		ordem.verify(comunidade).recontar(participacao);
		ordem.verify(perguntas).recontarVarias(Set.of(9L));
		ordem.verify(perguntas).apagarSemPergunta(Set.of(5L));
	}

}
