package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.junto;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.portal.DiaDoResumo;
import br.com.diagnosticolider.suporte.HorarioDoSuporte.Intervalo;
import br.com.diagnosticolider.suporte.HorarioDoSuporte.Linha;

class HorarioDoSuporteTest {

	private static final List<Intervalo> COMERCIAL = List.of(new Intervalo(540, 1080));

	private static final LocalDate NATAL = LocalDate.of(2026, 12, 25);

	/** Quarta, 23 de dezembro de 2026: a sexta seguinte é Natal. */
	private static Instant em(String dataEHora) {
		return LocalDateTime.parse(dataEHora).atZone(Datas.FUSO).toInstant();
	}

	private static Map<DayOfWeek, List<Intervalo>> semana(List<Intervalo> v) {
		Map<DayOfWeek, List<Intervalo>> s = new HashMap<>();
		IntStream.rangeClosed(1, 5).forEach(d -> s.put(DayOfWeek.of(d), v));
		return s;
	}

	private static HorarioDoSuporte horario(Instant fechadoAte, Instant abertoAte) {
		return new HorarioDoSuporte(true, semana(COMERCIAL), Map.of(), NATAL::equals, null, fechadoAte, null, abertoAte);
	}

	private final HorarioDoSuporte comum = horario(null, null);

	/** O que alguém mudou agora: fechou de uma hora a outra, ou abriu de uma hora a outra. */
	private static HorarioDoSuporte mudado(String fechou, String ateFechado, String abriu, String ateAberto) {
		return new HorarioDoSuporte(true, semana(COMERCIAL), Map.of(), NATAL::equals, fechou == null ? null : em(fechou), ateFechado == null ? null : em(ateFechado),
				abriu == null ? null : em(abriu), ateAberto == null ? null : em(ateAberto));
	}

	@Test
	void abreEFechaNaHoraMarcada() {
		assertThat(comum.aberto(em("2026-12-23T08:59:59"))).isFalse();
		assertThat(comum.aberto(em("2026-12-23T09:00"))).isTrue();
		assertThat(comum.aberto(em("2026-12-23T17:59:59"))).isTrue();
		assertThat(comum.aberto(em("2026-12-23T18:00"))).isFalse();
		assertThat(comum.fecha(em("2026-12-23T10:00"))).isEqualTo(em("2026-12-23T18:00"));
		assertThat(comum.fecha(em("2026-12-23T20:00"))).isNull();
	}

	@Test
	void voltaNoProximoDiaDeTrabalhoPulandoFeriadoEFimDeSemana() {
		assertThat(comum.volta(em("2026-12-23T08:00"))).isEqualTo(em("2026-12-23T09:00"));
		assertThat(comum.volta(em("2026-12-23T18:00"))).isEqualTo(em("2026-12-24T09:00"));
		assertThat(comum.volta(em("2026-12-24T19:00"))).isEqualTo(em("2026-12-28T09:00"));
		assertThat(comum.volta(em("2026-12-23T10:00"))).isNull();
	}

	@Test
	void oDiaDiferenteValeNoLugarDaSemanaEDoFeriado() {
		var h = new HorarioDoSuporte(true, semana(COMERCIAL), Map.of(LocalDate.of(2026, 12, 24), List.of(new Intervalo(540, 720)), NATAL,
				List.of(new Intervalo(600, 660)), LocalDate.of(2026, 12, 28), List.of()), NATAL::equals, null, null, null, null);
		assertThat(h.fecha(em("2026-12-24T10:00"))).isEqualTo(em("2026-12-24T12:00"));
		assertThat(h.volta(em("2026-12-24T13:00"))).isEqualTo(em("2026-12-25T10:00"));
		assertThat(h.volta(em("2026-12-25T12:00"))).isEqualTo(em("2026-12-29T09:00"));
	}

	@Test
	void fecharAgoraEFicarMaisUmPoucoValemPorCimaDoHorario() {
		var fechado = horario(em("2026-12-23T15:00"), null);
		assertThat(fechado.aberto(em("2026-12-23T14:00"))).isFalse();
		assertThat(fechado.volta(em("2026-12-23T14:00"))).isEqualTo(em("2026-12-23T15:00"));
		assertThat(fechado.aberto(em("2026-12-23T15:00"))).isTrue();
		var estendido = horario(null, em("2026-12-23T19:00"));
		assertThat(estendido.aberto(em("2026-12-23T18:30"))).isTrue();
		assertThat(estendido.fecha(em("2026-12-23T17:00"))).isEqualTo(em("2026-12-23T19:00"));
		assertThat(estendido.aberto(em("2026-12-23T19:00"))).isFalse();
		assertThat(estendido.volta(em("2026-12-23T19:00"))).isEqualTo(em("2026-12-24T09:00"));
	}

