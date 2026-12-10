package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import br.com.diagnosticolider.portal.UsoNoPortal.Aparelho;
import br.com.diagnosticolider.portal.UsoNoPortal.UsoDaConta;
import tools.jackson.databind.json.JsonMapper;

/** Os avisos do player: o tempo assistido por hora, conteúdo e aula e as visitas ao portal. */
class UsoNoPortalTest {

	private static final Instant AGORA = Instant.parse("2026-12-05T14:37:10Z");

	private static final Instant ESTA_HORA = Instant.parse("2026-12-05T14:00:00Z");

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final EstadoPortalRepository estados = mock(EstadoPortalRepository.class);

	private final UsoPortalRepository usos = mock(UsoPortalRepository.class);

	private final VisitaPortalRepository visitas = mock(VisitaPortalRepository.class);

	private final UsoNoPortal uso = new UsoNoPortal(contas, estados, usos, visitas,
			new AtividadeNoPortal(contas, estados, JsonMapper.builder().build()), Clock.fixed(AGORA, ZoneOffset.UTC));

	@Test
	void oTempoAssistidoSomaNaHoraEEstendeAVisitaAberta() {
		VisitaPortal aberta = new VisitaPortal(7L, AGORA.minusSeconds(600), Aparelho.CELULAR, 0);
		when(visitas.findFirstByContaIdAndFimGreaterThanEqualOrderByFimDesc(7L, AGORA.minus(UsoNoPortal.PAUSA_DA_VISITA)))
			.thenReturn(Optional.of(aberta));

		uso.registrar(7L, "conversas-dificeis", "a12", 30, Aparelho.CELULAR);

		verify(usos).somar(7L, ESTA_HORA, "conversas-dificeis", "a12", "CELULAR", 30);
		assertThat(aberta.getFim()).isEqualTo(AGORA);
		assertThat(aberta.getSegundos()).isEqualTo(30);
		verify(visitas, never()).save(any());
	}

	@Test
	void semConteudoSoMarcaPresencaEDepoisDaPausaComecaOutraVisita() {
		when(visitas.findFirstByContaIdAndFimGreaterThanEqualOrderByFimDesc(any(), any())).thenReturn(Optional.empty());

		uso.registrar(7L, null, null, 45, null);

		verify(usos, never()).somar(any(), any(), anyString(), anyString(), anyString(), anyInt());
		ArgumentCaptor<VisitaPortal> nova = ArgumentCaptor.forClass(VisitaPortal.class);
		verify(visitas).save(nova.capture());
		assertThat(nova.getValue().getContaId()).isEqualTo(7L);
		assertThat(nova.getValue().getInicio()).isEqualTo(AGORA);
		assertThat(nova.getValue().getFim()).isEqualTo(AGORA);
		assertThat(nova.getValue().getAparelho()).isEqualTo(Aparelho.COMPUTADOR);
		assertThat(nova.getValue().getSegundos()).isZero();
	}

	@Test
	void umAvisoNaoTrazMaisQueOLimiteNemTempoNegativo() {
		when(visitas.findFirstByContaIdAndFimGreaterThanEqualOrderByFimDesc(any(), any())).thenReturn(Optional.empty());

		uso.registrar(7L, "visibilidade", null, 600, Aparelho.COMPUTADOR);
		uso.registrar(7L, "visibilidade", null, -5, Aparelho.COMPUTADOR);

		// o portal de antes não mandava a aula: o tempo vai para a aula vazia
		verify(usos).somar(7L, ESTA_HORA, "visibilidade", "", "COMPUTADOR", UsoNoPortal.MAXIMO_POR_AVISO);
		verify(usos, never()).somar(any(), any(), anyString(), anyString(), anyString(), org.mockito.ArgumentMatchers.eq(0));
	}

