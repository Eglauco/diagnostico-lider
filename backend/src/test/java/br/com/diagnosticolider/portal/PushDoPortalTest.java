package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doCallRealMethod;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.portal.FilaDoPush.Pendente;
import br.com.diagnosticolider.portal.FilaDoPush.SemRecibo;
import br.com.diagnosticolider.portal.ServicoDePush.Envio;
import br.com.diagnosticolider.portal.ServicoDePush.Resposta;
import br.com.diagnosticolider.portal.ServicoDePush.Resultado;

/** O caminho do push: o que sai, o que volta para a fila e o que desliga o aparelho. */
class PushDoPortalTest {

	private static final Instant TARDE = Instant.parse("2026-12-22T18:00:00Z");

	private static final String TOKEN = "ExponentPushToken[abcdefghijklmnopqrstuv]";

	private final FilaDoPush fila = mock();

	private final ServicoDePush servico = mock();

	private final AvisosDoPortal avisos = mock();

	private final MensagensNoCelular mensagens = mock();

	private PushDoPortal push(Instant agora, boolean silencio) {
		return new PushDoPortal(fila, servico, avisos, List.of(mensagens), mock(), mock(), mock(), new PushProperties(null, null, null, silencio),
				Clock.fixed(agora, ZoneOffset.UTC));
	}

	private static Pendente pendente(long id, int tentativas, Instant criado, boolean vale, boolean lido) {
		return new Pendente(id, id * 10, id * 100, 7, TOKEN, "America/Sao_Paulo",
				new RegrasDoPush.Mensagem("comunidade", "T", "x", "/portal-lider/avisos", false), tentativas, criado, vale, lido);
	}

	@BeforeEach
	void nadaNaFila() {
		when(fila.reservar(any(), any(), anyInt())).thenReturn(List.of());
		when(avisos.novosDaConta(anyLong())).thenReturn(2);
		when(mensagens.novas(anyLong())).thenReturn(3);
		doCallRealMethod().when(fila).tentarDeNovo(anyLong(), anyInt(), any(), any());
	}

	@Test
	void antesDeSairConfereDeNovoSeAindaFazSentido() {
		Instant ha10min = TARDE.minus(Duration.ofMinutes(10));
		when(fila.reservar(any(), any(), anyInt())).thenReturn(List.of(pendente(1, 1, ha10min, true, false),
				pendente(2, 1, ha10min, false, false), pendente(3, 1, ha10min, true, true),
				pendente(4, 1, TARDE.minus(Duration.ofHours(25)), true, false)), List.of());
		when(servico.enviar(any())).thenReturn(List.of(Resposta.aceito("t1")));

		push(TARDE, true).enviar();

		ArgumentCaptor<List<Envio>> saiu = ArgumentCaptor.captor();
		verify(servico, times(1)).enviar(saiu.capture());
		assertThat(saiu.getValue()).singleElement().satisfies(e -> {
			assertThat(e.avisoId()).isEqualTo(10);
			assertThat(e.agrupar()).isEqualTo("aviso-10");
			// O número do ícone soma o sino e as mensagens.
			assertThat(e.numero()).isEqualTo(5);
		});
		verify(fila).enviado(1, "t1", TARDE);
		verify(fila).dispensar(2, "o aparelho não recebe mais", TARDE);
		verify(fila).dispensar(3, "já foi lido", TARDE);
		verify(fila).falhou(4, "passou da hora", TARDE);
	}

	@Test
	void aNoiteAMensagemEsperaAManhaSemGastarTentativa() {
		Instant noite = Instant.parse("2026-12-23T01:00:00Z");
		when(fila.reservar(any(), any(), anyInt())).thenReturn(List.of(pendente(1, 2, noite.minusSeconds(60), true, false)), List.of());
		when(servico.enviar(any())).thenReturn(List.of());

		push(noite, true).enviar();

		verify(fila).voltar(1, Instant.parse("2026-12-23T11:00:00Z"), "espera a manhã", false);
		verify(fila, never()).enviado(anyLong(), any(), any());
	}

