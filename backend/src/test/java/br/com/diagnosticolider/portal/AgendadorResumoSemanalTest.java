package br.com.diagnosticolider.portal;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.notificacao.Correio;

/**
 * A hora do resumo semanal: o teto por dia, a parada quando o provedor recusa (cota, chave) e o dia
 * seguinte só a partir da mesma hora. A segunda 14/12/2026 não é feriado: o resumo começa às 7h.
 */
class AgendadorResumoSemanalTest {

	private static final LocalDate SEMANA = LocalDate.of(2026, 12, 14);

	private final Correio correio = mock(Correio.class);

	private final ResumoSemanalPortalRepository resumos = mock(ResumoSemanalPortalRepository.class);

	private final EnvioResumoSemanal envio = mock(EnvioResumoSemanal.class);

	private final AvisosDoPortal avisos = mock(AvisosDoPortal.class);

	AgendadorResumoSemanalTest() {
		when(correio.ativo()).thenReturn(true);
		when(resumos.esperando(any(), any(), anyInt(), any(), anyInt())).thenReturn(List.of(1L, 2L, 3L, 4L, 5L));
	}

	private AgendadorResumoSemanal agendador(LocalDateTime agora, Integer teto) {
		Clock clock = Clock.fixed(agora.atZone(Datas.FUSO).toInstant(), Datas.FUSO);
		AvisosProperties propriedades = new AvisosProperties(
				new AvisosProperties.ResumoSemanal(true, DayOfWeek.MONDAY, 7, 100, Duration.ZERO, teto));
		return new AgendadorResumoSemanal(propriedades, correio, resumos, envio, avisos, clock);
	}

	@Test
	void semTetoMandaParaTodosQueEsperam() {
		when(envio.processar(anyLong(), eq(SEMANA))).thenReturn(EnvioResumoSemanal.Resultado.ENVIADO);

		agendador(LocalDateTime.of(2026, 12, 14, 7, 10), 0).enviar();

		verify(envio, times(5)).processar(anyLong(), eq(SEMANA));
	}

	@Test
	void oTetoDoDiaParaOEnvioEOQueJaSaiuHojeConta() {
		when(envio.processar(anyLong(), eq(SEMANA))).thenReturn(EnvioResumoSemanal.Resultado.ENVIADO);
		when(resumos.countBySemanaAndSituacaoAndAtualizadoEmGreaterThanEqual(eq(SEMANA),
				eq(ResumoSemanalPortal.Situacao.ENVIADO), any()))
			.thenReturn(1L);

		agendador(LocalDateTime.of(2026, 12, 14, 7, 10), 3).enviar();

		verify(envio, times(2)).processar(anyLong(), eq(SEMANA));
	}

	@Test
	void comOTetoJaGastoNaoMandaNada() {
		when(resumos.countBySemanaAndSituacaoAndAtualizadoEmGreaterThanEqual(eq(SEMANA),
				eq(ResumoSemanalPortal.Situacao.ENVIADO), any()))
			.thenReturn(3L);

		agendador(LocalDateTime.of(2026, 12, 14, 9, 0), 3).enviar();

		verify(envio, never()).processar(anyLong(), any());
	}

	@Test
	void quandoOProvedorRecusaARodadaParaEEsperaUmaHora() {
		when(envio.processar(anyLong(), eq(SEMANA))).thenReturn(EnvioResumoSemanal.Resultado.ENVIADO,
				EnvioResumoSemanal.Resultado.PAROU);
		AgendadorResumoSemanal agendador = agendador(LocalDateTime.of(2026, 12, 14, 7, 10), 0);

		agendador.enviar();
		agendador.enviar();

		verify(envio, times(2)).processar(anyLong(), eq(SEMANA));
	}

	@Test
	void falhaDeUmaContaNaoParaAsOutras() {
		when(envio.processar(anyLong(), eq(SEMANA))).thenReturn(EnvioResumoSemanal.Resultado.FALHOU,
				EnvioResumoSemanal.Resultado.PULADO, EnvioResumoSemanal.Resultado.ENVIADO);

		agendador(LocalDateTime.of(2026, 12, 14, 7, 10), 0).enviar();

		verify(envio, times(5)).processar(anyLong(), eq(SEMANA));
	}

	@Test
	void noDiaSeguinteSoAPartirDaMesmaHora() {
		when(envio.processar(anyLong(), eq(SEMANA))).thenReturn(EnvioResumoSemanal.Resultado.ENVIADO);

		agendador(LocalDateTime.of(2026, 12, 15, 3, 0), 0).enviar();
		verify(envio, never()).processar(anyLong(), any());

		agendador(LocalDateTime.of(2026, 12, 15, 7, 0), 0).enviar();
		verify(envio, times(5)).processar(anyLong(), eq(SEMANA));
	}

	@Test
	void foraDaJanelaOuAntesDaHoraNaoManda() {
		agendador(LocalDateTime.of(2026, 12, 14, 6, 50), 0).enviar();
		agendador(LocalDateTime.of(2026, 12, 16, 7, 0), 0).enviar();

		verify(envio, never()).processar(anyLong(), any());
	}

}
