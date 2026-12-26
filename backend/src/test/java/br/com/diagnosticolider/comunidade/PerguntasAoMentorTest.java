package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.COMUNIDADE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.equipe;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.semDiagnostico;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.lider;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.membro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.pergunta;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.respostaDoMentor;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.comunidade.PerguntasDtos.AulaDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.EuTambemFeito;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Fila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ItemDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.MinhaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.NovaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaAoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaNaFila;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo;
import br.com.diagnosticolider.portal.AvisosDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As perguntas ao mentor: a ordem na aula (sem nome), quem pergunta e onde, o "Eu também", a fila do painel agrupada
 * por aula e pela resposta, e os avisos da resposta a quem perguntou e a quem marcou "Eu também".
 */
class PerguntasAoMentorTest {

	private static final Clock RELOGIO = Clock.fixed(AGORA, ZoneOffset.UTC);

	private final MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final PerguntaDaAulaRepository perguntas = mock(PerguntaDaAulaRepository.class);

	private final RespostaDoMentorRepository respostas = mock(RespostaDoMentorRepository.class);

	private final ConsultasDasPerguntas euTambem = mock(ConsultasDasPerguntas.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final AvisosDoPortal sino = mock(AvisosDoPortal.class);

	private final QuemDaEquipe equipe = mock(QuemDaEquipe.class);

	private final MentoresDoPortal acessos = mock(MentoresDoPortal.class);

	private final MentoresDoCatalogo mentores = mock(MentoresDoCatalogo.class);

	private final EntradaNaComunidade entrada = new EntradaNaComunidade(membros, consultas, RELOGIO);

	private final AvisosDaComunidade avisos = new AvisosDaComunidade(sino, consultas, RELOGIO);

	private final QuemResponde quemResponde = new QuemResponde(acessos, mentores);

	private final PerguntasAoMentor servico = new PerguntasAoMentor(entrada, perguntas, respostas, euTambem, consultas, catalogo, avisos,
			quemResponde);

	private final FilaDasPerguntas fila = new FilaDasPerguntas(entrada, perguntas, respostas, euTambem, consultas, catalogo, avisos,
			new NomesDasComunidades(), equipe, quemResponde);

	@BeforeEach
	void simoneNaValeNorte() {
		when(membros.findById(7L)).thenReturn(Optional.of(membro(7, "simone-cardoso-ab12", COMUNIDADE, true)));
		// Quem responde trava a pergunta; nos testes, é a mesma do findById.
		when(perguntas.travar(anyLong())).thenAnswer(inv -> perguntas.findById(inv.getArgument(0)));
		when(equipe.agora()).thenReturn(new QuemDaEquipe.Autor(5L, "Ana da Equipe"));
		when(catalogo.mapa()).thenReturn(Map.of("feedback-que-move", new CatalogoService.ConteudoNoMapa("Feedback que move", "Trilha",
				List.of(new CatalogoService.AulaNoMapa("a11", "Por que feedback"), new CatalogoService.AulaNoMapa("a12", "Situação e impacto"),
						new CatalogoService.AulaNoMapa("a13", "Quando a conversa esquenta")))));
	}

	@Test
	void naAulaAsRespondidasEAsMaisMarcadasVemPrimeiroSemNomeDeNinguem() {
		PerguntaDaAula nova = pergunta(1, 8, 1, 0, null);
		PerguntaDaAula respondidaPouco = pergunta(2, 9, 30, 1, 50L);
		PerguntaDaAula marcada = pergunta(3, 10, 20, 5, null);
		PerguntaDaAula respondidaMuito = pergunta(4, 11, 40, 3, 50L);
		PerguntaDaAula sua = pergunta(5, 7, 2, 0, null);
		when(perguntas.findByConteudoAndAulaAndApagadaEmIsNull("feedback-que-move", "a12"))
			.thenReturn(List.of(nova, respondidaPouco, marcada, respondidaMuito, sua));
		when(respostas.findAllById(List.of(50L))).thenReturn(List.of(respostaDoMentor(50, "a12", 3)));
		when(euTambem.marcadas(anyLong(), anyCollection())).thenReturn(Set.of(3L));

		List<PerguntaAoMentor> lista = servico.daAula(lider(7, "Simone Cardoso"), "feedback-que-move", "a12").perguntas();

		assertThat(lista).extracting(PerguntaAoMentor::id).containsExactly("4", "2", "3", "1", "5");
		assertThat(lista.getFirst().resposta().texto()).isEqualTo("Resposta do mentor 50");
		assertThat(lista.get(2).marquei()).isTrue();
		assertThat(lista.get(2).resposta()).isNull();
		assertThat(lista).filteredOn(PerguntaAoMentor::sua).extracting(PerguntaAoMentor::id).containsExactly("5");
	}

	@Test
	void aEquipeEQualquerLiderLeemQuemNaoEDeNenhumNaoLe() {
		when(perguntas.findByConteudoAndAulaAndApagadaEmIsNull("feedback-que-move", "a12")).thenReturn(List.of(pergunta(1, 8, 1, 0, null)));

		List<PerguntaAoMentor> daEquipe = servico.daAula(equipe(3), "feedback-que-move", "a12").perguntas();

		assertThat(daEquipe).singleElement().satisfies(p -> {
			assertThat(p.sua()).isFalse();
			assertThat(p.marquei()).isFalse();
		});
		verify(euTambem, never()).marcadas(anyLong(), anyCollection());
		erro(catchThrowable(() -> servico.daAula(semDiagnostico(5), "feedback-que-move", "a12")), 403,
				"A comunidade é dos líderes que fizeram o diagnóstico.");
		erro(catchThrowable(() -> servico.daAula(lider(7, "Simone Cardoso"), "feedback-que-move", "12")), 404,
				"Esta aula não está mais no catálogo.");
	}

	@Test
	void perguntaQuemAceitouOsCombinadosNumaAulaDoConteudo() {
		when(catalogo.aulaCitavel("feedback-que-move", "a12"))
			.thenReturn(Optional.of(new CatalogoService.AulaCitavel("feedback-que-move", "Feedback que move", "a12", 2, "Situação e impacto")));
		when(perguntas.save(any())).thenAnswer(inv -> {
			PerguntaDaAula p = inv.getArgument(0);
			ReflectionTestUtils.setField(p, "id", 60L);
			return p;
		});

		PerguntaAoMentor feita = servico.perguntar(lider(7, "Simone Cardoso"),
				new NovaPergunta("feedback-que-move", "a12", "  Como dou feedback a quem foi meu chefe?  ", 134));

		ArgumentCaptor<PerguntaDaAula> salva = ArgumentCaptor.forClass(PerguntaDaAula.class);
		verify(perguntas).save(salva.capture());
		assertThat(salva.getValue().getComunidade()).isEqualTo(COMUNIDADE);
		assertThat(salva.getValue().getContaId()).isEqualTo(7L);
		assertThat(salva.getValue().getBusca()).isEqualTo("como dou feedback a quem foi meu chefe");
		assertThat(feita.id()).isEqualTo("60");
		assertThat(feita.texto()).isEqualTo("Como dou feedback a quem foi meu chefe?");
		assertThat(feita.noVideo()).isEqualTo(134);
		assertThat(feita.sua()).isTrue();
		assertThat(feita.euTambem()).isZero();
		assertThat(feita.criadoEm()).isEqualTo(AGORA);
	}

	@Test
	void perguntarConfereQuemOConteudoAAulaEOTexto() {
		PortalService.Pessoa simone = lider(7, "Simone Cardoso");
		NovaPergunta pedido = new NovaPergunta("feedback-que-move", "a99", "Oi?", null);

		erro(catchThrowable(() -> servico.perguntar(equipe(3), pedido)), 403, "Contas da equipe só leem a comunidade.");

		// A aula não é deste conteúdo; depois, o conteúdo não pode mais ser citado.
		when(catalogo.citavel("feedback-que-move"))
			.thenReturn(Optional.of(new CatalogoService.ConteudoAchado("feedback-que-move", "Feedback que move", "Trilha")));
		erro(catchThrowable(() -> servico.perguntar(simone, pedido)), 404, "Esta aula não está mais no catálogo.");
		when(catalogo.citavel("feedback-que-move")).thenReturn(Optional.empty());
		erro(catchThrowable(() -> servico.perguntar(simone, pedido)), 404, "Este conteúdo não está mais no catálogo.");

		when(catalogo.aulaCitavel("feedback-que-move", "a12"))
			.thenReturn(Optional.of(new CatalogoService.AulaCitavel("feedback-que-move", "Feedback que move", "a12", 2, "Situação e impacto")));
		erro(catchThrowable(() -> servico.perguntar(simone, new NovaPergunta("feedback-que-move", "a12", "x".repeat(601), null))), 422,
				"A pergunta pode ter até 600 caracteres.");
		erro(catchThrowable(() -> servico.perguntar(simone, new NovaPergunta("feedback-que-move", "a12", "  ", null))), 422,
				"Escreva a sua pergunta.");
		erro(catchThrowable(() -> servico.perguntar(simone, new NovaPergunta("feedback-que-move", "a12", "Oi?", -3))), 422,
				"O ponto do vídeo não está nesta aula.");

		verify(perguntas, never()).save(any());
	}

	@Test
	void perguntaMesmoAntesDeAceitarOsCombinadosDaComunidade() {
		when(membros.findById(7L)).thenReturn(Optional.of(membro(7, "simone-cardoso-ab12", COMUNIDADE, false)));
		when(catalogo.aulaCitavel("feedback-que-move", "a12"))
			.thenReturn(Optional.of(new CatalogoService.AulaCitavel("feedback-que-move", "Feedback que move", "a12", 2, "Situação e impacto")));
		when(perguntas.save(any())).thenAnswer(inv -> inv.getArgument(0));
		when(perguntas.findById(1L)).thenReturn(Optional.of(pergunta(1, 8, 1, 0, null)));
		when(euTambem.recontar(1L)).thenReturn(1);
		PortalService.Pessoa simone = lider(7, "Simone Cardoso");

		assertThat(servico.perguntar(simone, new NovaPergunta("feedback-que-move", "a12", "Oi?", null)).sua()).isTrue();
		assertThat(servico.euTambem(simone, "1", true)).isEqualTo(new EuTambemFeito(1, true));
		verify(perguntas).save(any());
	}

	@Test
	void euTambemSoNasPerguntasDosColegasUmPorConta() {
		when(perguntas.findById(1L)).thenReturn(Optional.of(pergunta(1, 8, 1, 3, null)));
		when(perguntas.findById(2L)).thenReturn(Optional.of(pergunta(2, 7, 1, 0, null)));
		PerguntaDaAula apagada = pergunta(3, 8, 1, 0, null);
		apagada.apagar(AGORA);
		when(perguntas.findById(3L)).thenReturn(Optional.of(apagada));
		when(euTambem.recontar(1L)).thenReturn(4, 3);
		PortalService.Pessoa simone = lider(7, "Simone Cardoso");

		assertThat(servico.euTambem(simone, "1", true)).isEqualTo(new EuTambemFeito(4, true));
		verify(euTambem).marcar(7L, 1L, AGORA);
		assertThat(servico.euTambem(simone, "1", false)).isEqualTo(new EuTambemFeito(3, false));
		verify(euTambem).desmarcar(7L, 1L);

		erro(catchThrowable(() -> servico.euTambem(simone, "2", true)), 403,
				"Esta pergunta é sua: o “Eu também” é para as perguntas dos colegas.");
		erro(catchThrowable(() -> servico.euTambem(simone, "3", true)), 404, "Esta pergunta não está mais na aula.");
		erro(catchThrowable(() -> servico.euTambem(equipe(3), "1", true)), 403, "Contas da equipe só leem a comunidade.");
	}

	@Test
	void apagaSoASuaEEnquantoNaoTemResposta() {
		PerguntaDaAula sua = pergunta(2, 7, 1, 0, null);
		when(perguntas.findById(1L)).thenReturn(Optional.of(pergunta(1, 8, 1, 0, null)));
		when(perguntas.findById(2L)).thenReturn(Optional.of(sua));
		when(perguntas.findById(4L)).thenReturn(Optional.of(pergunta(4, 7, 1, 0, 50L)));
		PortalService.Pessoa simone = lider(7, "Simone Cardoso");

		erro(catchThrowable(() -> servico.apagar(simone, "1")), 403, "Só quem perguntou pode apagar esta pergunta.");
		erro(catchThrowable(() -> servico.apagar(simone, "4")), 409, "Esta pergunta já tem resposta e fica guardada.");
		servico.apagar(simone, "2");
		assertThat(sua.getApagadaEm()).isEqualTo(AGORA);
	}

	@Test
	void asSuasPerguntasTrazemAAulaEOConteudo() {
		when(perguntas.findByContaIdAndApagadaEmIsNullOrderByCriadoEmDescIdDesc(7L))
			.thenReturn(List.of(pergunta(5, 7, "a13", 1, 2, null), pergunta(2, 7, 30, 0, 50L)));
		when(respostas.findAllById(List.of(50L))).thenReturn(List.of(respostaDoMentor(50, "a12", 3)));

		List<MinhaPergunta> minhas = servico.minhas(lider(7, "Simone Cardoso"));

		assertThat(minhas).extracting(MinhaPergunta::id).containsExactly("5", "2");
		assertThat(minhas.getFirst().aulaNome()).isEqualTo("Quando a conversa esquenta");
		assertThat(minhas.getFirst().conteudoNome()).isEqualTo("Feedback que move");
		assertThat(minhas.getFirst().aula()).isEqualTo("a13");
		assertThat(minhas.getFirst().sua()).isTrue();
		assertThat(minhas.get(1).resposta().texto()).isEqualTo("Resposta do mentor 50");
		assertThat(servico.minhas(equipe(3))).isEmpty();
	}

	@Test
	void aRespostaDoMentorAvisaQuemPerguntouEQuemMarcouEuTambemUmaVezSo() {
		PerguntaDaAula daJuliana = pergunta(1, 8, 5, 2, null);
		PerguntaDaAula doBruno = pergunta(2, 9, 3, 2, null);
		when(perguntas.findById(1L)).thenReturn(Optional.of(daJuliana));
		when(perguntas.findById(2L)).thenReturn(Optional.of(doBruno));
		when(respostas.save(any())).thenAnswer(inv -> {
			RespostaDoMentor r = inv.getArgument(0);
			ReflectionTestUtils.setField(r, "id", 70L);
			return r;
		});
		// O Bruno (9) também marcou a da Juliana; o Caio (10) marcou as duas; a Simone (7), a do Bruno.
		when(euTambem.quemMarcou(List.of(1L, 2L))).thenReturn(Map.of(1L, List.of(9L, 10L), 2L, List.of(10L, 7L)));

		ItemDaFila item = fila.responder(List.of("1", "2", "1"), "  Comece pela situação.  ");

		ArgumentCaptor<RespostaDoMentor> salva = ArgumentCaptor.forClass(RespostaDoMentor.class);
		verify(respostas).save(salva.capture());
		assertThat(salva.getValue().getRespondidaPorId()).isEqualTo(5L);
		assertThat(salva.getValue().getRespondidaPor()).isEqualTo("Ana da Equipe");
		assertThat(salva.getValue().getTexto()).isEqualTo("Comece pela situação.");
		assertThat(daJuliana.getRespostaId()).isEqualTo(70L);
		assertThat(doBruno.getRespostaId()).isEqualTo(70L);

		String chave = "comunidade:mentor:70";
		String naPrimeira = "/portal-lider/assistir/feedback-que-move?aula=a12&perguntas=1&pergunta=1";
		String naSegunda = "/portal-lider/assistir/feedback-que-move?aula=a12&perguntas=1&pergunta=2";
		verify(sino).daComunidade(8L, chave, "A equipe respondeu sua pergunta", "“Pergunta 1”", naPrimeira, "feedback-que-move");
		verify(sino).daComunidade(9L, chave, "A equipe respondeu sua pergunta", "“Pergunta 2”", naSegunda, "feedback-que-move");
		verify(sino).daComunidade(10L, chave, "A equipe respondeu uma pergunta que você também tinha", "“Pergunta 1”", naPrimeira,
				"feedback-que-move");
		verify(sino).daComunidade(7L, chave, "A equipe respondeu uma pergunta que você também tinha", "“Pergunta 2”", naSegunda,
				"feedback-que-move");
		// O aviso das duas sai do sino dos mentores.
		verify(sino).resolvidoParaOMentor("mentor:pergunta:1");
		verify(sino).resolvidoParaOMentor("mentor:pergunta:2");
		verifyNoMoreInteractions(sino);

		assertThat(item.aula()).isEqualTo(new AulaDaFila("feedback-que-move", "Feedback que move", 2, "Situação e impacto", "a12"));
		assertThat(item.resposta().id()).isEqualTo("70");
		assertThat(item.resposta().respondidaPor()).isEqualTo("Ana da Equipe");
		assertThat(item.perguntas()).extracting(PerguntaNaFila::comunidade).containsOnly(RegrasDaComunidade.TITULO);
	}

	@Test
	void umaRespostaSoCobrePerguntasDaMesmaAulaAindaSemResposta() {
		when(perguntas.findById(1L)).thenReturn(Optional.of(pergunta(1, 8, 5, 0, null)));
		when(perguntas.findById(2L)).thenReturn(Optional.of(pergunta(2, 9, "a13", 3, 0, null)));
		when(perguntas.findById(3L)).thenReturn(Optional.of(pergunta(3, 9, 3, 0, 50L)));

		erro(catchThrowable(() -> fila.responder(List.of("1", "2"), "Resposta")), 422, "Uma resposta só cobre perguntas da mesma aula.");
		erro(catchThrowable(() -> fila.responder(List.of("1", "3"), "Resposta")), 409,
				"Uma dessas perguntas já tem resposta. Atualize a lista.");
		erro(catchThrowable(() -> fila.responder(List.of(), "Resposta")), 422, "Escolha ao menos uma pergunta para responder.");
		erro(catchThrowable(() -> fila.responder(List.of("1"), "x".repeat(4001))), 422, "A resposta pode ter até 4.000 caracteres.");
		verify(respostas, never()).save(any());
		verify(sino, never()).daComunidade(anyLong(), anyString(), anyString(), anyString(), anyString(), any());
	}

	@Test
	void aFilaAgrupaAsAbertasPorAulaEAsRespondidasPelaResposta() {
		PerguntaDaAula a = pergunta(1, 8, 50, 1, null);
		PerguntaDaAula b = pergunta(2, 9, "a13", 40, 0, null);
		PerguntaDaAula c = pergunta(3, 10, 30, 6, null);
		ReflectionTestUtils.setField(c, "noVideo", 151);
		when(perguntas.findByRespostaIdIsNullAndApagadaEmIsNullOrderByCriadoEmAscIdAsc()).thenReturn(List.of(a, b, c));

		Fila abertas = fila.fila(null, null, null);

		assertThat(abertas.itens()).extracting(i -> i.aula().numero()).containsExactly(2, 3);
		ItemDaFila primeira = abertas.itens().getFirst();
		assertThat(primeira.aula().nome()).isEqualTo("Situação e impacto");
		assertThat(primeira.resposta()).isNull();
		// A mais marcada primeiro.
		assertThat(primeira.perguntas()).extracting(PerguntaNaFila::id).containsExactly("3", "1");
		assertThat(primeira.perguntas()).extracting(PerguntaNaFila::comunidade).containsExactly(RegrasDaComunidade.TITULO, RegrasDaComunidade.TITULO);
		assertThat(primeira.perguntas().getFirst().noVideo()).isEqualTo(151);

		RespostaDoMentor nova = respostaDoMentor(71, "a12", 1);
		RespostaDoMentor antiga = respostaDoMentor(70, "a13", 30);
		when(respostas.findByRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(AGORA.minus(Duration.ofDays(90))))
			.thenReturn(List.of(nova, antiga));
		when(perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(List.of(71L, 70L)))
			.thenReturn(List.of(pergunta(4, 8, 60, 0, 70L), pergunta(5, 9, 50, 2, 71L), pergunta(6, 10, 20, 0, 71L)));

		Fila respondidas = fila.fila("respondidas", null, null);

		assertThat(respondidas.itens()).extracting(i -> i.resposta().id()).containsExactly("71", "70");
		assertThat(respondidas.itens().getFirst().perguntas()).extracting(PerguntaNaFila::id).containsExactly("5", "6");
		assertThat(respondidas.itens().get(1).perguntas()).extracting(PerguntaNaFila::id).containsExactly("4");
		assertThat(respondidas.itens().get(1).aula().numero()).isEqualTo(3);

		erro(catchThrowable(() -> fila.fila("todas", null, null)), 400, "Escolha as perguntas abertas ou as respondidas.");
	}

}
