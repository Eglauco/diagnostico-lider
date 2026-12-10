package br.com.diagnosticolider.rh;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.convite.ParticipacaoService.Respondeu;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.PerguntaDoGabarito;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CatalogoDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.DimensaoDoTema;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TituloDoPortal;
import br.com.diagnosticolider.conteudos.TemaAdminService;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Estado;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.portal.IndicacoesDoPortal;
import br.com.diagnosticolider.portal.IndicacoesDoPortal.Indicada;
import br.com.diagnosticolider.portal.TentativasNoPortal;
import br.com.diagnosticolider.portal.TentativasNoPortal.AlternativaVista;
import br.com.diagnosticolider.portal.TentativasNoPortal.Resposta;
import br.com.diagnosticolider.portal.TentativasNoPortal.Tentativa;
import br.com.diagnosticolider.portal.TentativasNoPortal.TentativaComRespostas;
import br.com.diagnosticolider.portal.UsoNoPortal;
import br.com.diagnosticolider.portal.UsoNoPortal.Aparelho;
import br.com.diagnosticolider.portal.UsoNoPortal.Hora;
import br.com.diagnosticolider.portal.UsoNoPortal.UsoDaConta;
import br.com.diagnosticolider.portal.UsoNoPortal.UsoNoConteudo;
import br.com.diagnosticolider.portal.UsoNoPortal.Visita;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.AlternativaDaPergunta;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.ConteudoNaEquipe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.HistoricoDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.LiderNoConteudo;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.PerguntaDoConteudo;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.RespostaNaPrimeira;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.AvaliacoesDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.AvaliacoesNoDetalhe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.RespostaNoDetalhe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.TentativaDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.TentativaNoDetalhe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.Indicacao;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.UsoDaEmpresa;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.UsoDoLider;
import tools.jackson.databind.json.JsonMapper;

/** O uso do portal líder a líder para a aba Desenvolvimento, nas contas de Brasília. */
class UsoDosLideresTest {

	/** Meio-dia em Brasília. */
	private static final Instant AGORA = Instant.parse("2026-12-05T15:00:00Z");

	private final ParticipacaoService participacao = mock(ParticipacaoService.class);

	private final UsoNoPortal uso = mock(UsoNoPortal.class);

