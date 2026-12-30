package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.COMUNIDADE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.deTeste;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.equipe;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.comunidade.PerguntasDtos.DeNovo;
import br.com.diagnosticolider.comunidade.PerguntasDtos.FilaDoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ItemDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.NovaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaAoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaNaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasDaAula;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasEsperando;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ResolveuFeito;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo.MentorPublico;
import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import br.com.diagnosticolider.portal.AvisoPorEmail;
import br.com.diagnosticolider.portal.AvisosDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As perguntas com o acesso dos mentores (V56): quem recebe, quem vê o nome, a pergunta à equipe (particular), passar
 * adiante, "Perguntar de novo", "Resolveu minha dúvida" e a assinatura de cada resposta. As contas: 7 e 8 são líderes, 20
 * é a mentora do "Feedback que move" e 21, o mentor de outro conteúdo.
 */
class PerguntasDosMentoresTest {

	private static final Clock RELOGIO = Clock.fixed(AGORA, ZoneOffset.UTC);

	private static final String FEEDBACK = "feedback-que-move";

	private static final MentorPublico JULIANA = new MentorPublico(2, "Juliana Ferraz", "Conversas difíceis", "https://s3/juliana.jpg", null);

	/** O mentor de demonstração, que responde as contas de teste. */
	private static final ComAcesso DEMONSTRACAO = new ComAcesso(9, 9, "Vera Campos", "mentor@liderancaadulta.example", 30L, AvisoPorEmail.NA_HORA,
			Instant.EPOCH, null, true);

	private final MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final PerguntaDaAulaRepository perguntas = mock(PerguntaDaAulaRepository.class);

	private final RespostaDoMentorRepository respostas = mock(RespostaDoMentorRepository.class);

