package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.portal.ContasDosPontos.Lancamento;
import br.com.diagnosticolider.portal.ContasDosPontos.Tipo;
import br.com.diagnosticolider.portal.RankingDoPortal.Colocado;
import br.com.diagnosticolider.portal.RankingDoPortal.Ranking;

/** O ranking do mês: só o Top 10 e a própria posição, o nome só de quem escolheu e nada com a empresa desligada. */
class RankingDoPortalTest {

	/** Sábado, 12 de dezembro de 2026, 12h em Brasília. */
	private static final Instant AGORA = Instant.parse("2026-12-12T15:00:00Z");

	private static final String EMAIL = "simone@exemplo.test";

	private final PontosDoLider pontosDoLider = mock(PontosDoLider.class);

	private final PontoPortalRepository pontos = mock(PontoPortalRepository.class);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final DiagnosticoRepository diagnosticos = mock(DiagnosticoRepository.class);

	private final CertificadosDoPortal certificados = mock(CertificadosDoPortal.class);

	/** O saldo vem da Store (os créditos de sempre, sem trocas). */
	private final SaldoDeCreditos saldo = conta -> 42;

	private final br.com.diagnosticolider.empresa.EmpresaRepository empresas = mock(br.com.diagnosticolider.empresa.EmpresaRepository.class);

	private final RankingDoPortal ranking = new RankingDoPortal(pontosDoLider, pontos, contas, diagnosticos, certificados, saldo,
			empresas, Clock.fixed(AGORA, ZoneOffset.UTC));

	@BeforeEach
	void preparar() {
		when(pontosDoLider.conferir(7L)).thenReturn(Optional.of(new PontosDoLider.Conferencia(List.of(), Map.of(), Map.of())));
		when(pontos.findByContaIdOrderByGanhoEmAscIdAsc(7L)).thenReturn(List.of(
				ponto(Tipo.CERTIFICADO, "conversas", 150, "2026-11-20T13:00:00Z"),
				ponto(Tipo.AULA, "feedback/a1", 10, "2026-12-02T13:00:00Z"),
				ponto(Tipo.CONTEUDO, "delegar", 200, "2026-12-03T15:00:00Z"),
				ponto(Tipo.AVALIACAO, "feedback:1", 60, "2026-12-07T13:00:00Z")));
		ContaPortal conta = mock(ContaPortal.class);
		when(conta.isNomeNoRanking()).thenReturn(false);
		when(contas.findById(7L)).thenReturn(Optional.of(conta));
		when(certificados.daPessoa(any())).thenReturn(new CertificadosDoPortal.DaPessoa("Simone Cardoso", List.of(), List.of()));
	}

	@Test
	void mostraSóOTop10APropriaPosiçãoEONomeDeQuemEscolheuMostrar() {
		semEmpresa();
		List<Object[]> linhas = new ArrayList<>();
		for (int i = 0; i < 11; i++) {
			// de 1.300 a 300 pontos; só o primeiro mostra o nome
			linhas.add(new Object[] { 100L + i, i == 0 ? "Mariana Souza Lima" : "Outro Líder " + i, i == 0, 1_300L - 100L * i, AGORA });
		}
		linhas.add(new Object[] { 7L, "Simone Cardoso", false, 270L, AGORA });
		when(pontos.colocados(Instant.parse("2026-12-01T03:00:00Z"), Instant.parse("2027-01-01T03:00:00Z"), 0L)).thenReturn(linhas);

		Ranking r = ranking.doLider(pessoa(true));

		assertThat(r.grupo()).isEqualTo("sem-empresa");
		assertThat(r.nomeDoGrupo()).isEqualTo("Líderes sem empresa");
		assertThat(r.ligado()).isTrue();
		assertThat(r.mes()).isEqualTo("dezembro");
		assertThat(r.mesCurto()).isEqualTo("dez");
		assertThat(r.hoje()).isEqualTo(12);
		assertThat(r.diasNoMes()).isEqualTo(31);
		assertThat(r.participantes()).isEqualTo(12);
		assertThat(r.top()).hasSize(10)
			.extracting(Colocado::posicao, Colocado::nome, Colocado::pontos, Colocado::voce)
			.startsWith(tuple(1, "Mariana L.", 1_300, false), tuple(2, null, 1_200, false));
		assertThat(r.top()).noneMatch(Colocado::voce);
		assertThat(r.voce()).isEqualTo(new RankingDoPortal.Voce(12, 270));
		assertThat(r.corte()).isEqualTo(400);
		// para passar quem está em 11º (300) precisa de 35 (o menor passo é uma aula, 5): no empate, fica na frente quem chegou antes
		assertThat(r.proximo()).isEqualTo(new RankingDoPortal.Proximo(11, 35));
		assertThat(r.lancamentos()).extracting(RankingDoPortal.Lancamento::dia, RankingDoPortal.Lancamento::tipo,
				RankingDoPortal.Lancamento::pontos)
			.containsExactly(tuple(2, "aula", 10), tuple(3, "conteudo", 200), tuple(7, "avaliacao", 60));
		assertThat(r.acumulado()).containsExactly(0, 10, 210, 210, 210, 210, 270, 270, 270, 270, 270, 270);
		// os créditos somam todos os meses: (150 + 270) / 10
		assertThat(r.creditos()).isEqualTo(new RankingDoPortal.Creditos(42, 27));
		assertThat(r.oportunidades()).extracting(RankingDoPortal.Oportunidade::tipo, RankingDoPortal.Oportunidade::detalhe,
				RankingDoPortal.Oportunidade::pontos)
			.containsExactly(tuple("conteudo", "Do começo ao fim, com todas as aulas.", 100));
		assertThat(r.regras().certificado()).isEqualTo(150);
		assertThat(r.regras().pontosPorCredito()).isEqualTo(10);
	}

