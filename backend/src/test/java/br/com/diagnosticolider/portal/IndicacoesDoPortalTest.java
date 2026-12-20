package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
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

/** As indicações de conteúdos do gestor, que o líder vê no topo da home do portal. */
class IndicacoesDoPortalTest {

	private static final Instant AGORA = Instant.parse("2026-12-05T14:00:00Z");

	private final IndicacaoPortalRepository repositorio = mock(IndicacaoPortalRepository.class);

	private final IndicacoesDoPortal indicacoes = new IndicacoesDoPortal(repositorio, Clock.fixed(AGORA, ZoneOffset.UTC));

	@Test
	void indicaPeloEmailComoAContaGuardaSemRepetir() {
		when(repositorio.findByEmpresaIdAndEmailAndConteudo(any(), any(), any())).thenReturn(Optional.empty());

		indicacoes.indicar(3L, List.of(" Ana@ValeNorte.example", "ana@valenorte.example", " "), "visibilidade",
				"gestor@valenorte.example");

		ArgumentCaptor<IndicacaoPortal> nova = ArgumentCaptor.forClass(IndicacaoPortal.class);
		verify(repositorio).save(nova.capture());
		assertThat(nova.getValue().getEmail()).isEqualTo("ana@valenorte.example");
		assertThat(nova.getValue().getConteudo()).isEqualTo("visibilidade");
		assertThat(nova.getValue().getIndicadaEm()).isEqualTo(AGORA);
	}

	@Test
	void indicarDeNovoTrazAIndicacaoParaAFrente() {
		IndicacaoPortal antiga = new IndicacaoPortal(3L, "ana@valenorte.example", "visibilidade", "rh@valenorte.example",
				AGORA.minusSeconds(86_400 * 10L));
		when(repositorio.findByEmpresaIdAndEmailAndConteudo(3L, "ana@valenorte.example", "visibilidade"))
			.thenReturn(Optional.of(antiga));

		indicacoes.indicar(3L, List.of("ana@valenorte.example"), "visibilidade", "gestor@valenorte.example");

		assertThat(antiga.getIndicadaEm()).isEqualTo(AGORA);
		verify(repositorio, never()).save(any());
	}

	@Test
	void oLiderVeCadaConteudoUmaVezOMaisRecentePrimeiro() {
		when(repositorio.findByEmailOrderByIndicadaEmDesc("ana@valenorte.example")).thenReturn(List.of(
				new IndicacaoPortal(3L, "ana@valenorte.example", "conversas", "g", AGORA),
				new IndicacaoPortal(4L, "ana@valenorte.example", "visibilidade", "g", AGORA.minusSeconds(60)),
				new IndicacaoPortal(5L, "ana@valenorte.example", "conversas", "g", AGORA.minusSeconds(120))));

		assertThat(indicacoes.conteudosDoEmail(" ANA@valenorte.example ")).containsExactly("conversas", "visibilidade");
		assertThat(indicacoes.conteudosDoEmail(" ")).isEmpty();
	}

	@Test
	void oPainelIndicaAosLideresSemEmpresaComAEmpresaNula() {
		when(repositorio.findByEmpresaIdIsNullAndEmailAndConteudo(any(), any())).thenReturn(Optional.empty());

		indicacoes.indicar(IndicacoesDoPortal.SEM_EMPRESA, List.of(" Rita@Exemplo.example"), "visibilidade", "equipe@exemplo.example");

		ArgumentCaptor<IndicacaoPortal> nova = ArgumentCaptor.forClass(IndicacaoPortal.class);
		verify(repositorio).save(nova.capture());
		assertThat(nova.getValue().getEmpresaId()).isNull();
		assertThat(nova.getValue().getEmail()).isEqualTo("rita@exemplo.example");
		verify(repositorio, never()).findByEmpresaIdAndEmailAndConteudo(any(), any(), any());
	}

	@Test
	void osLideresSemEmpresaLeemETiramSoAsIndicacoesSemEmpresa() {
		when(repositorio.findByEmpresaIdIsNull()).thenReturn(List.of(
				new IndicacaoPortal(null, "rita@exemplo.example", "conversas", "equipe@exemplo.example", AGORA)));

		assertThat(indicacoes.daEmpresa(IndicacoesDoPortal.SEM_EMPRESA)).extracting(IndicacoesDoPortal.Indicada::conteudo)
			.containsExactly("conversas");
		indicacoes.tirar(IndicacoesDoPortal.SEM_EMPRESA, " Rita@exemplo.example", "conversas");

		verify(repositorio).deleteByEmpresaIdIsNullAndEmailAndConteudo("rita@exemplo.example", "conversas");
		verify(repositorio, never()).findByEmpresaId(any());
		verify(repositorio, never()).deleteByEmpresaIdAndEmailAndConteudo(any(), any(), any());
	}

}