	private final ConsultasDasPerguntas marcas = mock(ConsultasDasPerguntas.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final AvisosDoPortal sino = mock(AvisosDoPortal.class);

	private final QuemDaEquipe painel = mock(QuemDaEquipe.class);

	private final MentoresDoPortal acessos = mock(MentoresDoPortal.class);

	private final MentoresDoCatalogo mentores = mock(MentoresDoCatalogo.class);

	private final EntradaNaComunidade entrada = new EntradaNaComunidade(membros, consultas, RELOGIO);

	private final AvisosDaComunidade avisos = new AvisosDaComunidade(sino, consultas, RELOGIO);

	private final QuemResponde quemResponde = new QuemResponde(acessos, mentores);

	private final AcessoAosExclusivos acesso = mock(AcessoAosExclusivos.class);

	private final PerguntasAoMentor servico = new PerguntasAoMentor(entrada, perguntas, respostas, marcas, consultas, catalogo, avisos,
			quemResponde, acesso);

	private final FilaDasPerguntas fila = new FilaDasPerguntas(entrada, perguntas, respostas, marcas, consultas, catalogo, avisos,
			new NomesDasComunidades(), painel, quemResponde);

	private final PortalService.Pessoa simone = lider(7, "Simone Cardoso");

	private final PortalService.Pessoa juliana = mentor(20, 2, "Juliana Ferraz");

	private final PortalService.Pessoa rafael = mentor(21, 4, "Rafael Moura");

	/** Tudo o que os testes salvam ou preparam, para o repositório de mentira achar de volta. */
	private final Map<Long, PerguntaDaAula> banco = new HashMap<>();

	private final Map<Long, RespostaDoMentor> dadas = new HashMap<>();

	@BeforeEach
	void montar() {
		when(membros.findById(7L)).thenReturn(Optional.of(membro(7, "simone-cardoso-ab12", COMUNIDADE, true)));
		when(membros.findById(8L)).thenReturn(Optional.of(membro(8, "bruno-lima-cd34", COMUNIDADE, true)));
		when(membros.findById(20L)).thenReturn(Optional.of(membro(20, "juliana-ferraz-ef56", COMUNIDADE, true)));
		when(membros.findById(9L)).thenReturn(Optional.of(membro(9, "rita-moreira-aa11", RegrasDaComunidade.TESTE, true)));
		when(painel.agora()).thenReturn(new QuemDaEquipe.Autor(5L, "Ana da Equipe"));
		when(catalogo.mapa()).thenReturn(Map.of(FEEDBACK, new CatalogoService.ConteudoNoMapa("Feedback que move", "Trilha",
				List.of(new CatalogoService.AulaNoMapa("a11", "Por que feedback"), new CatalogoService.AulaNoMapa("a12", "Situação e impacto")))));
		when(catalogo.aulaCitavel(FEEDBACK, "a12"))
			.thenReturn(Optional.of(new CatalogoService.AulaCitavel(FEEDBACK, "Feedback que move", "a12", 2, "Situação e impacto")));
		when(mentores.porConteudo()).thenReturn(Map.of(FEEDBACK, List.of(2L), "delegar-sem-medo", List.of(4L)));
		when(mentores.conteudosDe(2)).thenReturn(Set.of(FEEDBACK));
		when(mentores.conteudosDe(4)).thenReturn(Set.of("delegar-sem-medo"));
		when(mentores.porIds(anyCollection())).thenAnswer(inv -> inv.<Collection<Long>>getArgument(0).contains(2L) ? Map.of(2L, JULIANA) : Map.of());
		comAcesso(acesso(1, 2, "Juliana Ferraz", 20L), acesso(2, 4, "Rafael Moura", 21L));
		when(consultas.quemVe(anyCollection(), any())).thenAnswer(inv -> Set.copyOf(inv.<Collection<Long>>getArgument(0)));
		when(consultas.cartoes(anyCollection())).thenAnswer(inv -> {
			Map<Long, ConsultasDaComunidade.Cartao> mapa = new HashMap<>();
			inv.<Collection<Long>>getArgument(0).forEach(c -> mapa.put(c, new ConsultasDaComunidade.Cartao(c, "codigo-" + c,
					c == 7 ? "Simone Cardoso" : "Bruno Lima", null, "", null)));
			return mapa;
		});
		when(perguntas.save(any())).thenAnswer(inv -> guardar(100L + banco.size(), inv.getArgument(0)));
		when(respostas.save(any())).thenAnswer(inv -> {
			RespostaDoMentor r = inv.getArgument(0);
			ReflectionTestUtils.setField(r, "id", 500L + dadas.size());
			dadas.put(r.getId(), r);
			return r;
		});
		when(perguntas.findById(anyLong())).thenAnswer(inv -> Optional.ofNullable(banco.get(inv.<Long>getArgument(0))));
		when(perguntas.travar(anyLong())).thenAnswer(inv -> Optional.ofNullable(banco.get(inv.<Long>getArgument(0))));
		when(perguntas.conversas(anyCollection())).thenAnswer(inv -> banco.values()
			.stream()
			.filter(p -> inv.<Collection<Long>>getArgument(0).contains(p.raiz()))
			.sorted((a, b) -> a.getId().compareTo(b.getId()))
			.toList());
		when(perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(anyCollection())).thenAnswer(inv -> banco.values()
			.stream()
			.filter(p -> p.respondida() && inv.<Collection<Long>>getArgument(0).contains(p.getRespostaId()))
			.toList());
		when(respostas.findById(anyLong())).thenAnswer(inv -> Optional.ofNullable(dadas.get(inv.<Long>getArgument(0))));
		when(respostas.findAllById(any())).thenAnswer(inv -> {
			List<RespostaDoMentor> lista = new ArrayList<>();
			inv.<Iterable<Long>>getArgument(0).forEach(id -> Optional.ofNullable(dadas.get(id)).ifPresent(lista::add));
			return lista;
		});
	}

	// ------------------------------------------------------------------ quem recebe

	@Test
	void aPerguntaAvisaOMentorDoConteudoEComecaSemNome() {
		PerguntaAoMentor feita = servico.perguntar(simone, new NovaPergunta(FEEDBACK, "a12", "Como começo?", null));

		assertThat(feita.para()).isEqualTo("MENTOR");
		assertThat(feita.quemVeONome()).isEqualTo("NINGUEM");
		assertThat(feita.particular()).isFalse();
		verify(sino).doMentor(20L, "mentor:pergunta:" + feita.id(), "Pergunta nova numa aula sua",
				"Feedback que move, Situação e impacto: “Como começo?”", "/portal-lider/mentor?pergunta=" + feita.id(), FEEDBACK);
		verify(sino, never()).doMentor(eq(21L), anyString(), anyString(), anyString(), anyString(), anyString());
	}

	/** A dúvida de uma conta de teste só chega ao mentor de demonstração, e os líderes não a veem na aula. */
	@Test
	void aPerguntaDeUmaContaDeTesteFicaComOMentorDeDemonstracao() {
		PortalService.Pessoa revisor = deTeste(9, "Rita Moreira");
		comAcesso(acesso(1, 2, "Juliana Ferraz", 20L), DEMONSTRACAO);
		guardar(1, pergunta(1, 7, 2, 0, null));

		PerguntaAoMentor feita = servico.perguntar(revisor, new NovaPergunta(FEEDBACK, "a12", "Como começo?", null));

		assertThat(feita.para()).isEqualTo("MENTOR");
		assertThat(feita.particular()).isFalse();
		verify(sino).doMentor(eq(30L), eq("mentor:pergunta:" + feita.id()), anyString(), anyString(), anyString(), anyString());
		verify(sino, never()).doMentor(eq(20L), anyString(), anyString(), anyString(), anyString(), anyString());
		when(perguntas.daAula(FEEDBACK, "a12")).thenReturn(List.copyOf(banco.values()));
		assertThat(servico.daAula(revisor, FEEDBACK, "a12").perguntas()).extracting(PerguntaAoMentor::id).containsExactly(feita.id());
		assertThat(servico.daAula(simone, FEEDBACK, "a12").perguntas()).extracting(PerguntaAoMentor::id).containsExactly("1");
		erro(catchThrowable(() -> servico.euTambem(simone, feita.id(), true)), 404, "Esta pergunta não está mais na aula.");
	}

	/**
	 * A conta dos revisores é de um líder que também é mentor. O mentor de demonstração responde as contas de teste em todos os conteúdos e
	 * não ensina em nenhum: ele pergunta como qualquer líder, e a pergunta dele fica na fila, para ele mesmo ver como é responder.
	 */
	@Test
	void oMentorDeDemonstracaoTambemPergunta() {
		PortalService.Pessoa revisor = mentorDeTeste(true);
		when(mentores.conteudosDe(9)).thenReturn(Set.of(FEEDBACK));
		when(membros.findById(30L)).thenReturn(Optional.of(membro(30, "vera-campos-bb22", RegrasDaComunidade.TESTE, true)));
		comAcesso(acesso(1, 2, "Juliana Ferraz", 20L), DEMONSTRACAO);

		assertThat(servico.daAula(revisor, FEEDBACK, "a12").suaAula()).isFalse();
		PerguntaAoMentor feita = servico.perguntar(revisor, new NovaPergunta(FEEDBACK, "a12", "Como começo?", null));

		// O sino é de quem precisa saber: ninguém recebe o aviso da própria pergunta.
		verify(sino, never()).doMentor(anyLong(), anyString(), anyString(), anyString(), anyString(), anyString());
		assertThat(fila.responderComoMentor(revisor, List.of(feita.id()), "Comece pelo fato.").perguntas()).extracting(PerguntaNaFila::id)
			.containsExactly(feita.id());
		// O mentor de verdade continua sem perguntar no que ele ensina.
		assertThat(servico.daAula(juliana, FEEDBACK, "a12").suaAula()).isTrue();
		erro(catchThrowable(() -> servico.perguntar(juliana, new NovaPergunta(FEEDBACK, "a12", "Como começo?", null))), 422,
				"Este conteúdo é seu: as perguntas dele chegam em “Perguntas das aulas”.");
	}

	private static PortalService.Pessoa mentorDeTeste(boolean lider) {
		return new PortalService.Pessoa(30L, "mentor@liderancaadulta.example", "Vera Campos", lider, false, null, null, null, null, false, null,
				new MentoresDoPortal.ComoMentor(9, "Vera Campos"), true, false);
	}

	@Test
	void noPainelAPerguntaDeTesteTemAEtiquetaENaoSeMisturaNaResposta() {
		guardar(1, pergunta(1, 7, 2, 0, null));
		guardar(2, perguntaDeTeste());
		when(perguntas.semResposta()).thenReturn(List.copyOf(banco.values()));

		assertThat(fila.fila("abertas", null, null).itens()).hasSize(2)
			.flatExtracting(i -> i.perguntas())
			.extracting(p -> p.id() + " " + p.teste())
			.containsExactlyInAnyOrder("1 false", "2 true");
		erro(catchThrowable(() -> fila.responder(List.of("1", "2"), "Comece pelo que os dois querem.")), 422,
				"Uma pergunta de teste não divide a resposta com a de um líder.");
		// Sem o mentor de demonstração, a de teste espera a equipe, e nunca passa para um mentor de verdade.
		assertThat(fila.esperando()).isEqualTo(new PerguntasEsperando(1, 1));
		banco.get(2L).passar(DestinoDaPergunta.EQUIPE, "Juliana Ferraz", AGORA);
		erro(catchThrowable(() -> fila.passarParaOMentor("2")), 422,
				"Esta pergunta é de uma conta de teste: só a equipe ou o mentor de demonstração respondem.");

		comAcesso(acesso(1, 2, "Juliana Ferraz", 20L), DEMONSTRACAO);
		fila.passarParaOMentor("2");
		assertThat(fila.esperando()).isEqualTo(new PerguntasEsperando(0, 2));
		verify(sino).doMentor(eq(30L), anyString(), anyString(), anyString(), anyString(), anyString());
	}

	/** Cada mentor responde na comunidade dele: o de verdade nunca abre nem responde a de uma conta de teste, nem o contrário. */
	@Test
	void umMentorNaoAlcancaAPerguntaDaOutraComunidade() {
		guardar(1, pergunta(1, 7, 2, 0, null));
		guardar(2, perguntaDeTeste());
		when(mentores.conteudosDe(9)).thenReturn(Set.of(FEEDBACK));
		PortalService.Pessoa demonstracao = mentorDeTeste(false);

		erro(catchThrowable(() -> fila.responderComoMentor(juliana, List.of("2"), "Oi")), 404, "Esta pergunta não está mais na aula.");
		erro(catchThrowable(() -> fila.responderComoMentor(demonstracao, List.of("1"), "Oi")), 404, "Esta pergunta não está mais na aula.");
		assertThat(fila.responderComoMentor(demonstracao, List.of("2"), "Comece pelo fato.").perguntas()).extracting(PerguntaNaFila::id)
			.containsExactly("2");
	}

	// ------------------------------------------------------------------ o que foi denunciado e quem foi bloqueado

	@Test
	void aPerguntaDenunciadaLevaAConversaDaVistaDeQuemDenunciou() {
		PerguntaDaAula primeira = guardar(1, pergunta(1, 8, 5, 0, responder(1, 2L)));
		guardar(2, pergunta(2, 8, 1, 0, null)).continuar(primeira, primeira);
		guardar(3, pergunta(3, 9, 1, 0, null));
		when(perguntas.daAula(FEEDBACK, "a12")).thenReturn(List.copyOf(banco.values()));
		when(consultas.ocultosPara(7L, CartoesDaComunidade.PERGUNTA)).thenReturn(Set.of(1L));

		assertThat(servico.daAula(simone, FEEDBACK, "a12").perguntas()).extracting(PerguntaAoMentor::id).containsExactly("3");
		assertThat(servico.daAula(lider(9, "Bruno Lima"), FEEDBACK, "a12").perguntas()).extracting(PerguntaAoMentor::id).containsExactly("1", "3");
		erro(catchThrowable(() -> servico.euTambem(simone, "2", true)), 404, "Esta pergunta não está mais na aula.");
		erro(catchThrowable(() -> servico.resolveu(simone, "1", true)), 404, "Esta resposta não está mais na aula.");
	}

	/** A sem nome continua: se ela sumisse ao bloquear alguém, a tela contaria de quem ela é. */
	@Test
	void deQuemFoiBloqueadoSoSomemAsPerguntasComNome() {
		guardar(1, pergunta(1, 8, 5, 0, null)).mostrarNome(QuemVeONome.TODOS);
		guardar(2, pergunta(2, 8, 1, 0, null));
		guardar(3, pergunta(3, 8, 1, 0, null)).mostrarNome(QuemVeONome.MENTOR);
		when(perguntas.daAula(FEEDBACK, "a12")).thenReturn(List.copyOf(banco.values()));
		when(consultas.bloqueiosDe(7L)).thenReturn(Set.of(8L));

		assertThat(servico.daAula(simone, FEEDBACK, "a12").perguntas()).extracting(PerguntaAoMentor::id).containsExactlyInAnyOrder("2", "3");
		assertThat(servico.daAula(lider(8, "Bruno Lima"), FEEDBACK, "a12").perguntas()).hasSize(3);
	}

	/** Quem denuncia não vê mais a pergunta: se ela ficar na aula, quem responde é a equipe, e ninguém espera por quem não a vê. */
	@Test
	void aPerguntaQueOMentorDenunciouPassaParaAEquipe() {
		PerguntaDaAula primeira = guardar(1, pergunta(1, 8, 5, 0, responder(1, 2L)));
		PerguntaDaAula continua = guardar(2, pergunta(2, 8, 1, 0, null));
		continua.continuar(primeira, primeira);

		fila.semOMentorQueDenunciou(rafael, 1L);
		fila.semOMentorQueDenunciou(simone, 1L);
		assertThat(continua.getDestino()).isEqualTo(DestinoDaPergunta.MENTOR);

		fila.semOMentorQueDenunciou(juliana, 1L);

		assertThat(continua.getDestino()).isEqualTo(DestinoDaPergunta.EQUIPE);
		assertThat(continua.getPassadaPor()).isEqualTo("Juliana Ferraz");
		verify(sino).resolvidoParaOMentor("mentor:pergunta:2");
		// A que já tinha resposta fica como estava.
		assertThat(primeira.getDestino()).isEqualTo(DestinoDaPergunta.MENTOR);

		esperando(2);
		when(consultas.ocultosPara(20L, CartoesDaComunidade.PERGUNTA)).thenReturn(Set.of(1L));
		assertThat(fila.doMentor(juliana, null, null).itens()).isEmpty();
	}

	@Test
	void quemDenunciouNaoRecebeOAvisoDaRespostaQueTambemQueria() {
		guardar(1, pergunta(1, 7, 3, 2, null));
		when(marcas.quemMarcou(List.of(1L))).thenReturn(Map.of(1L, List.of(8L, 9L)));
		when(consultas.quemOcultou(CartoesDaComunidade.PERGUNTA, 1L)).thenReturn(Set.of(9L));

		fila.responderComoMentor(juliana, List.of("1"), "Comece pelo fato.");

		verify(sino).daComunidade(eq(8L), anyString(), anyString(), anyString(), anyString(), anyString());
		verify(sino, never()).daComunidade(eq(9L), anyString(), anyString(), anyString(), anyString(), anyString());
	}

	/** Antes dos Termos de uso, a pessoa lê, esconde o nome e apaga o que é dela, mas não publica nada novo. */
	@Test
	void semOsTermosAPessoaNaoPerguntaMasEscondeONomeEApaga() {
		PortalService.Pessoa semTermos = new PortalService.Pessoa(7L, "conta7@exemplo.test", "Simone Cardoso", true, false, null, null, null, null,
				false, null, null, false, true);
		guardar(1, pergunta(1, 7, 3, 0, null)).mostrarNome(QuemVeONome.TODOS);
		guardar(2, pergunta(2, 8, 3, 0, null));
		String termos = "Para continuar, aceite os Termos de uso. Se esta tela não apareceu, atualize o aplicativo.";

		erro(catchThrowable(() -> servico.perguntar(semTermos, new NovaPergunta(FEEDBACK, "a12", "Como começo?", null))), 403, termos);
		erro(catchThrowable(() -> servico.euTambem(semTermos, "2", true)), 403, termos);
		assertThat(servico.mostrarNome(semTermos, "1", "NINGUEM").quemVeONome()).isEqualTo("NINGUEM");
		servico.apagar(semTermos, "1");
		assertThat(banco.get(1L).getApagadaEm()).isEqualTo(AGORA);
	}

	@Test
	void falarComAEquipeENoSuporte() {
		guardar(1, pergunta(1, 7, 5, 0, responder(1, 2L))).paraAEquipe();

		erro(catchThrowable(() -> servico.deNovo(simone, "1", new DeNovo("E agora?", null))), 422, "Para falar com a equipe, abra o Suporte.");
		verify(perguntas, never()).save(any());
		// Uma pergunta é sempre de uma aula.
		erro(catchThrowable(() -> servico.perguntar(simone, new NovaPergunta(null, null, "Oi?", null))), 404,
				"Este conteúdo não está mais no catálogo.");
	}

	@Test
	void aParticularSoApareceParaQuemPerguntou() {
		guardar(1, pergunta(1, 7, 2, 0, null)).paraAEquipe();
		guardar(2, pergunta(2, 8, 1, 0, null));
		when(perguntas.daAula(FEEDBACK, "a12")).thenReturn(List.copyOf(banco.values()));

		assertThat(servico.daAula(simone, FEEDBACK, "a12").perguntas()).extracting(PerguntaAoMentor::id).containsExactly("2", "1");
		assertThat(servico.daAula(lider(8, "Bruno Lima"), FEEDBACK, "a12").perguntas()).extracting(PerguntaAoMentor::id).containsExactly("2");
		assertThat(servico.daAula(equipe(3), FEEDBACK, "a12").perguntas()).extracting(PerguntaAoMentor::id).containsExactly("2");
		erro(catchThrowable(() -> servico.euTambem(lider(8, "Bruno Lima"), "1", true)), 404, "Esta pergunta não está mais na aula.");
	}

	@Test
	void oMentorNaoPerguntaNoProprioConteudoEAAulaDizQueEDele() {
		when(perguntas.daAula(FEEDBACK, "a12")).thenReturn(List.of());

		PerguntasDaAula aula = servico.daAula(juliana, FEEDBACK, "a12");

		assertThat(aula.suaAula()).isTrue();
		assertThat(aula.mentorResponde()).isTrue();
		assertThat(servico.daAula(simone, FEEDBACK, "a12").suaAula()).isFalse();
		erro(catchThrowable(() -> servico.perguntar(juliana, new NovaPergunta(FEEDBACK, "a12", "Oi?", null))), 422,
				"Este conteúdo é seu: as perguntas dele chegam em “Perguntas das aulas”.");
	}

	// ------------------------------------------------------------------ o nome

	@Test
	void oMentorSoVeONomeDeQuemEscolheuMostrar() {
		guardar(1, pergunta(1, 7, 3, 0, null));
		guardar(2, pergunta(2, 7, 2, 0, null)).mostrarNome(QuemVeONome.MENTOR);
		guardar(3, pergunta(3, 8, 1, 0, null)).mostrarNome(QuemVeONome.TODOS);
		esperando(1, 2, 3);

		assertThat(nomes(fila.doMentor(juliana, "abertas", null).itens())).containsExactly(null, "Simone Cardoso", "Bruno Lima");
		// A equipe só vê o nome de quem mostra a todos (e, nas perguntas a ela, também o e-mail).
		when(perguntas.semResposta()).thenReturn(List.copyOf(banco.values()));
		assertThat(nomes(fila.fila(null, null, null).itens())).containsExactly(null, null, "Bruno Lima");
		// Quem bloqueou o mentor não aparece para ele.
		when(consultas.quemVe(anyCollection(), eq(20L))).thenReturn(Set.of(8L));
		assertThat(nomes(fila.doMentor(juliana, "abertas", null).itens())).containsExactly(null, null, "Bruno Lima");
	}

	@Test
	void aEquipeVeQuemPerguntouAElaComOEmail() {
		guardar(1, new PerguntaDaAula(7L, COMUNIDADE, null, null, "Não recebi o certificado", null, "nao recebi", AGORA)).paraAEquipe();
		when(perguntas.semResposta()).thenReturn(List.copyOf(banco.values()));
		when(marcas.emails(List.of(7L))).thenReturn(Map.of(7L, "simone@exemplo.test"));

		ItemDaFila item = fila.fila("abertas", null, "equipe").itens().getFirst();

		assertThat(item.aula()).isNull();
		assertThat(item.particular()).isTrue();
		assertThat(item.perguntas().getFirst().autor().nome()).isEqualTo("Simone Cardoso");
		assertThat(item.perguntas().getFirst().autor().email()).isEqualTo("simone@exemplo.test");
		assertThat(fila.fila("abertas", null, "mentores").itens()).isEmpty();
	}

	@Test
	void mudarONomeValeParaAConversaInteira() {
		PerguntaDaAula primeira = guardar(1, pergunta(1, 7, 5, 0, responder(1, 2L)));
		guardar(2, pergunta(2, 7, 1, 0, null)).continuar(primeira, primeira);

		assertThat(servico.mostrarNome(simone, "2", "TODOS").quemVeONome()).isEqualTo("TODOS");

		assertThat(banco.values()).allMatch(p -> p.getQuemVeONome() == QuemVeONome.TODOS);
		erro(catchThrowable(() -> servico.mostrarNome(lider(8, "Bruno Lima"), "1", "TODOS")), 403, "Só quem perguntou escolhe quem vê o nome.");
		erro(catchThrowable(() -> servico.mostrarNome(simone, "1", "AMIGOS")), 422, "Escolha quem vê o seu nome.");
		guardar(3, pergunta(3, 7, 1, 0, null)).paraAEquipe();
		erro(catchThrowable(() -> servico.mostrarNome(simone, "3", "TODOS")), 422,
				"As perguntas à equipe são particulares: só você e a equipe veem.");
	}

	// ------------------------------------------------------------------ responder

	@Test
	void oMentorAssinaComONomeEAFotoEOAvisoDizQuemRespondeu() {
		guardar(1, pergunta(1, 7, 3, 1, null));
		when(marcas.quemMarcou(List.of(1L))).thenReturn(Map.of(1L, List.of(8L)));

		ItemDaFila item = fila.responderComoMentor(juliana, List.of("1"), "Comece pelo fato.");

		assertThat(item.daEquipe()).isFalse();
		assertThat(item.resposta().autor().nome()).isEqualTo("Juliana Ferraz");
		assertThat(item.resposta().autor().foto()).isEqualTo("https://s3/juliana.jpg");
		assertThat(item.resposta().podeCorrigir()).isTrue();
		verify(sino).daComunidade(7L, "comunidade:mentor:500", "Juliana Ferraz respondeu sua pergunta", "“Pergunta 1”",
				RegrasDaComunidade.linkDaAula(FEEDBACK, "a12", 1L), FEEDBACK);
		verify(sino).daComunidade(8L, "comunidade:mentor:500", "Juliana Ferraz respondeu uma pergunta que você também tinha",
				"“Pergunta 1”", RegrasDaComunidade.linkDaAula(FEEDBACK, "a12", 1L), FEEDBACK);
		verify(sino).resolvidoParaOMentor("mentor:pergunta:1");
	}

	@Test
	void oMentorSoRespondeOQueEDoConteudoDeleEEstaComEle() {
		guardar(1, pergunta(1, 7, 3, 0, null));
		guardar(2, pergunta(2, 7, 3, 0, null)).passar(DestinoDaPergunta.EQUIPE, "Juliana Ferraz", AGORA);

		erro(catchThrowable(() -> fila.responderComoMentor(rafael, List.of("1"), "Oi")), 404, "Esta pergunta não está mais na aula.");
		erro(catchThrowable(() -> fila.responderComoMentor(juliana, List.of("2"), "Oi")), 409,
				"Esta pergunta já está com a equipe da plataforma. Atualize a lista.");
		erro(catchThrowable(() -> fila.responderComoMentor(simone, List.of("1"), "Oi")), 403, "Esta tela é dos mentores.");
		erro(catchThrowable(() -> fila.doMentor(simone, null, null)), 403, "Esta tela é dos mentores.");
		assertThat(fila.esperandoOMentor(simone)).isZero();
		verify(respostas, never()).save(any());
	}

	@Test
	void umaRespostaNaoMisturaAParticularComAsDaAula() {
		guardar(1, pergunta(1, 7, 3, 0, null)).paraAEquipe();
		guardar(2, pergunta(2, 8, 3, 0, null));

		erro(catchThrowable(() -> fila.responder(List.of("1", "2"), "Oi")), 422,
				"Uma pergunta particular não divide a resposta com as que ficam na aula.");

		fila.responder(List.of("1"), "Já corrigimos.");
		verify(sino).daComunidade(7L, "comunidade:mentor:500", "A equipe respondeu sua pergunta", "“Pergunta 1”",
				"/portal-lider/minhas-perguntas?pergunta=1", FEEDBACK);
	}

	@Test
	void ninguemCorrigeARespostaDoOutro() {
		guardar(1, pergunta(1, 7, 5, 0, responder(1, 2L)));
		dadas.put(9L, respostaDoMentor(9, "a12", 2));

		erro(catchThrowable(() -> fila.corrigir("1", "Outra coisa")), 403, "Esta resposta é do mentor: só ele pode corrigir.");
		erro(catchThrowable(() -> fila.corrigirComoMentor(juliana, "9", "Outra coisa")), 403,
				"Esta resposta é da equipe: só ela pode corrigir.");
		assertThat(fila.corrigirComoMentor(juliana, "1", "Melhor assim.").resposta().texto()).isEqualTo("Melhor assim.");
		assertThat(fila.corrigir("9", "Corrigida.").resposta().editadaEm()).isEqualTo(AGORA);
		erro(catchThrowable(() -> fila.corrigirComoMentor(rafael, "1", "Oi")), 404, "Esta resposta não existe.");
	}

	// ------------------------------------------------------------------ passar adiante

	@Test
	void passarParaAEquipeTiraDaTelaDoMentorEContinuaNaAula() {
		PerguntaDaAula p = guardar(1, pergunta(1, 7, 3, 0, null));

		fila.passarParaAEquipe(juliana, "1");

		assertThat(p.getDestino()).isEqualTo(DestinoDaPergunta.EQUIPE);
		assertThat(p.isParticular()).isFalse();
		assertThat(p.getPassadaPor()).isEqualTo("Juliana Ferraz");
		assertThat(p.getChegouEm()).isEqualTo(AGORA);
		verify(sino).resolvidoParaOMentor("mentor:pergunta:1");
		erro(catchThrowable(() -> fila.passarParaAEquipe(juliana, "1")), 409,
				"Esta pergunta já está com a equipe da plataforma. Atualize a lista.");

		fila.passarParaOMentor("1");
		assertThat(p.getDestino()).isEqualTo(DestinoDaPergunta.MENTOR);
		verify(sino).doMentor(20L, "mentor:pergunta:1:passada:" + AGORA.getEpochSecond(), "A equipe passou uma pergunta para você",
				"Feedback que move, Situação e impacto: “Pergunta 1”", "/portal-lider/mentor?pergunta=1", FEEDBACK);
	}

	@Test
	void aEquipeSoPassaParaQuemPodeResponder() {
		guardar(1, new PerguntaDaAula(7L, COMUNIDADE, null, null, "Certificado?", null, "certificado", AGORA)).paraAEquipe();
		guardar(2, pergunta(2, 7, 3, 0, null)).paraAEquipe();
		comAcesso();

		erro(catchThrowable(() -> fila.passarParaOMentor("1")), 422, "Esta pergunta não é de uma aula: a equipe responde.");
		erro(catchThrowable(() -> fila.passarParaOMentor("2")), 422,
				"Nenhum mentor deste conteúdo tem acesso ainda. Crie o acesso em Conteúdos, Mentores.");
	}

	@Test
	void semMentorComAcessoAPerguntaEsperaAEquipe() {
		guardar(1, pergunta(1, 7, 3, 0, null));
		guardar(2, pergunta(2, 8, 3, 0, null)).paraAEquipe();
		when(perguntas.semResposta()).thenReturn(List.copyOf(banco.values()));

		assertThat(fila.esperando()).isEqualTo(new PerguntasEsperando(1, 1));
		comAcesso(acesso(2, 4, "Rafael Moura", 21L));
		assertThat(fila.esperando()).isEqualTo(new PerguntasEsperando(2, 0));
	}

	// ------------------------------------------------------------------ depois da resposta

	@Test
	void perguntarDeNovoContinuaAConversaComQuemRespondeu() {
		PerguntaDaAula primeira = guardar(1, pergunta(1, 7, 5, 0, null));
		primeira.mostrarNome(QuemVeONome.MENTOR);
		erro(catchThrowable(() -> servico.deNovo(simone, "1", new DeNovo("E se ele negar?", null))), 409,
				"Espere a resposta da sua última pergunta para perguntar de novo.");
		fila.responderComoMentor(juliana, List.of("1"), "Comece pelo fato.");

		PerguntaAoMentor conversa = servico.deNovo(simone, "1", new DeNovo("E se ele negar?", 40));

		assertThat(conversa.id()).isEqualTo("1");
		assertThat(conversa.continuacoes()).singleElement().satisfies(c -> {
			assertThat(c.texto()).isEqualTo("E se ele negar?");
			assertThat(c.noVideo()).isEqualTo(40);
			assertThat(c.quemVeONome()).isEqualTo("MENTOR");
			verify(sino).doMentor(20L, "mentor:pergunta:" + c.id(), "Uma dúvida continua depois da resposta",
					"Feedback que move, Situação e impacto: “E se ele negar?”", "/portal-lider/mentor?pergunta=" + c.id(), FEEDBACK);
			// Quem responde vê a conversa até ali.
			esperando(Long.parseLong(c.id()));
			PerguntaNaFila naFila = fila.doMentor(juliana, null, null).itens().getFirst().perguntas().getFirst();
			assertThat(naFila.antes()).singleElement().satisfies(a -> {
				assertThat(a.pergunta()).isEqualTo("Pergunta 1");
				assertThat(a.resposta()).isEqualTo("Comece pelo fato.");
				assertThat(a.autor().nome()).isEqualTo("Juliana Ferraz");
			});
		});
		erro(catchThrowable(() -> servico.deNovo(lider(8, "Bruno Lima"), "1", new DeNovo("Oi?", null))), 403,
				"Só quem perguntou pode continuar esta conversa.");
	}

	/** O plano dela acabou: a conversa continua na tela, e uma pergunta nova pede o plano, como na aula. */
	@Test
	void foraDoPlanoNinguemPerguntaNemContinua() {
		guardar(1, pergunta(1, 7, 5, 0, responder(1, 2L)));
		RegraNegocioException foraDoPlano = RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "Este conteúdo faz parte do plano Premium.");
		doThrow(foraDoPlano).when(acesso).exigir(simone, FEEDBACK);

		assertThat(catchThrowable(() -> servico.deNovo(simone, "1", new DeNovo("E se ele negar?", null)))).isSameAs(foraDoPlano);
		assertThat(catchThrowable(() -> servico.perguntar(simone, new NovaPergunta(FEEDBACK, "a12", "Como começo?", null)))).isSameAs(foraDoPlano);
		verify(perguntas, never()).save(any());
	}

