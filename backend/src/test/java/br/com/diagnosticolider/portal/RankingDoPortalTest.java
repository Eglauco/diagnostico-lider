package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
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
import br.com.diagnosticolider.portal.ContasDosPontos.AulaConcluida;
import br.com.diagnosticolider.portal.ContasDosPontos.AulaDoCatalogo;
import br.com.diagnosticolider.portal.ContasDosPontos.ConteudoDoCatalogo;
import br.com.diagnosticolider.portal.ContasDosPontos.Lancamento;
import br.com.diagnosticolider.portal.ContasDosPontos.Tipo;
import br.com.diagnosticolider.portal.RankingDoPortal.Colocado;
import br.com.diagnosticolider.portal.RankingDoPortal.Ranking;

/**
 * O ranking do mês e o do ano, um só para todos: só o Top 10 e a própria posição; o nome com o perfil da comunidade, ou
 * só as iniciais para quem desligou.
 */
class RankingDoPortalTest {

	/** Sábado, 12 de dezembro de 2026, 12h em Brasília. */
	private static final Instant AGORA = Instant.parse("2026-12-12T15:00:00Z");

	private static final String EMAIL = "simone@exemplo.test";

	private final PontosDoLider pontosDoLider = mock(PontosDoLider.class);

	private final PontoPortalRepository pontos = mock(PontoPortalRepository.class);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CertificadosDoPortal certificados = mock(CertificadosDoPortal.class);

	private final RankingDoPortal ranking = new RankingDoPortal(pontosDoLider, pontos, contas, certificados,
			Clock.fixed(AGORA, ZoneOffset.UTC));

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
		List<Object[]> linhas = new ArrayList<>();
		for (int i = 0; i < 11; i++) {
			// de 1.300 a 300 pontos; só o primeiro e o segundo mostram o nome
			linhas.add(linha(100L + i, i == 0 ? "Mariana Souza Lima" : i == 1 ? "Rafael Nunes" : "Outro Líder " + i, i <= 1,
					1_300L - 100L * i));
		}
		linhas.add(linha(7L, "Simone Cardoso", false, 270L));
		when(pontos.colocados(Instant.parse("2026-12-01T03:00:00Z"), Instant.parse("2027-01-01T03:00:00Z"), false)).thenReturn(linhas);

		Ranking r = ranking.doLider(pessoa(true));