	@Test
	void abrirMaisCedoEmendaNoHorarioDoDia() {
		var h = mudado(null, null, "2026-12-23T08:20", "2026-12-23T09:20");
		assertThat(h.aberto(em("2026-12-23T08:19"))).isFalse();
		assertThat(h.aberto(em("2026-12-23T08:20"))).isTrue();
		assertThat(h.fecha(em("2026-12-23T08:30"))).as("a hora a mais acaba dentro do expediente").isEqualTo(em("2026-12-23T18:00"));
	}

	@Test
	void aHoraAMaisEAtendimentoEAQueFechouNao() {
		var aMais = mudado(null, null, "2026-12-23T18:00", "2026-12-23T19:00");
		assertThat(aMais.expediente(em("2026-12-23T17:50"), em("2026-12-24T09:05"))).isEqualTo(Duration.ofMinutes(75));
		var fechou = mudado("2026-12-23T15:00", "2026-12-24T00:00", null, null);
		assertThat(fechou.aberto(em("2026-12-23T14:59"))).isTrue();
		assertThat(fechou.fecha(em("2026-12-23T14:00"))).isEqualTo(em("2026-12-23T15:00"));
		assertThat(fechou.volta(em("2026-12-23T16:00"))).isEqualTo(em("2026-12-24T09:00"));
		assertThat(fechou.espera(em("2026-12-23T14:50"), em("2026-12-24T09:05"))).isEqualTo(Duration.ofMinutes(15));
	}

	@Test
	void oTempoDeEsperaPuloAsHorasFechadas() {
		assertThat(comum.depoisDe(Duration.ofMinutes(10), em("2026-12-23T10:00"))).isEqualTo(em("2026-12-23T10:10"));
		assertThat(comum.depoisDe(Duration.ofMinutes(10), em("2026-12-23T17:55"))).isEqualTo(em("2026-12-24T09:05"));
		assertThat(comum.depoisDe(Duration.ofMinutes(10), em("2026-12-24T17:55"))).as("depois do Natal e do fim de semana").isEqualTo(em("2026-12-28T09:05"));
	}

	@Test
	void diaENoiteNaoTemHoraDeFecharEAMadrugadaEmenda() {
		Map<DayOfWeek, List<Intervalo>> sempre = new HashMap<>();
		IntStream.rangeClosed(1, 7).forEach(d -> sempre.put(DayOfWeek.of(d), List.of(new Intervalo(0, 1440))));
		var h = new HorarioDoSuporte(true, sempre, Map.of(), d -> false, null, null, null, null);
		assertThat(h.aberto(em("2026-12-26T03:00"))).isTrue();
		assertThat(h.fecha(em("2026-12-26T03:00"))).isNull();
		var noite = new HorarioDoSuporte(true, Map.of(DayOfWeek.WEDNESDAY, List.of(new Intervalo(1080, 1440)), DayOfWeek.THURSDAY, List.of(new Intervalo(0, 120))),
				Map.of(), d -> false, null, null, null, null);
		assertThat(noite.fecha(em("2026-12-23T19:00"))).isEqualTo(em("2026-12-24T02:00"));
	}

	@Test
	void desligadoNaoAbreNemDizQuandoVolta() {
		var h = new HorarioDoSuporte(false, semana(COMERCIAL), Map.of(), d -> false, null, null, null, em("2026-12-23T23:00"));
		assertThat(h.aberto(em("2026-12-23T10:00"))).isFalse();
		assertThat(h.volta(em("2026-12-23T10:00"))).isNull();
	}

	@Test
	void semHorarioNenhumNaoPromete() {
		var h = new HorarioDoSuporte(true, Map.of(), Map.of(), d -> false, null, null, null, null);
		assertThat(h.volta(em("2026-12-23T10:00"))).isNull();
		assertThat(h.porExtenso()).isEmpty();
	}

	@Test
	void doisIntervalosQueSeEncostamSaoUmSoEOAlmocoNaoConta() {
		var colados = new HorarioDoSuporte(true, semana(List.of(new Intervalo(720, 1080), new Intervalo(540, 720))), Map.of(), d -> false, null, null, null, null);
		assertThat(colados.fecha(em("2026-12-23T10:00"))).isEqualTo(em("2026-12-23T18:00"));
		var almoco = new HorarioDoSuporte(true, semana(List.of(new Intervalo(540, 720), new Intervalo(780, 1080))), Map.of(), d -> false, null, null, null, null);
		assertThat(almoco.fecha(em("2026-12-23T10:00"))).isEqualTo(em("2026-12-23T12:00"));
		assertThat(almoco.volta(em("2026-12-23T12:30"))).isEqualTo(em("2026-12-23T13:00"));
		assertThat(almoco.expediente(em("2026-12-23T11:30"), em("2026-12-23T13:30"))).isEqualTo(Duration.ofHours(1));
	}

