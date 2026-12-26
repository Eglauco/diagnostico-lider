package br.com.diagnosticolider.comunidade;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.Test;

class LideresDaComunidadeTest {

	private static final List<String> TEMAS = List.of("Conversas difíceis", "Delegação", "PDCA");

	private static String peloTema(String digitado) {
		return LideresDaComunidade.peloTema(TermosDaBusca.termos(digitado), "Nina Souza", "Gerente de atendimento", TEMAS);
	}

	@Test
	void aBuscaDizOTemaQueTrouxeAPessoa() {
		assertThat(peloTema("delegacao")).isEqualTo("Topa ajudar com delegação");
		assertThat(peloTema("conversa difícil")).isEqualTo("Topa ajudar com conversas difíceis");
		assertThat(peloTema("nina delegação")).isEqualTo("Topa ajudar com delegação");
		assertThat(peloTema("pdca")).isEqualTo("Topa ajudar com PDCA");
	}

	@Test
	void oNomeEALinhaJaExplicamSozinhos() {
		assertThat(peloTema("nina")).isNull();
		assertThat(peloTema("gerente")).isNull();
		assertThat(LideresDaComunidade.peloTema(TermosDaBusca.termos("nina"), "Nina Souza", null, List.of())).isNull();
	}

	/** Com um nome comum, cortar a lista antes de separar os conhecidos esconderia todos eles. */
	@Test
	void aBuscaEntreConhecidosProcuraSoEntreEles() {
		ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);
		LideresDaComunidade lideres = new LideresDaComunidade(mock(EntradaNaComunidade.class), mock(MembroDaComunidadeRepository.class), consultas,
				mock(ConsultasDosLideres.class), mock(CartoesDaComunidade.class));
		ConsultasDaComunidade.Cartao nina = new ConsultasDaComunidade.Cartao(9L, "nina-souza-ab12", "Nina Souza", null, null, null);
		when(consultas.buscarMembros(RegrasDaComunidade.ABERTA, 1L, List.of("souza"), List.of(7L, 9L), 201)).thenReturn(List.of(nina));

		assertThat(lideres.buscarEntre(1, "Souza", List.of(7L, 9L), 200)).extracting(s -> s.conta().contaId()).containsExactly(9L);
		assertThat(lideres.buscar(1, "Souza", 200)).isEmpty();
	}

}
