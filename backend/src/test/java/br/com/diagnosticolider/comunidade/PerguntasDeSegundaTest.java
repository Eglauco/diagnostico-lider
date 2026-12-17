package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
import static br.com.diagnosticolider.comunidade.RitualDaSemanaTest.pergunta;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.ErrorResponseException;

import br.com.diagnosticolider.comunidade.ConsultasDoRitual.PerguntaDaSemana;
import br.com.diagnosticolider.comunidade.RitualDtos.Lista;
import br.com.diagnosticolider.comunidade.RitualDtos.Pergunta;
import br.com.diagnosticolider.comunidade.RitualDtos.PerguntaPedido;

/** As perguntas da segunda no painel: a lista na ordem do rodízio, a desta semana, salvar, reordenar e o que não vale. */
class PerguntasDeSegundaTest {

	private static final LocalDate SEMANA = LocalDate.of(2026, 12, 14);

	private final PerguntaDeSegundaRepository repositorio = mock(PerguntaDeSegundaRepository.class);

	private final ConsultasDoRitual consultas = mock(ConsultasDoRitual.class);

	private final PerguntasDeSegunda perguntas = new PerguntasDeSegunda(repositorio, consultas, Clock.fixed(AGORA, ZoneOffset.UTC));

	private final PerguntaDeSegunda um = pergunta(1, "Um", true);

	private final PerguntaDeSegunda dois = pergunta(2, "Dois", true);

	private final PerguntaDeSegunda tres = pergunta(3, "Três", false);

	@BeforeEach
	void tresSalvas() {
		when(repositorio.findAllByOrderByOrdemAscIdAsc()).thenReturn(List.of(um, dois, tres));
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.empty());
	}

	@Test
	void aListaVemNaOrdemComAPerguntaDestaSemana() {
		Lista lista = perguntas.lista();

		assertThat(lista.perguntas()).containsExactly(new Pergunta("1", "Um", true), new Pergunta("2", "Dois", true),
				new Pergunta("3", "Três", false));
		// Antes de sair: a do rodízio (2.971 % 2 ativas = 1, a segunda ativa).
		assertThat(lista.destaSemana()).isEqualTo("2");

		// Depois de sair, a gravada, mesmo que a lista mude.
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.of(new PerguntaDaSemana(3L, "Três")));
		assertThat(perguntas.lista().destaSemana()).isEqualTo("3");
	}

	@Test
	void salvarReordenaEditaEAcrescentaNaOrdemDaLista() {
		when(repositorio.save(any(PerguntaDeSegunda.class))).thenAnswer(i -> {
			PerguntaDeSegunda nova = i.getArgument(0);
			ReflectionTestUtils.setField(nova, "id", 50L);
			return nova;
		});

		Lista lista = perguntas.salvar(List.of(new PerguntaPedido("3", "  Três, de novo  ", true), new PerguntaPedido(null, "Quatro\r\n", false),
				new PerguntaPedido("1", "Um", false), new PerguntaPedido(" 2 ", "Dois", null)));

		assertThat(lista.perguntas()).containsExactly(new Pergunta("3", "Três, de novo", true), new Pergunta("50", "Quatro", false),
				new Pergunta("1", "Um", false), new Pergunta("2", "Dois", true));
		assertThat(List.of(tres.getOrdem(), um.getOrdem(), dois.getOrdem())).containsExactly(1, 3, 4);
		assertThat(tres.getTexto()).isEqualTo("Três, de novo");
		assertThat(tres.isAtiva()).isTrue();
		assertThat(um.isAtiva()).isFalse();
		verify(repositorio).save(any(PerguntaDeSegunda.class));
		// O rodízio da semana já com a lista nova: as ativas são a 3 e a 2 (2.971 % 2 = 1).
		assertThat(lista.destaSemana()).isEqualTo("2");
	}

	@Test
	void textoVazioOuLongoDemaisApontaCadaPergunta() {
		List<PerguntaPedido> pedido = new ArrayList<>(List.of(new PerguntaPedido("1", "   ", true), new PerguntaPedido("2", "Dois", true),
				new PerguntaPedido("3", "x".repeat(301), true), new PerguntaPedido(null, "", true)));
		pedido.add(new PerguntaPedido(null, "y".repeat(300), true));

		Throwable e = catchThrowable(() -> perguntas.salvar(pedido));

		erro(e, 422, "Escreva a pergunta. Para tirá-la do rodízio, desative.");
		assertThat(campos(e)).containsExactly(Map.entry("perguntas[0].texto", "Escreva a pergunta. Para tirá-la do rodízio, desative."),
				Map.entry("perguntas[2].texto", "A pergunta pode ter até 300 caracteres."),
				Map.entry("perguntas[3].texto", "Escreva a pergunta ou tire-a da lista."));
		assertThat(um.getTexto()).isEqualTo("Um");
		verify(repositorio, never()).save(any());
	}

	@Test
	void aSalvaQueFaltaNaListaNaoSeApaga() {
		Throwable e = catchThrowable(
				() -> perguntas.salvar(List.of(new PerguntaPedido("1", "Um mudado", true), new PerguntaPedido("2", "Dois", true))));

		erro(e, 422, PerguntasDeSegunda.SALVA_FORA_DA_LISTA);
		assertThat(um.getTexto()).isEqualTo("Um");
		verify(repositorio, never()).save(any());
	}

	@Test
	void idQueNaoExisteOuRepetidoEListaVelha() {
		erro(catchThrowable(() -> perguntas.salvar(List.of(new PerguntaPedido("1", "Um", true), new PerguntaPedido("2", "Dois", true),
				new PerguntaPedido("3", "Três", true), new PerguntaPedido("99", "Outra", true)))), 422, PerguntasDeSegunda.LISTA_DESATUALIZADA);
		erro(catchThrowable(() -> perguntas.salvar(List.of(new PerguntaPedido("1", "Um", true), new PerguntaPedido("2", "Dois", true),
				new PerguntaPedido("3", "Três", true), new PerguntaPedido("1", "Um", true)))), 422, PerguntasDeSegunda.LISTA_DESATUALIZADA);
		erro(catchThrowable(() -> perguntas.salvar(List.of(new PerguntaPedido("1", "Um", true), new PerguntaPedido("2", "Dois", true),
				new PerguntaPedido("três", "Três", true)))), 422, PerguntasDeSegunda.LISTA_DESATUALIZADA);
	}

	@Test
	void precisaDeAoMenosUmaAtiva() {
		Throwable e = catchThrowable(() -> perguntas.salvar(List.of(new PerguntaPedido("1", "Um", false), new PerguntaPedido("2", "Dois", false),
				new PerguntaPedido("3", "Três", false))));

		erro(e, 422, PerguntasDeSegunda.SEM_ATIVA);
		assertThat(campos(e)).containsExactly(Map.entry("perguntas", PerguntasDeSegunda.SEM_ATIVA));
		assertThat(um.isAtiva()).isTrue();

		when(repositorio.findAllByOrderByOrdemAscIdAsc()).thenReturn(List.of());
		erro(catchThrowable(() -> perguntas.salvar(null)), 422, PerguntasDeSegunda.SEM_ATIVA);
	}

	@SuppressWarnings("unchecked")
	private static Map<String, String> campos(Throwable e) {
		return (Map<String, String>) ((ErrorResponseException) e).getBody().getProperties().get("campos");
	}

}