	@Test
	void aEsperaContaSoOExpediente() {
		assertThat(comum.espera(em("2026-12-23T17:50"), em("2026-12-24T09:05"))).isEqualTo(Duration.ofMinutes(15));
		assertThat(comum.espera(em("2026-12-24T17:00"), em("2026-12-28T10:00"))).isEqualTo(Duration.ofHours(2));
		assertThat(comum.espera(em("2026-12-23T10:00"), em("2026-12-23T10:04"))).isEqualTo(Duration.ofMinutes(4));
		assertThat(comum.espera(em("2026-12-23T22:00"), em("2026-12-23T22:10"))).as("respondido fora da hora").isEqualTo(Duration.ofMinutes(10));
	}

	@Test
	void dizOHorarioDaSemanaEQuandoVolta() {
		assertThat(comum.porExtenso()).containsExactly(new Linha("Segunda a sexta", junto("9h às 18h")));
		Map<DayOfWeek, List<Intervalo>> s = semana(List.of(new Intervalo(540, 720), new Intervalo(780, 1110)));
		s.put(DayOfWeek.SATURDAY, List.of(new Intervalo(540, 720)));
		s.put(DayOfWeek.MONDAY, COMERCIAL);
		assertThat(new HorarioDoSuporte(true, s, Map.of(), d -> false, null, null, null, null).porExtenso()).containsExactly(new Linha("Segunda", junto("9h às 18h")),
				new Linha("Terça a sexta", junto("9h às 12h e 13h às 18h30")), new Linha("Sábado", junto("9h às 12h")));
		Instant agora = em("2026-12-23T19:00");
		assertThat(HorarioDoSuporte.quando(em("2026-12-23T20:30"), agora)).isEqualTo(junto("hoje, às 20h30"));
		assertThat(HorarioDoSuporte.quando(em("2026-12-24T09:00"), agora)).isEqualTo(junto("amanhã, às 9h"));
		assertThat(HorarioDoSuporte.quando(em("2026-12-28T09:00"), agora)).isEqualTo(junto("na segunda, às 9h"));
		assertThat(HorarioDoSuporte.quando(em("2026-12-26T09:00"), agora)).isEqualTo(junto("no sábado, às 9h"));
		assertThat(HorarioDoSuporte.quando(em("2027-01-04T01:00"), agora)).isEqualTo(junto("em 4 de janeiro, à 1h"));
	}

	@Test
	void aMeiaNoiteEAUmaSaoNoSingular() {
		assertThat(HorarioDoSuporte.asHoras(1440)).isEqualTo(junto("à meia-noite"));
		assertThat(HorarioDoSuporte.asHoras(65)).isEqualTo(junto("à 1h05"));
		assertThat(HorarioDoSuporte.asHoras(120)).isEqualTo(junto("às 2h"));
		assertThat(HorarioDoSuporte.ateAs(em("2026-12-24T00:00"))).isEqualTo(junto("até a meia-noite"));
		assertThat(new HorarioDoSuporte(true, Map.of(DayOfWeek.SATURDAY, List.of(new Intervalo(540, 1440))), Map.of(), d -> false, null, null, null, null).porExtenso())
			.containsExactly(new Linha("Sábado", junto("9h à meia-noite")));
	}

	@Test
	void oLiderLeQueNosFeriadosEstaFechado() {
		assertThat(new HorarioDoSuporte(true, semana(COMERCIAL), Map.of(), DiaDoResumo::feriado, null, null, null, null).paraOLider())
			.containsExactly(new Linha("Segunda a sexta", junto("9h às 18h")), new Linha("Feriados", "fechado"));
		assertThat(new HorarioDoSuporte(true, semana(COMERCIAL), Map.of(), d -> false, null, null, null, null).paraOLider())
			.as("quem atende nos feriados").containsExactly(new Linha("Segunda a sexta", junto("9h às 18h")));
		assertThat(new HorarioDoSuporte(true, Map.of(), Map.of(), DiaDoResumo::feriado, null, null, null, null).paraOLider()).as("nenhum dia na semana").isEmpty();
	}

	@Test
	void doisDiasSeguidosLevamE() {
		Map<DayOfWeek, List<Intervalo>> s = Map.of(DayOfWeek.SATURDAY, COMERCIAL, DayOfWeek.SUNDAY, COMERCIAL);
		assertThat(new HorarioDoSuporte(true, s, Map.of(), d -> false, null, null, null, null).porExtenso()).containsExactly(new Linha("Sábado e domingo", junto("9h às 18h")));
	}

}