	@Test
	void comORankingDaEmpresaDesligadoOLíderVêSóOsPróprosPontosECréditos() {
		Empresa vale = mock(Empresa.class);
		when(vale.getId()).thenReturn(5L);
		when(vale.getNome()).thenReturn("Vale Norte");
		when(vale.isRankingLigado()).thenReturn(false);
		Diagnostico d = mock(Diagnostico.class);
		when(d.getEmpresa()).thenReturn(vale);
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of(d));

		Ranking r = ranking.doLider(pessoa(true));

		assertThat(r.grupo()).isEqualTo("empresa");
		assertThat(r.nomeDoGrupo()).isEqualTo("Vale Norte");
		assertThat(r.ligado()).isFalse();
		assertThat(r.participantes()).isNull();
		assertThat(r.top()).isEmpty();
		assertThat(r.voce()).isEqualTo(new RankingDoPortal.Voce(null, 270));
		assertThat(r.corte()).isNull();
		assertThat(r.proximo()).isNull();
		assertThat(r.creditos()).isEqualTo(new RankingDoPortal.Creditos(42, 27));
		verify(pontos, never()).colocados(any(), any(), anyLong());
	}

	@Test
	void aEquipeVêORankingDaEmpresaQueEscolheuVerNoPortal() {
		semEmpresa();
		Empresa horizonte = mock(Empresa.class);
		when(horizonte.getId()).thenReturn(5L);
		when(horizonte.getNome()).thenReturn("Construtora Horizonte");
		when(horizonte.isRankingLigado()).thenReturn(true);
		when(empresas.findById(5L)).thenReturn(Optional.of(horizonte));
		List<Object[]> linhas = new ArrayList<>();
		linhas.add(new Object[] { 100L, "Juliana Rocha", true, 300L, AGORA });
		when(pontos.colocados(any(), any(), eq(5L))).thenReturn(linhas);

		Ranking r = ranking.doLider(equipeVendo(new PortalService.Visao(5L, "Construtora Horizonte")));

		assertThat(r.grupo()).isEqualTo("empresa");
		assertThat(r.nomeDoGrupo()).isEqualTo("Construtora Horizonte");
		assertThat(r.top()).extracting(Colocado::nome).containsExactly("Juliana R.");
		// A equipe não entra na lista: os pontos dela continuam dela.
		assertThat(r.voce()).isEqualTo(new RankingDoPortal.Voce(null, 270));

		// Os líderes sem empresa (mesmo que o diagnóstico da pessoa seja de uma empresa).
		assertThat(ranking.doLider(equipeVendo(new PortalService.Visao(null, null))).grupo()).isEqualTo("sem-empresa");
	}

	@Test
	void quemNãoFezODiagnósticoNãoTemRanking() {
		assertThatThrownBy(() -> ranking.doLider(pessoa(false))).isInstanceOf(RegraNegocioException.class);
		verify(pontosDoLider, never()).conferir(7L);
	}

	@Test
	void oNomeNoTop10ÉOPrimeiroNomeEAInicialDoÚltimo() {
		assertThat(RankingDoPortal.nomeCurto("Clara Martins Souza")).isEqualTo("Clara S.");
		assertThat(RankingDoPortal.nomeCurto("  Ana  ")).isEqualTo("Ana");
		assertThat(RankingDoPortal.nomeCurto("ana de ávila")).isEqualTo("ana Á.");
		assertThat(RankingDoPortal.nomeCurto(" ")).isEqualTo("Líder");
	}

	private void semEmpresa() {
		Diagnostico d = mock(Diagnostico.class);
		when(d.getEmpresa()).thenReturn(null);
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of(d));
	}

	private static PontoPortal ponto(Tipo tipo, String referencia, int pontos, String em) {
		return new PontoPortal(7L, new Lancamento(tipo, referencia, pontos, Instant.parse(em), "Título", null, null, null), AGORA);
	}

	/** Da equipe do painel (sem diagnóstico), vendo a empresa escolhida. */
	private static PortalService.Pessoa equipeVendo(PortalService.Visao visao) {
		return new PortalService.Pessoa(7L, EMAIL, "Ana da Equipe", false, false, true, null, null, null, null, List.of(), null,
				false, null, visao);
	}

	private static PortalService.Pessoa pessoa(boolean lider) {
		return new PortalService.Pessoa(7L, EMAIL, "Simone Cardoso", lider, false, false, "PLATO", "Platô", "Visibilidade",
				"VISIBILIDADE", List.of(), null, false, null, null);
	}

}