		assertThat(r.mes()).isEqualTo("dezembro");
		assertThat(r.mesCurto()).isEqualTo("dez");
		assertThat(r.hoje()).isEqualTo(12);
		assertThat(r.diasNoMes()).isEqualTo(31);
		assertThat(r.participantes()).isEqualTo(12);
		// Ninguém aparece com a empresa (o portal não mostra de onde o líder veio); quem desligou o nome, só as iniciais.
		assertThat(r.top()).hasSize(10)
			.extracting(Colocado::posicao, Colocado::nome, Colocado::comNome, Colocado::pontos, Colocado::voce)
			.startsWith(tuple(1, "Mariana L.", true, 1_300, false), tuple(2, "Rafael N.", true, 1_200, false),
					tuple(3, "O. 2.", false, 1_100, false));
		assertThat(r.top()).noneMatch(Colocado::voce);
		assertThat(r.voce()).isEqualTo(new RankingDoPortal.Voce(12, 270));
		assertThat(r.corte()).isEqualTo(400);
		// para passar quem está em 11º (300) precisa de 35 (o menor passo é uma aula, 5): no empate, fica na frente quem chegou antes
		assertThat(r.proximo()).isEqualTo(new RankingDoPortal.Proximo(11, 35));
		assertThat(r.lancamentos()).extracting(RankingDoPortal.Lancamento::dia, RankingDoPortal.Lancamento::tipo,
				RankingDoPortal.Lancamento::pontos)
			.containsExactly(tuple(2, "aula", 10), tuple(3, "conteudo", 200), tuple(7, "avaliacao", 60));
		assertThat(r.acumulado()).containsExactly(0, 10, 210, 210, 210, 210, 270, 270, 270, 270, 270, 270);
		assertThat(r.oportunidades()).extracting(RankingDoPortal.Oportunidade::tipo, RankingDoPortal.Oportunidade::detalhe,
				RankingDoPortal.Oportunidade::pontos)
			.containsExactly(tuple("conteudo", "Do começo ao fim, com todas as aulas.", 100));
		assertThat(r.regras().certificado()).isEqualTo(150);
		assertThat(r.regras().pontosPorCredito()).isEqualTo(10);
	}

	@Test
	void sóSugereTerminarOQueEstáNoAr() {
		var aulas = List.of(new AulaDoCatalogo("a1", "Primeira", 600), new AulaDoCatalogo("a2", "Segunda", 600));
		// O que saiu do ar está mais perto de acabar, mas ninguém consegue terminar.
		var fora = new ConteudoDoCatalogo("fora", "Saiu do portal", false, aulas);
		var noAr = new ConteudoDoCatalogo("no-ar", "Conversas difíceis", true,
				List.of(aulas.get(0), aulas.get(1), new AulaDoCatalogo("a3", "Terceira", 600)));
		var parou = new AtividadeNoPortal.Progresso("a1", 600.0, 600.0, AGORA.toEpochMilli(), null, null);
		when(pontosDoLider.conferir(7L)).thenReturn(Optional.of(new PontosDoLider.Conferencia(
				List.of(new AulaConcluida("fora", aulas.get(0), 1, 2, AGORA), new AulaConcluida("no-ar", aulas.get(0), 1, 3, AGORA)),
				Map.of("fora", fora, "no-ar", noAr), Map.of("fora", parou, "no-ar", parou))));

		assertThat(ranking.doLider(pessoa(true)).oportunidades()).extracting(RankingDoPortal.Oportunidade::titulo)
			.contains("Terminar Conversas difíceis")
			.doesNotContain("Terminar Saiu do portal");
	}

	@Test
	void oRankingÉUmSóParaTodos() {
		List<Object[]> linhas = new ArrayList<>();
		linhas.add(linha(100L, "Juliana Rocha", true, 300L));
		linhas.add(linha(7L, "Simone Cardoso", false, 270L));
		when(pontos.colocados(any(), any(), eq(false))).thenReturn(linhas);

		Ranking r = ranking.doLider(pessoa(true));

		assertThat(r.participantes()).isEqualTo(2);
		assertThat(r.top()).extracting(Colocado::nome, Colocado::voce).containsExactly(tuple("Juliana R.", false), tuple("S. C.", true));
		assertThat(r.voce()).isEqualTo(new RankingDoPortal.Voce(2, 270));
		verify(pontos).colocados(Instant.parse("2026-12-01T03:00:00Z"), Instant.parse("2027-01-01T03:00:00Z"), false);
	}

	@Test
	void aEquipeVêORankingDeTodosSemEntrarNele() {
		List<Object[]> linhas = new ArrayList<>();
		linhas.add(linha(100L, "Juliana Rocha", true, 300L));
		when(pontos.colocados(any(), any(), eq(false))).thenReturn(linhas);

		Ranking r = ranking.doLider(equipe());

		assertThat(r.top()).extracting(Colocado::nome).containsExactly("Juliana R.");
		// A equipe não entra na lista: os pontos dela continuam dela.
		assertThat(r.voce()).isEqualTo(new RankingDoPortal.Voce(null, 270));
	}

	@Test
	void oNomeLevaAoPerfilDaComunidadeEAsIniciaisNão() {
		List<Object[]> linhas = new ArrayList<>();
		linhas.add(linhaComPerfil(100L, "Juliana Rocha", true, 300L, "juliana-rocha-1a2b", "f0t0"));
		linhas.add(linhaComPerfil(101L, "Rafael Nunes", true, 290L, null, "f0t1"));
		linhas.add(linhaComPerfil(102L, "Bruno Prado", false, 280L, "bruno-prado-9z8y", "f0t2"));
		when(pontos.colocados(any(), any(), eq(false))).thenReturn(linhas);

		Ranking r = ranking.doLider(pessoa(true));

		// O perfil só aparece com o nome ligado e um perfil que os outros veem; a foto, só com o perfil.
		assertThat(r.top()).extracting(Colocado::nome, Colocado::perfil, Colocado::foto)
			.containsExactly(tuple("Juliana R.", "juliana-rocha-1a2b", "/api/portal/comunidade/lideres/juliana-rocha-1a2b/foto/f0t0/128.jpg"),
					tuple("Rafael N.", null, null), tuple("B. P.", null, null));
	}

	@Test
	void oRankingDoAnoSomaDe1ºDeJaneiroAté31DeDezembro() {
		List<Object[]> doMes = new ArrayList<>();
		doMes.add(linhaComPerfil(7L, "Simone Cardoso", true, 270L, null, null));
		List<Object[]> doAno = new ArrayList<>();
		doAno.add(linhaComPerfil(100L, "Juliana Rocha", true, 900L, null, null));
		doAno.add(linhaComPerfil(7L, "Simone Cardoso", true, 420L, null, null));
		doAno.add(linhaComPerfil(101L, "Rafael Nunes", true, 400L, null, null));
		when(pontos.colocados(Instant.parse("2026-12-01T03:00:00Z"), Instant.parse("2027-01-01T03:00:00Z"), false)).thenReturn(doMes);
		when(pontos.colocados(Instant.parse("2026-01-01T03:00:00Z"), Instant.parse("2027-01-01T03:00:00Z"), false)).thenReturn(doAno);

		Ranking r = ranking.doLider(pessoa(true));

		assertThat(r.voce()).isEqualTo(new RankingDoPortal.Voce(1, 270));
		// No ano entram os pontos de novembro (150) e os de dezembro (270).
		assertThat(r.anual().ano()).isEqualTo(2026);
		assertThat(r.anual().participantes()).isEqualTo(3);
		assertThat(r.anual().top()).extracting(Colocado::posicao, Colocado::nome, Colocado::voce)
			.containsExactly(tuple(1, "Juliana R.", false), tuple(2, "Simone C.", true), tuple(3, "Rafael N.", false));
		assertThat(r.anual().voce()).isEqualTo(new RankingDoPortal.Voce(2, 420));
		assertThat(r.anual().corte()).isNull();
		assertThat(r.anual().proximo()).isEqualTo(new RankingDoPortal.Proximo(1, 485));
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

	@Test
	void quemDesligaONomeApareceSóComAsIniciais() {
		assertThat(RankingDoPortal.iniciais("Clara Martins Souza")).isEqualTo("C. S.");
		assertThat(RankingDoPortal.iniciais("  Ana  ")).isEqualTo("A.");
		assertThat(RankingDoPortal.iniciais("ana de ávila")).isEqualTo("A. Á.");
		assertThat(RankingDoPortal.iniciais(" ")).isEqualTo("Líder");
	}

	private static PontoPortal ponto(Tipo tipo, String referencia, int pontos, String em) {
		return new PontoPortal(7L, new Lancamento(tipo, referencia, pontos, Instant.parse(em), "Título", null, null, null), AGORA);
	}

	/**
	 * Uma linha do ranking: conta, nome, mostra o nome, pontos, chegou, e-mail, empresa e nome da empresa (só para o
	 * painel), o perfil na comunidade e a foto.
	 */
	private static Object[] linha(long conta, String nome, boolean mostraNome, long pontos) {
		return new Object[] { conta, nome, mostraNome, pontos, AGORA, conta + "@exemplo.test", null, null };
	}

	private static Object[] linhaComPerfil(long conta, String nome, boolean mostraNome, long pontos, String perfil, String foto) {
		return new Object[] { conta, nome, mostraNome, pontos, AGORA, conta + "@exemplo.test", perfil, foto };
	}

	/** Da equipe do painel (sem diagnóstico). */
	private static PortalService.Pessoa equipe() {
		return new PortalService.Pessoa(7L, EMAIL, "Ana da Equipe", false, true, null, null, null, null,
				false, null);
	}

	private static PortalService.Pessoa pessoa(boolean lider) {
		return new PortalService.Pessoa(7L, EMAIL, "Simone Cardoso", lider, false, "PLATO", "Platô", "Visibilidade",
				"VISIBILIDADE", false, null);
	}

}