	@Test
	void aConversaTemLimite() {
		PerguntaDaAula primeira = guardar(1, pergunta(1, 7, 50, 0, responder(1, 2L)));
		for (long i = 2; i <= RegrasDaComunidade.PERGUNTAS_POR_CONVERSA; i++) {
			guardar(i, pergunta(i, 7, 50 - i, 0, 1L)).continuar(primeira, primeira);
		}

		erro(catchThrowable(() -> servico.deNovo(simone, "1", new DeNovo("Mais uma?", null))), 409,
				"Esta conversa ficou longa. Faça uma pergunta nova na aula.");
	}

	@Test
	void resolveuMinhaDuvidaAvisaOMentorSoNaPrimeiraVez() {
		guardar(1, pergunta(1, 7, 5, 0, responder(1, 2L)));
		when(marcas.marcarResolveu(8L, 1L, AGORA)).thenReturn(true, false);
		when(marcas.recontarResolveu(1L)).thenReturn(1, 1, 0);
		PortalService.Pessoa bruno = lider(8, "Bruno Lima");

		assertThat(servico.resolveu(bruno, "1", true)).isEqualTo(new ResolveuFeito(1, true));
		servico.resolveu(bruno, "1", true);
		assertThat(servico.resolveu(bruno, "1", false)).isEqualTo(new ResolveuFeito(0, false));

		verify(sino).doMentor(20L, "mentor:resolveu:1", "Sua resposta resolveu uma dúvida", "“Pergunta 1”",
				"/portal-lider/mentor?resposta=1", FEEDBACK);
		verify(marcas).desmarcarResolveu(8L, 1L);
		erro(catchThrowable(() -> servico.resolveu(juliana, "1", true)), 403, "Esta resposta é sua.");
	}

