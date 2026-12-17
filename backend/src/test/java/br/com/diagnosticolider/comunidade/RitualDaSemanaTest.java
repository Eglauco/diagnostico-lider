package br.com.diagnosticolider.comunidade;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.comunidade.ConsultasDoRitual.PerguntaDaSemana;

/**
 * A "Pergunta de segunda": a semana (a segunda às 8h de Brasília), o rodízio das ativas, a mesma pergunta para todas
 * as comunidades, um ritual por comunidade e semana e o anterior que sai do alto.
 */
class RitualDaSemanaTest {

	/** Segunda, 14 de dezembro de 2026: a semana de DadosDeTeste.AGORA. */
	private static final LocalDate SEMANA = LocalDate.of(2026, 12, 14);

	private final PerguntaDeSegundaRepository repositorio = mock(PerguntaDeSegundaRepository.class);

	private final ConsultasDoRitual consultas = mock(ConsultasDoRitual.class);

	private final TransactionTemplate transacao = new TransactionTemplate(mock(PlatformTransactionManager.class));

	private RitualDaSemana ritual(Instant agora) {
		Clock clock = Clock.fixed(agora, ZoneOffset.UTC);
		return new RitualDaSemana(new PerguntasDeSegunda(repositorio, consultas, clock), consultas, transacao, clock);
	}

	@Test
	void aSemanaComecaNaSegundaEORitualSaiAs8hDeBrasilia() {
		assertThat(PerguntasDeSegunda.semana(DadosDeTeste.AGORA)).isEqualTo(SEMANA);
		// Domingo, 23h em Brasília (já segunda em UTC): ainda a semana anterior.
		assertThat(PerguntasDeSegunda.semana(Instant.parse("2026-12-14T02:00:00Z"))).isEqualTo(LocalDate.of(2026, 12, 7));
		assertThat(PerguntasDeSegunda.semana(Instant.parse("2026-12-14T03:00:00Z"))).isEqualTo(SEMANA);
		assertThat(PerguntasDeSegunda.semana(Instant.parse("2026-12-21T02:59:59Z"))).isEqualTo(SEMANA);
		assertThat(PerguntasDeSegunda.saida(SEMANA)).isEqualTo(Instant.parse("2026-12-14T11:00:00Z"));
	}

	@Test
	void oRodizioPassaPelasAtivasUmaPorSemanaNaOrdemDaLista() {
		// A lista na ordem do painel: a 2 está fora do rodízio; a 4 vem antes da 3.
		List<PerguntaDeSegunda> lista = List.of(pergunta(1, "Um", true), pergunta(2, "Dois", false), pergunta(4, "Quatro", true),
				pergunta(3, "Três", true));

		// A semana de 14/12/2026 é a 2.971ª desde a segunda de 05/01/1970: 2.971 % 3 = 1, a segunda ativa (a 4).
		assertThat(PerguntasDeSegunda.doRodizio(lista, SEMANA).getId()).isEqualTo(4L);
		List<Long> seguidas = IntStream.range(0, 7).mapToObj(i -> PerguntasDeSegunda.doRodizio(lista, SEMANA.plusWeeks(i)).getId()).toList();
		assertThat(seguidas).containsExactly(4L, 3L, 1L, 4L, 3L, 1L, 4L);
		// A virada do ano não recomeça o rodízio (28/12/2026 e 04/01/2027 seguem a sequência).
		assertThat(PerguntasDeSegunda.doRodizio(lista, LocalDate.of(2026, 12, 28)).getId()).isEqualTo(1L);
		assertThat(PerguntasDeSegunda.doRodizio(lista, LocalDate.of(2027, 1, 4)).getId()).isEqualTo(4L);
		// Semana anterior: a de antes na ordem.
		assertThat(PerguntasDeSegunda.doRodizio(lista, SEMANA.minusWeeks(1)).getId()).isEqualTo(1L);
		assertThat(PerguntasDeSegunda.doRodizio(List.of(pergunta(2, "Dois", false)), SEMANA)).isNull();
		assertThat(PerguntasDeSegunda.doRodizio(List.of(), SEMANA)).isNull();
	}

	@Test
	void aMesmaPerguntaVaiParaTodasAsComunidadesEOAnteriorSaiDoAlto() {
		PerguntaDeSegunda daVez = pergunta(4, "Quatro", true);
		when(repositorio.findAllByOrderByOrdemAscIdAsc()).thenReturn(List.of(pergunta(1, "Um", true), daVez, pergunta(3, "Três", true)));
		// A semana ainda não tem pergunta; depois de gravar, lê a gravada.
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.empty(), Optional.of(new PerguntaDaSemana(4L, "Quatro")));
		when(consultas.comunidadesComLideres()).thenReturn(List.of("aberta", "empresa-12", "empresa-7"));
		when(consultas.inserirRitual(eq("aberta"), eq(SEMANA), anyString(), anyString(), any())).thenReturn(101L);
		// A empresa 12 já tinha o ritual desta semana (outra instância ou antes de reiniciar).
		when(consultas.inserirRitual(eq("empresa-12"), eq(SEMANA), anyString(), anyString(), any())).thenReturn(null);
		when(consultas.inserirRitual(eq("empresa-7"), eq(SEMANA), anyString(), anyString(), any())).thenReturn(103L);

		int criados = ritual(DadosDeTeste.AGORA).publicar(SEMANA);

