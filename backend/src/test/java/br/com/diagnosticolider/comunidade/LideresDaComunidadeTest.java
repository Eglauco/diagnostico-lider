package br.com.diagnosticolider.comunidade;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.Optional;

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
		ConsultasDosLideres dosLideres = mock(ConsultasDosLideres.class);
		when(dosLideres.comunidadeDe(1L)).thenReturn(RegrasDaComunidade.ABERTA);
		LideresDaComunidade lideres = new LideresDaComunidade(mock(EntradaNaComunidade.class), mock(MembroDaComunidadeRepository.class), consultas,
				dosLideres, mock(CartoesDaComunidade.class));
		ConsultasDaComunidade.Cartao nina = new ConsultasDaComunidade.Cartao(9L, "nina-souza-ab12", "Nina Souza", null, null, null);
		when(consultas.buscarMembros(RegrasDaComunidade.ABERTA, 1L, List.of("souza"), List.of(7L, 9L), 201)).thenReturn(List.of(nina));

		assertThat(lideres.buscarEntre(1, "Souza", List.of(7L, 9L), 200)).extracting(s -> s.conta().contaId()).containsExactly(9L);
		assertThat(lideres.buscar(1, "Souza", 200)).isEmpty();
	}

	/** A conta de teste acha as outras de teste; os temas que ela vê também são os delas, e um lado não aproveita a conta do outro. */
	@Test
	void aContaDeTesteSoVeAComunidadeDeTeste() {
		ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);
		ConsultasDosLideres dosLideres = mock(ConsultasDosLideres.class);
		EntradaNaComunidade entrada = mock(EntradaNaComunidade.class);
		when(entrada.agora()).thenReturn(DadosDeTeste.AGORA);
		when(dosLideres.comunidadeDe(1L)).thenReturn(RegrasDaComunidade.ABERTA);
		when(dosLideres.comunidadeDe(2L)).thenReturn(RegrasDaComunidade.TESTE);
		when(dosLideres.temasDeTodos(RegrasDaComunidade.ABERTA)).thenReturn(List.of(List.of("Delegação"), List.of("Delegação")));
		when(dosLideres.temasDeTodos(RegrasDaComunidade.TESTE)).thenReturn(List.of(List.of("Conversas difíceis"), List.of("Conversas difíceis")));
		LideresDaComunidade lideres = new LideresDaComunidade(entrada, mock(MembroDaComunidadeRepository.class), consultas, dosLideres,
				mock(CartoesDaComunidade.class));

		assertThat(lideres.temas(1, 5)).extracting(LideresDaComunidade.Tema::nome).containsExactly("Delegação");
		assertThat(lideres.temas(2, 5)).extracting(LideresDaComunidade.Tema::nome).containsExactly("Conversas difíceis");
		lideres.buscar(2, "Souza", 10);
		verify(consultas).buscarMembros(RegrasDaComunidade.TESTE, 2L, List.of("souza"), null, 11);
	}

	/** Quem já conversava quando a V64 separou as contas de teste: a conversa fica, e a outra pessoa deixa de receber. */
	@Test
	void aConversaEntreOsDoisLadosNaoContinua() {
		ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);
		ConsultasDosLideres dosLideres = mock(ConsultasDosLideres.class);
		MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);
		when(consultas.cartoes(List.of(9L)))
			.thenReturn(Map.of(9L, new ConsultasDaComunidade.Cartao(9L, "nina-souza-ab12", "Nina Souza", null, null, null)));
		when(membros.findById(9L)).thenReturn(Optional.of(DadosDeTeste.membro(9, "nina-souza-ab12", RegrasDaComunidade.TESTE, true)));
		when(dosLideres.ativa(9L)).thenReturn(true);
		when(dosLideres.comunidadeDe(1L)).thenReturn(RegrasDaComunidade.ABERTA);
		when(dosLideres.comunidadeDe(2L)).thenReturn(RegrasDaComunidade.TESTE);
		LideresDaComunidade lideres = new LideresDaComunidade(mock(EntradaNaComunidade.class), membros, consultas, dosLideres,
				mock(CartoesDaComunidade.class));

		assertThat(lideres.outra(1, 9)).get().returns(false, LideresDaComunidade.Outra::aVista);
		assertThat(lideres.outra(2, 9)).get().returns(true, LideresDaComunidade.Outra::aVista);
	}

}