	@Test
	void asRespondidasDoMentorTrazemAsDaEquipeSemQuemEscreveu() {
		guardar(1, pergunta(1, 7, 5, 0, 9L));
		dadas.put(9L, respostaDoMentor(9, "a12", 2));
		when(respostas.findByConteudoInAndRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(anyCollection(), any()))
			.thenReturn(List.copyOf(dadas.values()));

		FilaDoMentor tela = fila.doMentor(juliana, "respondidas", null);

		assertThat(tela.itens()).singleElement().satisfies(i -> {
			assertThat(i.resposta().autor().nome()).isEqualTo("Equipe da plataforma");
			assertThat(i.resposta().respondidaPor()).isNull();
			assertThat(i.resposta().podeCorrigir()).isFalse();
		});
		assertThat(tela.conteudos()).singleElement().satisfies(c -> assertThat(c.nome()).isEqualTo("Feedback que move"));
	}

	@Test
	void aParticularRespondidaPelaEquipeNaoApareceParaOMentor() {
		guardar(1, pergunta(1, 7, 5, 0, 9L)).paraAEquipe();
		guardar(2, pergunta(2, 8, 4, 0, 10L)).paraAEquipe();
		dadas.put(9L, respostaDoMentor(9, "a12", 2));
		// A equipe passou esta para o mentor, e ele respondeu.
		responder(10, 2L);
		// A resposta de quem saiu da plataforma: não há mais o que mostrar.
		responder(11, 2L);
		when(respostas.findByConteudoInAndRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(anyCollection(), any()))
			.thenReturn(List.copyOf(dadas.values()));

		assertThat(fila.doMentor(juliana, "respondidas", null).itens()).singleElement()
			.satisfies(i -> assertThat(i.perguntas()).extracting(PerguntaNaFila::id).containsExactly("2"));
	}