	private final IndicacoesDoPortal indicacoes = mock(IndicacoesDoPortal.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final TemaAdminService temas = mock(TemaAdminService.class);

	private final TentativasNoPortal tentativas = mock(TentativasNoPortal.class);

	private final CertificadosDoPortal certificados = mock(CertificadosDoPortal.class);

	private final UsoDosLideres lideres = new UsoDosLideres(participacao, uso, indicacoes, catalogo, temas, tentativas, certificados,
			Clock.fixed(AGORA, ZoneOffset.UTC));

	@BeforeEach
	void empresa() {
		when(participacao.responderam(3L)).thenReturn(List.of(new Respondeu(10L, "ana@valenorte.example", null),
				new Respondeu(11L, " Bruno@ValeNorte.example", null)));
		when(catalogo.catalogo()).thenReturn(new CatalogoDoPortal(List.of(titulo("conversas"), titulo("visibilidade")), List.of(),
				null, null, List.of(), List.of(), List.of(), List.of(), List.of(), List.of()));
		when(temas.dimensoes()).thenReturn(List.of(new DimensaoDoTema("PRESENCA", "Presença", "")));
	}

	@Test
	void horasEVisitasViramDiasAtrasEHorasDeBrasilia() {
		var estado = new Estado(List.of(), Map.of("conversas", "amei"),
				Map.of("conversas", new Progresso("a2", 30.0, 60.0, 1L, null, null)), Map.of(), Map.of());
		when(uso.dosEmails(any(), any())).thenReturn(Map.of("ana@valenorte.example",
				new UsoDaConta(Instant.parse("2026-10-01T12:00:00Z"), Instant.parse("2026-12-05T13:15:00Z"), 99_000L,
						List.of(new Hora(Instant.parse("2026-12-05T13:00:00Z"), "conversas", Aparelho.CELULAR, 600),
								// 23h de 03/12 em Brasília (já 04/12 em UTC)
								new Hora(Instant.parse("2026-12-04T02:00:00Z"), "visibilidade", Aparelho.COMPUTADOR, 1_200),
								new Hora(Instant.parse("2026-08-01T12:00:00Z"), "antigo", Aparelho.COMPUTADOR, 300),
								new Hora(Instant.parse("2026-12-05T14:00:00Z"), "vazio", Aparelho.CELULAR, 0)),
						List.of(new Visita(Instant.parse("2026-12-05T12:50:00Z"), Instant.parse("2026-12-05T13:15:00Z"), Aparelho.CELULAR, 600),
								new Visita(Instant.parse("2026-12-04T01:30:00Z"), Instant.parse("2026-12-04T02:20:00Z"), Aparelho.COMPUTADOR, 1_200)),
						estado)));

		UsoDaEmpresa empresa = lideres.daEmpresa(3L);

		assertThat(empresa.hoje()).isEqualTo(LocalDate.of(2026, 12, 5));
		assertThat(empresa.conteudos()).containsExactly("conversas", "visibilidade");
		assertThat(empresa.dimensoes()).extracting(DesenvolvimentoDtos.Dimensao::nome).containsExactly("Presença");
		UsoDoLider ana = empresa.lideres().get(0);
		assertThat(ana.id()).isEqualTo(10L);
		assertThat(ana.conta().desde()).isEqualTo(Instant.parse("2026-10-01T12:00:00Z"));
		// [dias atrás, hora, segundos, celular, conteúdo], do mais antigo para o mais novo
		assertThat(ana.horas()).containsExactly(new int[] { 2, 23, 1_200, 0, 1 }, new int[] { 0, 10, 600, 1, 0 });
		assertThat(ana.visitas()).containsExactly(new int[] { 2, 3_000 }, new int[] { 0, 1_500 });
		assertThat(ana.segundosNoTotal()).isEqualTo(99_000L);
		assertThat(ana.avaliacoes()).containsEntry("conversas", "amei");
		assertThat(ana.progresso().get("conversas").aula()).isEqualTo("a2");
	}

	@Test
	void quemNaoCriouAContaVemSemUsoMasComAsIndicacoes() {
		when(uso.dosEmails(any(), any())).thenReturn(Map.of());
		when(indicacoes.daEmpresa(3L)).thenReturn(List.of(
				new Indicada("bruno@valenorte.example", "visibilidade", Instant.parse("2026-12-01T10:00:00Z")),
				new Indicada("bruno@valenorte.example", "conversas", Instant.parse("2026-12-03T10:00:00Z"))));

		UsoDoLider bruno = lideres.daEmpresa(3L).lideres().get(1);

		assertThat(bruno.conta()).isNull();
		assertThat(bruno.horas()).isEmpty();
		assertThat(bruno.visitas()).isEmpty();
		assertThat(bruno.indicacoes()).extracting(Indicacao::conteudo).containsExactly("conversas", "visibilidade");
	}

	@Test
	void oHistoricoVaiAlemDos91DiasComAHoraEOAparelhoDasVisitas() {
		when(uso.dosEmails(any(), any())).thenReturn(Map.of("ana@valenorte.example",
				new UsoDaConta(Instant.parse("2025-11-20T12:00:00Z"), null, 0L,
						List.of(new Hora(Instant.parse("2026-12-05T13:00:00Z"), "conversas", Aparelho.CELULAR, 600),
								// 200 dias atrás: fora dos 91 da empresa, dentro do histórico
								new Hora(Instant.parse("2026-05-19T12:00:00Z"), "visibilidade", Aparelho.COMPUTADOR, 1_800)),
						List.of(new Visita(Instant.parse("2026-05-19T11:50:00Z"), Instant.parse("2026-05-19T12:40:00Z"), Aparelho.COMPUTADOR,
								1_800)),
						new Estado(List.of(), Map.of(), Map.of(), Map.of(), Map.of()))));

		HistoricoDoLider ana = lideres.historico(3L, 10L);

		// Até 3 anos: desde a meia-noite (em Brasília) de 1.096 dias atrás, contando hoje.
		verify(uso).dosEmails(List.of("ana@valenorte.example"), Instant.parse("2023-12-06T03:00:00Z"));
		assertThat(ana.hoje()).isEqualTo(LocalDate.of(2026, 12, 5));
		assertThat(ana.desde()).isEqualTo(Instant.parse("2025-11-20T12:00:00Z"));
		assertThat(ana.conteudos()).containsExactly("conversas", "visibilidade");
		assertThat(ana.horas()).containsExactly(new int[] { 200, 9, 1_800, 0, 1 }, new int[] { 0, 10, 600, 1, 0 });
		// [dias atrás, hora em que começou, duração, segundos assistidos nela, celular]
		assertThat(ana.visitas()).containsExactly(new int[] { 200, 8, 3_000, 1_800, 0 });
	}

	@Test
	void oHistoricoESoDeLiderDaEmpresaEQuemNaoCriouAContaVemSemUso() {
		assertThatThrownBy(() -> lideres.historico(3L, 99L)).isInstanceOf(NaoEncontradoException.class);
		when(uso.dosEmails(any(), any())).thenReturn(Map.of());

		HistoricoDoLider bruno = lideres.historico(3L, 11L);

		assertThat(bruno.desde()).isNull();
		assertThat(bruno.horas()).isEmpty();
		assertThat(bruno.visitas()).isEmpty();
	}

	@Test
	void indicaSoConteudoDoPortalASoQuemRespondeu() {
		assertThatThrownBy(() -> lideres.indicar(3L, List.of(10L), "nao-existe", "g@valenorte.example"))
			.isInstanceOf(NaoEncontradoException.class);
		assertThatThrownBy(() -> lideres.indicar(3L, List.of(10L, 99L), "visibilidade", "g@valenorte.example"))
			.isInstanceOf(RegraNegocioException.class);
		verify(indicacoes, never()).indicar(any(), any(), any(), any());

		lideres.indicar(3L, List.of(10L, 10L, 11L), "visibilidade", "g@valenorte.example");

		verify(indicacoes).indicar(3L, List.of("ana@valenorte.example", " Bruno@ValeNorte.example"), "visibilidade",
				"g@valenorte.example");
	}

	@Test
	void tiraAIndicacaoSoDeLiderDaEmpresa() {
		assertThatThrownBy(() -> lideres.tirar(3L, 99L, "visibilidade")).isInstanceOf(NaoEncontradoException.class);

		lideres.tirar(3L, 11L, "visibilidade");

		verify(indicacoes).tirar(3L, " Bruno@ValeNorte.example", "visibilidade");
	}

	@Test
	void asAvaliacoesTrazemCadaTentativaDoLiderSoComANota() {
		assertThatThrownBy(() -> lideres.avaliacoes(3L, 99L)).isInstanceOf(NaoEncontradoException.class);
		when(tentativas.dosEmails(List.of("ana@valenorte.example"))).thenReturn(Map.of("ana@valenorte.example",
				List.of(prova(1, 1, 6), prova(1, 2, 9), prova(2, 1, 8))));

		AvaliacoesDoLider ana = lideres.avaliacoes(3L, 10L);

		assertThat(ana.hoje()).isEqualTo(LocalDate.of(2026, 12, 5));
		assertThat(ana.tentativas()).extracting(TentativaDoLider::modulo, TentativaDoLider::numero, TentativaDoLider::acertos,
				TentativaDoLider::total, TentativaDoLider::aparelho)
			.containsExactly(tuple(1, 1, 6, 10, "CELULAR"), tuple(1, 2, 9, 10, "CELULAR"), tuple(2, 1, 8, 10, "CELULAR"));
		// quem não criou o acesso (ou nunca fez uma avaliação) vem sem tentativas
		assertThat(lideres.avaliacoes(3L, 11L).tentativas()).isEmpty();
	}

	@Test
	void oPortalDoGestorRecebeSoAsNotasSemNenhumaResposta() {
		when(tentativas.dosEmails(List.of("ana@valenorte.example"))).thenReturn(Map.of("ana@valenorte.example", List.of(prova(1, 1, 6))));

		String resposta = JsonMapper.builder().build().writeValueAsString(lideres.avaliacoes(3L, 10L));

		assertThat(resposta).contains("\"acertos\":6").doesNotContain("respostas", "enunciado", "alternativas", "marcada", "explicacao");
	}

	@Test
	void noPainelDoAdministradorCadaTentativaVemComAsRespostasPerguntaAPergunta() {
		assertThatThrownBy(() -> lideres.avaliacoesNoDetalhe(3L, 99L)).isInstanceOf(NaoEncontradoException.class);
		List<AlternativaVista> alternativas = List.of(new AlternativaVista("q1", "Ouvir primeiro", false),
				new AlternativaVista("q2", "Combinar o resultado", true), new AlternativaVista("q3", "Fazer você mesmo", false));
		when(tentativas.doEmailNoDetalhe("ana@valenorte.example")).thenReturn(List.of(new TentativaComRespostas(prova(1, 1, 1),
				List.of(new Resposta("p7", "q3", false, 4, "Qual é o primeiro passo?", alternativas, "Combinar antes evita retrabalho."),
						new Resposta("p8", null, false, 0, "E depois?", alternativas, " "),
						// a pergunta saiu do conteúdo antes de o servidor guardar o texto junto
						new Resposta("p9", "q5", true, 12, null, null, null)))));

		AvaliacoesNoDetalhe ana = lideres.avaliacoesNoDetalhe(3L, 10L);

		assertThat(ana.hoje()).isEqualTo(LocalDate.of(2026, 12, 5));
		TentativaNoDetalhe t = ana.tentativas().get(0);
		assertThat(t.numero()).isEqualTo(1);
		assertThat(t.aparelho()).isEqualTo("CELULAR");
		assertThat(t.respostas())
			.extracting(RespostaNoDetalhe::pergunta, RespostaNoDetalhe::marcada, RespostaNoDetalhe::certa, RespostaNoDetalhe::respondeu,
					RespostaNoDetalhe::acertou, RespostaNoDetalhe::segundos, RespostaNoDetalhe::explicacao)
			.containsExactly(tuple("p7", 2, 1, true, false, 4, "Combinar antes evita retrabalho."), tuple("p8", null, 1, false, false, 0, null),
					tuple("p9", null, null, true, true, 12, null));
		assertThat(t.respostas().get(0).enunciado()).isEqualTo("Qual é o primeiro passo?");
		assertThat(t.respostas().get(0).alternativas()).containsExactly("Ouvir primeiro", "Combinar o resultado", "Fazer você mesmo");
		assertThat(t.respostas().get(2).enunciado()).isNull();
		assertThat(t.respostas().get(2).alternativas()).isEmpty();
	}

	@Test
	void oPainelDoConteudoNoPortalDoGestorTrazOTempoDeCadaAulaEAsNotasSemNenhumaResposta() {
		Instant comecou = AGORA.minusSeconds(86_400L * 40);
		when(uso.noConteudo(any(), any())).thenReturn(Map.of("ana@valenorte.example",
				new UsoNoConteudo(comecou, AGORA.minusSeconds(3_600), 1_500, Map.of("a1", 900L, "", 600L))));
		when(tentativas.noConteudo(any(), any())).thenReturn(Map.of("bruno@valenorte.example", List.of(prova(1, 1, 7))));

		ConteudoNaEquipe c = lideres.doConteudo(3L, "conversas", false);

		assertThat(c.hoje()).isEqualTo(LocalDate.of(2026, 12, 5));
		assertThat(c.perguntas()).isNull();
		assertThat(c.lideres()).extracting(LiderNoConteudo::lider, LiderNoConteudo::segundos).containsExactly(tuple(10L, 1_500L), tuple(11L, 0L));
		LiderNoConteudo ana = c.lideres().get(0);
		assertThat(ana.comecou()).isEqualTo(comecou);
		assertThat(ana.aulas()).containsEntry("a1", 900L).containsEntry("", 600L);
		assertThat(ana.tentativas()).isEmpty();
		assertThat(ana.respostas()).isNull();
		// só fez a avaliação: sem tempo, com a nota
		LiderNoConteudo bruno = c.lideres().get(1);
		assertThat(bruno.comecou()).isNull();
		assertThat(bruno.tentativas()).extracting(TentativaDoLider::acertos).containsExactly(7);
		verify(tentativas, never()).primeirasNoConteudo(any(), any());
		assertThat(JsonMapper.builder().build().writeValueAsString(c)).doesNotContain("enunciado", "marcada", "alternativas");
	}

	@Test
	void noPainelDoAdministradorOConteudoTrazAsRespostasDaPrimeiraTentativaEAsPerguntasNaOrdemDeHoje() {
		List<AlternativaVista> antes = List.of(new AlternativaVista("q1", "Ouvir", false), new AlternativaVista("q2", "Combinar", true));
		List<AlternativaVista> depois = List.of(new AlternativaVista("q1", "Ouvir primeiro", false),
				new AlternativaVista("q2", "Combinar o resultado", true));
		Tentativa daAna = prova(1, 1, 1);
		Tentativa doBruno = new Tentativa("conversas", 1, 1, AGORA.minusSeconds(400), AGORA.minusSeconds(100), 1, 1, Aparelho.COMPUTADOR);
		when(tentativas.noConteudo(any(), any()))
			.thenReturn(Map.of("ana@valenorte.example", List.of(daAna), "bruno@valenorte.example", List.of(doBruno)));
		when(tentativas.primeirasNoConteudo(any(), any())).thenReturn(Map.of(
				"ana@valenorte.example", List.of(new TentativaComRespostas(daAna, List.of(
						new Resposta("p8", "q1", false, 9, "E depois?", antes, null),
						new Resposta("p7", "q2", true, 4, "Qual é o primeiro passo?", antes, "Combinar evita retrabalho.")))),
				"bruno@valenorte.example", List.of(new TentativaComRespostas(doBruno, List.of(
						new Resposta("p7", "q2", true, 3, "Qual é o primeiro passo, hoje?", depois, " "))))));
		when(catalogo.gabarito("conversas", 1)).thenReturn(List.of(new PerguntaDoGabarito("p7", "", List.of(), null),
				new PerguntaDoGabarito("p8", "", List.of(), null)));

		ConteudoNaEquipe c = lideres.doConteudo(3L, "conversas", true);

		assertThat(c.lideres().get(0).respostas())
			.extracting(RespostaNaPrimeira::modulo, RespostaNaPrimeira::pergunta, RespostaNaPrimeira::marcada, RespostaNaPrimeira::acertou,
					RespostaNaPrimeira::segundos)
			.containsExactly(tuple(1, "p8", "q1", false, 9), tuple(1, "p7", "q2", true, 4));
		// na ordem de hoje do conteúdo, como foram vistas por último (a tentativa do Bruno é a mais nova)
		assertThat(c.perguntas()).extracting(PerguntaDoConteudo::id, PerguntaDoConteudo::enunciado, PerguntaDoConteudo::explicacao)
			.containsExactly(tuple("p7", "Qual é o primeiro passo, hoje?", null), tuple("p8", "E depois?", null));
		assertThat(c.perguntas().get(0).alternativas()).extracting(AlternativaDaPergunta::texto, AlternativaDaPergunta::certa)
			.containsExactly(tuple("Ouvir primeiro", false), tuple("Combinar o resultado", true));
	}

	private static Tentativa prova(int modulo, int numero, int acertos) {
		Instant fim = AGORA.minusSeconds(86_400L * (10 - numero));
		return new Tentativa("conversas", modulo, numero, fim.minusSeconds(300), fim, acertos, 10, Aparelho.CELULAR);
	}

	private static TituloDoPortal titulo(String id) {
		return new TituloDoPortal(id, "trilhas", id, "", null, null, 2026, 1, List.of(), List.of(), List.of(), List.of(), 0, null,
				List.of(), null, false, List.of(), null, null, null);
	}

}