		assertThat(criados).isEqualTo(2);
		verify(consultas).gravarSemana(SEMANA, 4L, "Quatro", DadosDeTeste.AGORA);
		for (String comunidade : List.of("aberta", "empresa-12", "empresa-7")) {
			verify(consultas).inserirRitual(comunidade, SEMANA, "Quatro", "quatro", DadosDeTeste.AGORA);
		}
		verify(consultas).desafixarAnteriores("aberta", 101L);
		verify(consultas).desafixarAnteriores("empresa-7", 103L);
		verify(consultas, never()).desafixarAnteriores(eq("empresa-12"), anyLong());
	}

	@Test
	void aPerguntaJaEscolhidaNaSemanaNaoMudaComALista() {
		// A lista mudou depois que a semana saiu: as comunidades que chegam agora recebem a mesma de antes.
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.of(new PerguntaDaSemana(9L, "A pergunta que já saiu")));
		when(consultas.comunidadesComLideres()).thenReturn(List.of("empresa-7"));
		when(consultas.inserirRitual(eq("empresa-7"), eq(SEMANA), anyString(), anyString(), any())).thenReturn(103L);

		ritual(DadosDeTeste.AGORA).publicar(SEMANA);

		verify(consultas, never()).gravarSemana(any(), any(), any(), any());
		verify(repositorio, never()).findAllByOrderByOrdemAscIdAsc();
		verify(consultas).inserirRitual("empresa-7", SEMANA, "A pergunta que já saiu", "a pergunta que ja saiu", DadosDeTeste.AGORA);
	}

	@Test
	void outraInstanciaQueGravouAntesVale() {
		when(repositorio.findAllByOrderByOrdemAscIdAsc()).thenReturn(List.of(pergunta(1, "Um", true), pergunta(4, "Quatro", true),
				pergunta(3, "Três", true)));
		// Esta instância escolheu a 4, mas a gravação da outra chegou primeiro (a 1).
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.empty(), Optional.of(new PerguntaDaSemana(1L, "Um")));
		when(consultas.comunidadesComLideres()).thenReturn(List.of("aberta"));

		ritual(DadosDeTeste.AGORA).publicar(SEMANA);

		verify(consultas).inserirRitual("aberta", SEMANA, "Um", "um", DadosDeTeste.AGORA);
	}

	@Test
	void semPerguntaAtivaASemanaFicaSemRitual() {
		when(repositorio.findAllByOrderByOrdemAscIdAsc()).thenReturn(List.of(pergunta(1, "Um", false)));
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.empty());

		assertThat(ritual(DadosDeTeste.AGORA).publicar(SEMANA)).isZero();

		verify(consultas, never()).gravarSemana(any(), any(), any(), any());
		verify(consultas, never()).comunidadesComLideres();
		verify(consultas, never()).inserirRitual(anyString(), any(), anyString(), anyString(), any());
	}

	@Test
	void umaComunidadeQueFalhaNaoSeguraAsOutras() {
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.of(new PerguntaDaSemana(4L, "Quatro")));
		when(consultas.comunidadesComLideres()).thenReturn(List.of("aberta", "empresa-7"));
		when(consultas.inserirRitual(eq("aberta"), eq(SEMANA), anyString(), anyString(), any())).thenThrow(new IllegalStateException("caiu"));
		when(consultas.inserirRitual(eq("empresa-7"), eq(SEMANA), anyString(), anyString(), any())).thenReturn(103L);

		assertThat(ritual(DadosDeTeste.AGORA).publicar(SEMANA)).isEqualTo(1);

		verify(consultas).desafixarAnteriores("empresa-7", 103L);
	}

	@Test
	void aoSubirNaSegundaAntesDas8hEsperaOAgendador() {
		// Segunda, 7h59 em Brasília.
		ritual(Instant.parse("2026-12-14T10:59:00Z")).aoSubir();

		verifyNoInteractions(consultas, repositorio);
	}

	@Test
	void aoSubirDepoisDas8hCriaOQueFaltaDaSemana() {
		Instant segunda8h = Instant.parse("2026-12-14T11:00:00Z");
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.of(new PerguntaDaSemana(4L, "Quatro")));
		when(consultas.comunidadesComLideres()).thenReturn(List.of("empresa-7"));
		when(consultas.inserirRitual(eq("empresa-7"), eq(SEMANA), anyString(), anyString(), any())).thenReturn(103L);

		ritual(segunda8h).aoSubir();
		// No domingo seguinte, ainda a mesma semana.
		ritual(Instant.parse("2026-12-21T02:00:00Z")).aoSubir();

		verify(consultas, org.mockito.Mockito.times(2)).inserirRitual(eq("empresa-7"), eq(SEMANA), eq("Quatro"), eq("quatro"), any());
	}

	@Test
	void agendadorDeSegundaUsaASemanaDoDia() {
		when(consultas.daSemana(SEMANA)).thenReturn(Optional.of(new PerguntaDaSemana(4L, "Quatro")));
		when(consultas.comunidadesComLideres()).thenReturn(List.of());

		ritual(Instant.parse("2026-12-14T11:00:00Z")).segunda();

		verify(consultas).daSemana(SEMANA);
	}

	static PerguntaDeSegunda pergunta(long id, String texto, boolean ativa) {
		PerguntaDeSegunda p = new PerguntaDeSegunda(texto, (int) id, ativa);
		ReflectionTestUtils.setField(p, "id", id);
		return p;
	}

}