	// ------------------------------------------------------------------ apoio

	private void comAcesso(ComAcesso... lista) {
		when(acessos.comAcesso()).thenReturn(List.of(lista));
	}

	/** Uma pergunta de uma conta de teste, na mesma aula das outras. */
	private static PerguntaDaAula perguntaDeTeste() {
		return new PerguntaDaAula(9L, RegrasDaComunidade.TESTE, FEEDBACK, "a12", "Como começo?", null, "como comeco", AGORA.minusSeconds(3_600));
	}

	private static ComAcesso acesso(long id, long mentor, String nome, Long conta) {
		return new ComAcesso(id, mentor, nome, "mentor" + mentor + "@exemplo.test", conta, AvisoPorEmail.NA_HORA, Instant.EPOCH, null, false);
	}

	private static PortalService.Pessoa mentor(long conta, long id, String nome) {
		return new PortalService.Pessoa(conta, "mentor" + id + "@exemplo.test", nome, false, false, null, null, null, null, false, null,
				new MentoresDoPortal.ComoMentor(id, nome));
	}

	private PerguntaDaAula guardar(long id, PerguntaDaAula p) {
		ReflectionTestUtils.setField(p, "id", id);
		banco.put(id, p);
		return p;
	}

	/** Uma resposta já dada pelo mentor; devolve o id. */
	private Long responder(long id, Long mentor) {
		RespostaDoMentor r = RespostaDoMentor.doMentor(FEEDBACK, "a12", "Resposta " + id, AGORA.minusSeconds(3600), mentor, "Juliana Ferraz");
		ReflectionTestUtils.setField(r, "id", id);
		dadas.put(id, r);
		return id;
	}

	private void esperando(long... ids) {
		List<PerguntaDaAula> lista = java.util.Arrays.stream(ids).mapToObj(banco::get).toList();
		when(perguntas.esperandoOMentor(COMUNIDADE, Set.of(FEEDBACK))).thenReturn(lista);
	}

	private static List<String> nomes(List<ItemDaFila> itens) {
		return itens.stream().flatMap(i -> i.perguntas().stream()).map(p -> p.autor() == null ? null : p.autor().nome()).toList();
	}

}