	@Test
	void oUsoDasContasAtivasVemPeloEmailComOQueOPortalGuarda() {
		ContaPortal ativa = conta(1L, "ana@valenorte.example", true);
		ContaPortal desativada = conta(2L, "bia@valenorte.example", false);
		when(contas.findByEmailIn(any())).thenReturn(List.of(ativa, desativada));
		when(estados.findAllById(List.of(1L))).thenReturn(List.of(new EstadoPortal(1L, """
				{"avaliacoes":{"visibilidade":"amei"},"progresso":{"visibilidade":{"aula":"a2","segundos":10,"duracao":60,"quando":1}}}
				""", AGORA)));
		when(usos.totais(List.of(1L))).thenReturn(List.<Object[]>of(new Object[] { 1L, 5_400L }));
		UsoPortal hora = mock(UsoPortal.class);
		when(hora.getContaId()).thenReturn(1L);
		when(hora.getHora()).thenReturn(ESTA_HORA);
		when(hora.getConteudo()).thenReturn("visibilidade");
		when(hora.getAparelho()).thenReturn(Aparelho.CELULAR);
		when(hora.getSegundos()).thenReturn(900);
		Instant desde = AGORA.minusSeconds(86_400);
		when(usos.dasContasDesde(List.of(1L), desde)).thenReturn(List.of(hora));
		when(visitas.findByContaIdInAndFimGreaterThanEqual(List.of(1L), desde))
			.thenReturn(List.of(new VisitaPortal(1L, AGORA, Aparelho.CELULAR, 900)));

		var resultado = uso.dosEmails(List.of(" Ana@ValeNorte.example ", "bia@valenorte.example", "sem-conta@valenorte.example"),
				desde);

		assertThat(resultado).containsOnlyKeys("ana@valenorte.example");
		UsoDaConta ana = resultado.get("ana@valenorte.example");
		assertThat(ana.segundosNoTotal()).isEqualTo(5_400L);
		assertThat(ana.horas()).containsExactly(new UsoNoPortal.Hora(ESTA_HORA, "visibilidade", Aparelho.CELULAR, 900));
		assertThat(ana.visitas()).containsExactly(new UsoNoPortal.Visita(AGORA.minusSeconds(900), AGORA, Aparelho.CELULAR, 900));
		assertThat(ana.estado().avaliacoes()).containsEntry("visibilidade", "amei");
		assertThat(ana.estado().progresso().get("visibilidade").aula()).isEqualTo("a2");
	}

	@Test
	void asAulasDaMesmaHoraConteudoEAparelhoViramUmaHoraSo() {
		ContaPortal ana = conta(1L, "ana@valenorte.example", true);
		when(contas.findByEmailIn(any())).thenReturn(List.of(ana));
		when(usos.totais(List.of(1L))).thenReturn(List.<Object[]>of(new Object[] { 1L, 900L }));
		Instant desde = AGORA.minusSeconds(86_400);
		List<UsoPortal> horas = List.of(hora("a1", 600), hora("a2", 300), hora("", 3_000));
		when(usos.dasContasDesde(List.of(1L), desde)).thenReturn(horas);

		UsoDaConta usoDaAna = uso.dosEmails(List.of("ana@valenorte.example"), desde).get("ana@valenorte.example");

		// a hora nunca passa de 3600 segundos
		assertThat(usoDaAna.horas()).containsExactly(new UsoNoPortal.Hora(ESTA_HORA, "visibilidade", Aparelho.CELULAR, 3_600));
	}

	@Test
	void oTempoNumConteudoVemAulaAAulaDesdeSempreSoDeContasAtivas() {
		List<ContaPortal> lista = List.of(conta(1L, "ana@valenorte.example", true), conta(2L, "bia@valenorte.example", false));
		when(contas.findByEmailIn(any())).thenReturn(lista);
		Instant antes = Instant.parse("2025-03-02T10:00:00Z");
		when(usos.noConteudo(java.util.Set.of(1L), "visibilidade")).thenReturn(List.of(new Object[] { 1L, "", antes, antes, 1_200L },
				new Object[] { 1L, "a2", ESTA_HORA.minusSeconds(7_200), ESTA_HORA, 300L }));

		var resultado = uso.noConteudo(List.of(" Ana@ValeNorte.example", "bia@valenorte.example"), "visibilidade");

		assertThat(resultado).containsOnlyKeys("ana@valenorte.example");
		UsoNoPortal.UsoNoConteudo ana = resultado.get("ana@valenorte.example");
		assertThat(ana.comecou()).isEqualTo(antes);
		assertThat(ana.ultimaVez()).isEqualTo(ESTA_HORA);
		assertThat(ana.segundos()).isEqualTo(1_500L);
		assertThat(ana.aulas()).containsEntry("", 1_200L).containsEntry("a2", 300L).hasSize(2);
		assertThat(uso.noConteudo(List.of(" "), "visibilidade")).isEmpty();
	}

	private UsoPortal hora(String aula, int segundos) {
		UsoPortal u = mock(UsoPortal.class);
		when(u.getContaId()).thenReturn(1L);
		when(u.getHora()).thenReturn(ESTA_HORA);
		when(u.getConteudo()).thenReturn("visibilidade");
		when(u.getAula()).thenReturn(aula);
		when(u.getAparelho()).thenReturn(Aparelho.CELULAR);
		when(u.getSegundos()).thenReturn(segundos);
		return u;
	}

	@Test
	void semNenhumaContaNaoConsultaOUso() {
		assertThat(uso.dosEmails(List.of(" "), AGORA)).isEmpty();
		verify(usos, never()).totais(any());
	}

	private static ContaPortal conta(Long id, String email, boolean ativa) {
		ContaPortal conta = mock(ContaPortal.class);
		when(conta.getId()).thenReturn(id);
		when(conta.getEmail()).thenReturn(email);
		when(conta.isAtiva()).thenReturn(ativa);
		when(conta.getCriadaEm()).thenReturn(AGORA.minusSeconds(86_400 * 30L));
		when(conta.getUltimoAcesso()).thenReturn(AGORA);
		return conta;
	}

}