	@Test
	void aNoiteNadaEColhido() {
		when(fila.fusos()).thenReturn(List.of("America/Sao_Paulo"));
		push(Instant.parse("2026-12-23T01:00:00Z"), true).colher();
		verify(fila, never()).candidatos(any(), any(), anyInt());
	}

	@Test
	void servicoForaVoltaParaAFilaEParaARodada() {
		when(fila.reservar(any(), any(), anyInt())).thenReturn(List.of(pendente(1, 1, TARDE, true, false)),
				List.of(pendente(2, 1, TARDE, true, false)), List.of());
		when(servico.enviar(any())).thenReturn(List.of(new Resposta(Resultado.TENTAR_DE_NOVO, null, "HTTP 503")));

		push(TARDE, true).enviar();

		verify(servico, times(1)).enviar(any());
		ArgumentCaptor<Instant> quando = ArgumentCaptor.captor();
		verify(fila).voltar(eq(1L), quando.capture(), eq("HTTP 503"), eq(true));
		assertThat(quando.getValue()).isBetween(TARDE.plusSeconds(30), TARDE.plusSeconds(38));
	}

	@Test
	void naUltimaTentativaDesiste() {
		when(fila.reservar(any(), any(), anyInt()))
			.thenReturn(List.of(pendente(1, RegrasDoPush.TENTATIVAS, TARDE, true, false)), List.of());
		when(servico.enviar(any())).thenReturn(List.of(new Resposta(Resultado.TENTAR_DE_NOVO, null, "HTTP 503")));

		push(TARDE, true).enviar();

		verify(fila).falhou(eq(1L), anyString(), eq(TARDE));
		verify(fila, never()).voltar(anyLong(), any(), any(), anyBoolean());
	}

	@Test
	void oReciboEntregaDesligaOuEspera() {
		Instant ha20min = TARDE.minus(Duration.ofMinutes(20));
		Instant ontem = TARDE.minus(Duration.ofHours(25));
		when(fila.semRecibo(any(), eq(0L), anyInt())).thenReturn(List.of(new SemRecibo(1, 100, "a", 1, ha20min),
				new SemRecibo(2, 200, "b", 1, ha20min), new SemRecibo(3, 300, "c", 1, ha20min), new SemRecibo(4, 400, "d", 1, ontem)));
		when(servico.recibos(any())).thenReturn(Map.of("a", Resposta.aceito(null), "b",
				new Resposta(Resultado.APARELHO_SAIU, null, "DeviceNotRegistered")));

		push(TARDE, true).conferirRecibos();

		verify(fila).entregue(1, TARDE);
		verify(fila).falhou(2, "DeviceNotRegistered", TARDE);
		verify(fila).saiu(200, ha20min, TARDE);
		verify(fila).semResposta(4, TARDE);
		verify(fila, never()).semResposta(eq(3L), any());
	}

	@Test
	void umTokenInventadoOuUmTesteAtrasDoOutroSaoRecusados() {
		PushDoPortal p = push(TARDE, true);
		var pessoa = new PortalService.Pessoa(7L, "a@exemplo.test", "Ana", true, false, null, null, null, null, false, null);
		assertThatThrownBy(() -> p.ligar(pessoa, 1, "qualquer", "ios", null, null)).isInstanceOf(RegraNegocioException.class);
		assertThatThrownBy(() -> p.ligar(pessoa, 1, TOKEN, "web", null, null)).isInstanceOf(RegraNegocioException.class);

		when(servico.enviar(any())).thenReturn(List.of(Resposta.aceito("t")));
		when(servico.deVerdade()).thenReturn(true);
		assertThat(p.testar(pessoa, TOKEN)).isTrue();
		assertThatThrownBy(() -> p.testar(pessoa, TOKEN)).isInstanceOf(RegraNegocioException.class);
	}

}
