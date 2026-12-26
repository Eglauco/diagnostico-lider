package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.COMUNIDADE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.conversa;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.denuncia;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.equipe;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.lider;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.membro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.resposta;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.acesso.Usuario;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.comunidade.DenunciaDaComunidade.Alvo;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Contestar;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Decisao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.DecisaoDaContestacao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.DenunciaNoPainel;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Denunciar;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Moderacao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Plantao;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.portal.AvisosDoPortal;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.portal.ContasSuspensas;
import br.com.diagnosticolider.portal.PerfilDoPortal;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As denúncias: some na hora para quem denunciou (e para todos nos motivos graves, com o e-mail ao plantão), várias
 * pessoas numa denúncia só com o motivo e o prazo do mais grave, a decisão da equipe, a contestação em até 30 dias e os
 * avisos a quem publicou e a quem denunciou.
 */
class ModeracaoDaComunidadeTest {

	private static final Clock RELOGIO = Clock.fixed(AGORA, ZoneOffset.UTC);

	private final MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final ConsultasDaModeracao sql = mock(ConsultasDaModeracao.class);

	private final DenunciaDaComunidadeRepository denuncias = mock(DenunciaDaComunidadeRepository.class);

	private final ContestacaoDaComunidadeRepository contestacoes = mock(ContestacaoDaComunidadeRepository.class);

	private final PlantaoDaComunidadeRepository plantoes = mock(PlantaoDaComunidadeRepository.class);

	private final PostDaComunidadeRepository posts = mock(PostDaComunidadeRepository.class);

	private final RespostaDaComunidadeRepository respostas = mock(RespostaDaComunidadeRepository.class);

	private final AvisosDaComunidade avisos = mock(AvisosDaComunidade.class);

	private final PlantaoDaModeracao plantao = mock(PlantaoDaModeracao.class);

	private final QuemDaEquipe equipe = mock(QuemDaEquipe.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final PerguntaDaAulaRepository perguntas = mock(PerguntaDaAulaRepository.class);

	private final FilaDasPerguntas fila = mock(FilaDasPerguntas.class);

	private final ContasSuspensas suspensas = mock(ContasSuspensas.class);

	private final ModeracaoDasMensagens mensagens = mock(ModeracaoDasMensagens.class);

	private final EntradaNaComunidade entrada = new EntradaNaComunidade(membros, consultas, RELOGIO);

	private final PublicacoesDaComunidade publicacoes = new PublicacoesDaComunidade(posts, respostas, membros, perguntas, consultas, sql,
			catalogo, avisos);

	private final ModeracaoDaComunidade moderacao = new ModeracaoDaComunidade(entrada, consultas, sql, denuncias, contestacoes, plantoes,
			publicacoes, fila, suspensas, avisos, plantao, new NomesDasComunidades(), equipe, usuarios, mensagens);

	private final PortalService.Pessoa simone = lider(7, "Simone Cardoso");

	@BeforeEach
	void simoneNaValeNorte() {
		when(membros.findById(7L)).thenReturn(Optional.of(membro(7, "simone-cardoso-ab12", COMUNIDADE, true)));
		when(equipe.agora()).thenReturn(new QuemDaEquipe.Autor(5L, "Ana da Equipe"));
	}

	// ------------------------------------------------------------------ a denúncia

	@Test
	void variasPessoasViramUmaDenunciaComOMotivoEOPrazoDoMaisGrave() {
		Instant t0 = AGORA;
		DenunciaDaComunidade d = new DenunciaDaComunidade(1L, Alvo.POST, 31L, COMUNIDADE, 8L, MotivoDaDenuncia.VENDA, "Trecho", t0);
		assertThat(d.getPrazoEm()).isEqualTo(t0.plus(Duration.ofHours(24)));

		// Uma hora depois, assédio: mais grave, o mesmo prazo de 24 horas (conta o mais cedo).
		d.somar(MotivoDaDenuncia.ASSEDIO, 2, t0.plus(Duration.ofHours(1)));
		assertThat(d.motivo()).isEqualTo(MotivoDaDenuncia.ASSEDIO);
		assertThat(d.getPrazoEm()).isEqualTo(t0.plus(Duration.ofHours(24)));

		// Dez horas depois, violência contra a mulher: 6 horas a partir de agora.
		d.somar(MotivoDaDenuncia.MULHER, 3, t0.plus(Duration.ofHours(10)));
		assertThat(d.motivo()).isEqualTo(MotivoDaDenuncia.MULHER);
		assertThat(d.getPrazoEm()).isEqualTo(t0.plus(Duration.ofHours(16)));

		// Um motivo mais leve depois não muda o motivo nem o prazo; só conta a pessoa.
		d.somar(MotivoDaDenuncia.OUTRO, 4, t0.plus(Duration.ofHours(11)));
		assertThat(d.motivo()).isEqualTo(MotivoDaDenuncia.MULHER);
		assertThat(d.getPrazoEm()).isEqualTo(t0.plus(Duration.ofHours(16)));
		assertThat(d.getPessoas()).isEqualTo(4);

		assertThat(MotivoDaDenuncia.INTIMO.prazo()).isEqualTo(Duration.ofHours(2));
		assertThat(MotivoDaDenuncia.VIDA.prazo()).isEqualTo(Duration.ofHours(2));
		assertThat(MotivoDaDenuncia.values()).filteredOn(MotivoDaDenuncia::ocultaNaHora)
			.containsExactly(MotivoDaDenuncia.MENOR, MotivoDaDenuncia.INTIMO, MotivoDaDenuncia.VIDA, MotivoDaDenuncia.MULHER,
					MotivoDaDenuncia.CRIME);
		assertThat(MotivoDaDenuncia.values()).filteredOn(m -> !m.ocultaNaHora())
			.allSatisfy(m -> assertThat(m.prazo()).isEqualTo(Duration.ofHours(24)));
	}

	@Test
	void umMotivoComumEscondeSoParaQuemDenunciou() {
		PostDaComunidade post = conversa(31, 8L, 5);
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		DenunciaDaComunidade d = aberta(90L, post, MotivoDaDenuncia.VENDA);
		when(sql.ocultarPara(7L, "POST", 31L, AGORA)).thenReturn(true);
		when(sql.abrirDenuncia("POST", 31L, COMUNIDADE, 8L, MotivoDaDenuncia.VENDA, "Conversa 31", AGORA)).thenReturn(90L);
		when(sql.somarPessoa(90L, 7L, MotivoDaDenuncia.VENDA, "Vende curso no direct.", AGORA)).thenReturn(true);
		when(sql.pessoas(90L)).thenReturn(1);

		moderacao.denunciar(simone, new Denunciar("post", "31", "venda", " Vende curso no direct. "));

		verify(sql).ocultarPara(7L, "POST", 31L, AGORA);
		assertThat(d.getPessoas()).isEqualTo(1);
		assertThat(post.visivel()).isTrue();
		verify(plantao, never()).avisar(any(), anyString());
	}

	@Test
	void umMotivoGraveEscondeDeTodosNaHoraEAvisaOPlantao() {
		PostDaComunidade post = conversa(31, 8L, 5);
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		// Já havia uma denúncia de venda aberta: a de risco de vida soma nela e a torna grave.
		DenunciaDaComunidade d = aberta(90L, post, MotivoDaDenuncia.VENDA);
		when(sql.ocultarPara(7L, "POST", 31L, AGORA)).thenReturn(true);
		when(sql.abrirDenuncia(eq("POST"), eq(31L), eq(COMUNIDADE), eq(8L), eq(MotivoDaDenuncia.VIDA), anyString(), eq(AGORA))).thenReturn(90L);
		when(sql.somarPessoa(90L, 7L, MotivoDaDenuncia.VIDA, null, AGORA)).thenReturn(true);
		when(sql.pessoas(90L)).thenReturn(2);

		moderacao.denunciar(simone, new Denunciar("post", "31", "vida", null));

		assertThat(d.motivo()).isEqualTo(MotivoDaDenuncia.VIDA);
		assertThat(d.getPrazoEm()).isEqualTo(AGORA.plus(Duration.ofHours(2)));
		assertThat(d.getPessoas()).isEqualTo(2);
		assertThat(post.visivel()).isFalse();
		assertThat(post.getOcultoPor()).isEqualTo("SISTEMA");
		verify(plantao).avisar(d, RegrasDaComunidade.TITULO);
		verify(avisos).emRevisao(d);
	}

	// ------------------------------------------------------------------ as perguntas das aulas

	@Test
	void umaPerguntaDeOutraPessoaTambemSeDenuncia() {
		PerguntaDaAula p = DadosDeTeste.pergunta(60, 8, 5, 0, null);
		when(perguntas.findById(60L)).thenReturn(Optional.of(p));
		when(sql.ocultarPara(7L, "PERGUNTA", 60L, AGORA)).thenReturn(true);
		when(sql.abrirDenuncia("PERGUNTA", 60L, COMUNIDADE, 8L, MotivoDaDenuncia.APOSTAS, "Pergunta 60", AGORA)).thenReturn(95L);
		when(denuncias.travar(95L)).thenReturn(Optional.of(denuncia(95, Alvo.PERGUNTA, 60, 8, MotivoDaDenuncia.APOSTAS, 0)));
		when(sql.somarPessoa(95L, 7L, MotivoDaDenuncia.APOSTAS, null, AGORA)).thenReturn(true);

		moderacao.denunciar(simone, new Denunciar("pergunta", "60", "apostas", null));

		assertThat(p.visivel()).isTrue();
		// Se quem denunciou é o mentor da aula, a pergunta passa para a equipe.
		verify(fila).semOMentorQueDenunciou(simone, 60L);

		// A sua, a particular de outra pessoa e a de uma conta de teste: não.
		when(perguntas.findById(61L)).thenReturn(Optional.of(DadosDeTeste.pergunta(61, 7, 5, 0, null)));
		PerguntaDaAula particular = DadosDeTeste.pergunta(62, 8, 5, 0, null);
		particular.paraAEquipe();
		when(perguntas.findById(62L)).thenReturn(Optional.of(particular));
		when(perguntas.findById(63L)).thenReturn(Optional.of(new PerguntaDaAula(8L, RegrasDaComunidade.TESTE, "feedback-que-move", "a12", "Oi?", null,
				"oi", AGORA)));
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("pergunta", "61", "venda", null))), 403,
				"Você não pode denunciar o que você mesmo escreveu.");
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("pergunta", "62", "venda", null))), 404,
				"Esta pergunta não está mais na aula.");
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("pergunta", "63", "venda", null))), 404,
				"Esta pergunta não está mais na aula.");
	}

	/** Esconder a primeira leva as que a continuam; ao voltar, só voltam as que saíram junto. */
	@Test
	void aPrimeiraPerguntaSaiEVoltaComAsQueAContinuam() {
		PerguntaDaAula primeira = DadosDeTeste.pergunta(60, 8, 50, 0, 9L);
		PerguntaDaAula jaRemovida = DadosDeTeste.pergunta(61, 8, 40, 0, 9L);
		PerguntaDaAula ultima = DadosDeTeste.pergunta(62, 8, 5, 0, null);
		jaRemovida.continuar(primeira, primeira);
		ultima.continuar(primeira, primeira);
		jaRemovida.ocultar("MODERACAO", AGORA.minus(Duration.ofDays(1)));
		when(perguntas.findById(60L)).thenReturn(Optional.of(primeira));
		when(perguntas.findById(62L)).thenReturn(Optional.of(ultima));
		when(perguntas.conversaInteira(60L)).thenReturn(List.of(primeira, jaRemovida, ultima));

		publicacoes.ocultar(Alvo.PERGUNTA, 60L, "SISTEMA", AGORA);
		assertThat(List.of(primeira, ultima)).noneMatch(PerguntaDaAula::visivel);
		verify(avisos).perguntaSaiuDaFila(62L);
		// Removida pela equipe depois de escondida na hora: a hora é a mesma, e a conversa continua junta.
		publicacoes.ocultar(Alvo.PERGUNTA, 60L, "MODERACAO", AGORA.plusSeconds(600));
		assertThat(ultima.getOcultaPor()).isEqualTo("MODERACAO");

		assertThat(publicacoes.mostrar(Alvo.PERGUNTA, 60L, true, false, AGORA)).isFalse();
		assertThat(publicacoes.mostrar(Alvo.PERGUNTA, 60L, false, false, AGORA)).isTrue();
		assertThat(List.of(primeira, ultima)).allMatch(PerguntaDaAula::visivel);
		assertThat(jaRemovida.visivel()).isFalse();

		// A que continua sai sozinha.
		publicacoes.ocultar(Alvo.PERGUNTA, 62L, "MODERACAO", AGORA);
		assertThat(ultima.visivel()).isFalse();
		assertThat(primeira.visivel()).isTrue();
	}

	@Test
	void noPainelAPerguntaDizDeQueAulaE() {
		DenunciaDaComunidade d = denuncia(95, Alvo.PERGUNTA, 60, 8, MotivoDaDenuncia.CRIME, 1);
		DenunciaDaComunidade semAula = denuncia(96, Alvo.PERGUNTA, 61, 8, MotivoDaDenuncia.OUTRO, 1);
		when(denuncias.findBySituacaoOrderByPrazoEmAscIdAsc(DenunciaDaComunidade.Situacao.ABERTA)).thenReturn(List.of(d, semAula));
		when(perguntas.findAllById(List.of(60L, 61L)))
			.thenReturn(List.of(DadosDeTeste.pergunta(60, 8, 5, 0, null), DadosDeTeste.pergunta(61, 8, "a99", 5, 0, null)));
		when(catalogo.mapa()).thenReturn(Map.of("feedback-que-move", new CatalogoService.ConteudoNoMapa("Feedback que move", "Trilha",
				List.of(new CatalogoService.AulaNoMapa("a11", "Por que feedback"), new CatalogoService.AulaNoMapa("a12", "Situação e impacto")))));

		List<DenunciaNoPainel> lista = moderacao.denuncias(null);

		assertThat(lista).extracting(DenunciaNoPainel::tipo).containsOnly("pergunta");
		assertThat(lista).extracting(DenunciaNoPainel::onde).containsExactly("na aula 2 de Feedback que move", "numa aula de Feedback que move");
		assertThat(lista.getFirst().ocultoNaHora()).isTrue();
	}

	// ------------------------------------------------------------------ os avisos

	/** Quem publicou sabe que está em revisão, sem saber que alguém denunciou. Nas de criança, nada sai antes da decisão. */
	@Test
	void aRevisaoAvisaQuemPublicouSemFalarDeDenuncia() {
		AvisosDoPortal sino = mock(AvisosDoPortal.class);
		AvisosDaComunidade deVerdade = new AvisosDaComunidade(sino, consultas, RELOGIO);

		deVerdade.emRevisao(denuncia(90, Alvo.POST, 31, 8, MotivoDaDenuncia.INTIMO, 0));
		deVerdade.emRevisao(denuncia(91, Alvo.PERGUNTA, 60, 8, MotivoDaDenuncia.CRIME, 0));
		deVerdade.emRevisao(denuncia(92, Alvo.PERFIL, 8, 8, MotivoDaDenuncia.MENOR, 0));
		deVerdade.publicacaoVoltou(denuncia(92, Alvo.PERFIL, 8, 8, MotivoDaDenuncia.MENOR, 0));
		deVerdade.publicacaoVoltou(denuncia(93, Alvo.PERFIL, 8, 8, MotivoDaDenuncia.MULHER, 0));

		verify(sino).daComunidade(8L, "comunidade:moderacao:90:revisao", "Uma publicação sua está em revisão",
				"Ela saiu da comunidade enquanto a equipe confere se segue as regras. Avisamos aqui quando terminar.", "/portal-lider/comunidade",
				null);
		verify(sino).daComunidade(8L, "comunidade:moderacao:91:revisao", "Uma pergunta sua está em revisão",
				"Ela saiu da aula enquanto a equipe confere se segue as regras. Avisamos aqui quando terminar.", "/portal-lider/comunidade", null);
		verify(sino).daComunidade(8L, "comunidade:moderacao:93:voltou", "Seu perfil voltou para a comunidade",
				"A equipe reviu, e ele segue as regras.", "/portal-lider/comunidade", null);
		verifyNoMoreInteractions(sino);
	}

	@Test
	void quemDenunciouRecebeADecisaoEOMotivo() {
		AvisosDoPortal sino = mock(AvisosDoPortal.class);
		AvisosDaComunidade deVerdade = new AvisosDaComunidade(sino, consultas, RELOGIO);
		DenunciaDaComunidade removida = denuncia(90, Alvo.POST, 31, 8, MotivoDaDenuncia.ASSEDIO, 3);
		removida.remover(AGORA, 5L, "Ana da Equipe", "Só para nós.");
		removida.explicar("Fala de uma pessoa pelo nome.");
		DenunciaDaComunidade mantida = denuncia(91, Alvo.PERGUNTA, 60, 8, MotivoDaDenuncia.VENDA, 3);
		mantida.manter(AGORA, 5L, "Ana da Equipe", null);
		DenunciaDaComunidade explicada = denuncia(92, Alvo.PERFIL, 8, 8, MotivoDaDenuncia.FALSO, 3);
		explicada.manter(AGORA, 5L, "Ana da Equipe", null);
		explicada.explicar("Conferimos\ncom a pessoa");
		DenunciaDaComunidade mensagensRemovidas = denuncia(93, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.INVESTIDA, 3);
		mensagensRemovidas.remover(AGORA, 5L, "Ana da Equipe", null);

		deVerdade.decisaoParaQuemDenunciou(removida, List.of(7L, 9L));
		deVerdade.decisaoParaQuemDenunciou(mantida, List.of(7L));
		deVerdade.decisaoParaQuemDenunciou(explicada, List.of(7L));
		deVerdade.decisaoParaQuemDenunciou(mensagensRemovidas, List.of(7L));
		deVerdade.decisaoMudou(removida, List.of(7L));

		// A explicação da remoção é para quem publicou: quem denunciou recebe o motivo.
		for (long conta : List.of(7L, 9L)) {
			verify(sino).daComunidade(conta, "comunidade:denuncia:90", "Sua denúncia foi aceita",
					"Tiramos a publicação do ar. Motivo: Assédio ou ofensa a alguém.", "/portal-lider/comunidade", null);
		}
		verify(sino).daComunidade(7L, "comunidade:denuncia:91", "Revimos a sua denúncia",
				"Lemos a pergunta e a mantivemos na aula. Ela não descumpre as regras da comunidade. Para você, ela continua escondida. "
						+ "Se você discorda, fale com o Suporte.",
				"/portal-lider/suporte", null);
		verify(sino).daComunidade(7L, "comunidade:denuncia:92", "Revimos a sua denúncia",
				"Lemos o perfil e o mantivemos na comunidade. Conferimos com a pessoa. Para você, ele continua escondido. "
						+ "Se você discorda, fale com o Suporte.",
				"/portal-lider/suporte", null);
		// Numa conversa, ninguém descobre que a outra pessoa foi pausada.
		verify(sino).daComunidade(eq(7L), eq("comunidade:denuncia:93"), eq("Sua denúncia foi aceita"),
				eq("Lemos as mensagens que você marcou. Elas descumprem as regras da comunidade, e já agimos. Motivo: Cantada ou investida."),
				eq("/portal-lider/comunidade"), isNull());
		verify(sino).daComunidade(7L, "comunidade:denuncia:90:mudou", "Uma decisão sobre a sua denúncia mudou",
				"Quem publicou pediu a revisão, e a publicação voltou para a comunidade. Para você, ela continua escondida. "
						+ "Se você discorda, fale com o Suporte.",
				"/portal-lider/suporte", null);
	}

	@Test
	void umaRespostaEscondidaNaHoraSaiDaContagemDaConversa() {
		PostDaComunidade post = conversa(31, 8L, 5);
		RespostaDaComunidade r = resposta(40, 31, null, 9);
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		when(respostas.findById(40L)).thenReturn(Optional.of(r));
		when(sql.ocultarPara(7L, "RESPOSTA", 40L, AGORA)).thenReturn(true);
		when(sql.abrirDenuncia(eq("RESPOSTA"), eq(40L), eq(COMUNIDADE), eq(9L), eq(MotivoDaDenuncia.INTIMO), anyString(), eq(AGORA))).thenReturn(91L);
		when(denuncias.travar(91L)).thenReturn(Optional.of(denuncia(91, Alvo.RESPOSTA, 40, 9, MotivoDaDenuncia.INTIMO, 0)));
		when(sql.somarPessoa(91L, 7L, MotivoDaDenuncia.INTIMO, null, AGORA)).thenReturn(true);

		moderacao.denunciar(simone, new Denunciar("resposta", "40", "intimo", null));

		assertThat(r.visivel()).isFalse();
		verify(respostas).flush();
		verify(consultas).recontarRespostas(31L);
		verify(plantao).avisar(any(), eq(RegrasDaComunidade.TITULO));
	}

	@Test
	void aMesmaPessoaDuasVezesNoMesmoAlvoNaoContaDeNovo() {
		PostDaComunidade post = conversa(31, 8L, 5);
		post.ocultar("SISTEMA", AGORA);
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		when(consultas.ocultoPara(7L, "POST", 31L)).thenReturn(true);

		moderacao.denunciar(simone, new Denunciar("post", "31", "intimo", null));

		verify(sql, never()).ocultarPara(anyLong(), anyString(), anyLong(), any());
		verify(sql, never()).abrirDenuncia(anyString(), anyLong(), anyString(), anyLong(), any(), anyString(), any());
		verify(plantao, never()).avisar(any(), anyString());
	}

	@Test
	void naoSeDenunciaOQueESeuNemOQueNaoSeVe() {
		when(posts.findById(31L)).thenReturn(Optional.of(conversa(31, 7L, 5)));
		PostDaComunidade escondido = conversa(32, 8L, 5);
		escondido.ocultar("SISTEMA", AGORA);
		when(posts.findById(32L)).thenReturn(Optional.of(escondido));
		PostDaComunidade deOutra = conversa(33, 8L, 5);
		ReflectionTestUtils.setField(deOutra, "comunidade", "empresa-7");
		when(posts.findById(33L)).thenReturn(Optional.of(deOutra));
		PostDaComunidade ritual = DadosDeTeste.ritualFixado(34, 5);
		when(posts.findById(34L)).thenReturn(Optional.of(ritual));
		String conversa = "Esta conversa não existe mais ou não é desta comunidade.";

		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("post", "31", "venda", null))), 403,
				"Você não pode denunciar o que você mesmo escreveu.");
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("post", "32", "venda", null))), 404, conversa);
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("post", "33", "venda", null))), 404, conversa);
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("post", "34", "venda", null))), 422,
				"Este post é da própria comunidade. Se algo nele está errado, fale com o Suporte.");
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("post", "32", "falso", null))), 422,
				"Este motivo é só para perfis. Escolha outro.");
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("post", "32", "spam", null))), 422, "Escolha o que está errado.");
		erro(catchThrowable(() -> moderacao.denunciar(simone, new Denunciar("post", "32", "venda", "x".repeat(501)))), 422,
				"O que você quer contar pode ter até 500 caracteres.");
		erro(catchThrowable(() -> moderacao.denunciar(equipe(3), new Denunciar("post", "32", "venda", null))), 403,
				"Contas da equipe só leem a comunidade.");
		verify(sql, never()).ocultarPara(anyLong(), anyString(), anyLong(), any());
	}

	@Test
	void umPerfilFalsoDenunciadoGuardaONomeEALinhaNoTrecho() {
		MembroDaComunidade juliana = membro(8, "juliana-rocha-k3f9", COMUNIDADE, true);
		juliana.salvarPerfil("Coordenadora de logística", "", "[]", "[]", null, false, "", AGORA);
		when(membros.findByCodigo("juliana-rocha-k3f9")).thenReturn(Optional.of(juliana));
		when(consultas.cartoes(List.of(8L)))
			.thenReturn(Map.of(8L, new ConsultasDaComunidade.Cartao(8L, "juliana-rocha-k3f9", "Juliana Rocha", "", null, null)));
		when(sql.ocultarPara(7L, "PERFIL", 8L, AGORA)).thenReturn(true);
		when(sql.abrirDenuncia("PERFIL", 8L, COMUNIDADE, 8L, MotivoDaDenuncia.FALSO, "Juliana Rocha · Coordenadora de logística", AGORA))
			.thenReturn(92L);
		when(denuncias.travar(92L)).thenReturn(Optional.of(denuncia(92, Alvo.PERFIL, 8, 8, MotivoDaDenuncia.FALSO, 0)));
		when(sql.somarPessoa(92L, 7L, MotivoDaDenuncia.FALSO, null, AGORA)).thenReturn(true);

		moderacao.denunciar(simone, new Denunciar("perfil", "juliana-rocha-k3f9", "falso", null));

		verify(sql).abrirDenuncia("PERFIL", 8L, COMUNIDADE, 8L, MotivoDaDenuncia.FALSO, "Juliana Rocha · Coordenadora de logística", AGORA);
		assertThat(juliana.visivel()).isTrue();
	}

	// ------------------------------------------------------------------ o que cada um vê

	@Test
	void oQueVoceDenunciouSomeParaVoceNoMuralNoPerfilENosAvisos() {
		MuralDaComunidade mural = new MuralDaComunidade(entrada, new CartoesDaComunidade(consultas), consultas, posts, respostas, catalogo,
				avisos);
		PerfisDaComunidade perfis = new PerfisDaComunidade(entrada, new CartoesDaComunidade(consultas), consultas, membros, posts,
				mock(CertificadosDoPortal.class), mock(PerfilDoPortal.class), catalogo);
		when(posts.findById(31L)).thenReturn(Optional.of(conversa(31, 8L, 5)));
		when(consultas.ocultoPara(7L, "POST", 31L)).thenReturn(true);
		MembroDaComunidade juliana = membro(8, "juliana-rocha-k3f9", COMUNIDADE, true);
		when(membros.findByCodigo("juliana-rocha-k3f9")).thenReturn(Optional.of(juliana));
		when(consultas.ocultoPara(7L, "PERFIL", 8L)).thenReturn(true);

		erro(catchThrowable(() -> mural.post(simone, null, "31")), 404, "Esta conversa não existe mais ou não é desta comunidade.");
		erro(catchThrowable(() -> perfis.perfil(simone, null, "juliana-rocha-k3f9")), 404, "Este líder não está nesta comunidade.");

		// Um perfil escondido de todos some para os colegas, mas o dono ainda vê o seu.
		MembroDaComunidade bruno = membro(9, "bruno-carvalho-a1b2", COMUNIDADE, true);
		bruno.ocultar("MODERACAO", AGORA);
		when(membros.findByCodigo("bruno-carvalho-a1b2")).thenReturn(Optional.of(bruno));
		when(membros.findById(9L)).thenReturn(Optional.of(bruno));
		when(consultas.cartoes(any()))
			.thenReturn(Map.of(9L, new ConsultasDaComunidade.Cartao(9L, "bruno-carvalho-a1b2", "Bruno Carvalho", "", null, null)));
		erro(catchThrowable(() -> perfis.perfil(simone, null, "bruno-carvalho-a1b2")), 404, "Este líder não está nesta comunidade.");
		assertThat(perfis.perfil(lider(9, "Bruno Carvalho"), null, "bruno-carvalho-a1b2").membro().codigo()).isEqualTo("bruno-carvalho-a1b2");

		// E quem denunciou a conversa não recebe mais os avisos dela.
		AvisosDoPortal sino = mock(AvisosDoPortal.class);
		AvisosDaComunidade deVerdade = new AvisosDaComunidade(sino, consultas, RELOGIO);
		PostDaComunidade post = conversa(31, 8L, 5);
		when(consultas.seguidores(31L)).thenReturn(List.of(7L, 9L));
		when(consultas.quemOcultou("POST", 31L)).thenReturn(java.util.Set.of(7L));
		when(consultas.naComunidade(java.util.Set.of(8L, 9L), COMUNIDADE)).thenReturn(java.util.Set.of(8L, 9L));
		deVerdade.respostaNova(post, 10L);
		verify(sino).daComunidade(eq(8L), anyString(), anyString(), anyString(), anyString(), any());
		verify(sino).daComunidade(eq(9L), anyString(), anyString(), anyString(), anyString(), any());
		verify(sino, never()).daComunidade(eq(7L), anyString(), anyString(), anyString(), anyString(), any());
	}

	// ------------------------------------------------------------------ a decisão

	@Test
	void manterDevolveOQueEstavaEscondidoNaHora() {
		PostDaComunidade post = conversa(31, 8L, 5);
		post.ocultar("SISTEMA", AGORA.minusSeconds(3600));
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 8, MotivoDaDenuncia.VIDA, 1);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));
		when(sql.quemDenunciou(90L)).thenReturn(List.of(7L, 9L));

		moderacao.decidir("90", new Decisao("manter", "  Era um pedido de ajuda: a equipe falou com a pessoa. ", null, " Ela pedia ajuda. "));

		assertThat(post.visivel()).isTrue();
		assertThat(d.getSituacao()).isEqualTo(DenunciaDaComunidade.Situacao.MANTIDO);
		assertThat(d.getDecididaEm()).isEqualTo(AGORA);
		assertThat(d.getDecididaPor()).isEqualTo("Ana da Equipe");
		assertThat(d.getNotaDaDecisao()).isEqualTo("Era um pedido de ajuda: a equipe falou com a pessoa.");
		assertThat(d.getExplicacao()).isEqualTo("Ela pedia ajuda.");
		assertThat(d.getContestavelAte()).isNull();
		verify(avisos, never()).publicacaoRemovida(any());
		// Quem publicou sabe que voltou; quem denunciou, a decisão e o motivo dela.
		verify(avisos).publicacaoVoltou(d);
		verify(avisos).decisaoParaQuemDenunciou(d, List.of(7L, 9L));

		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("remover", null, null, null))), 409, "Esta denúncia já foi decidida. Atualize a lista.");

		// Nas decididas, o painel mostra quando, quem e a nota.
		when(denuncias.findBySituacaoNotAndDecididaEmGreaterThanEqualOrderByDecididaEmDescIdDesc(DenunciaDaComunidade.Situacao.ABERTA,
				AGORA.minus(Duration.ofDays(90)))).thenReturn(List.of(d));
		DenunciaNoPainel decidida = moderacao.denuncias("decididas").getFirst();
		assertThat(decidida.situacao()).isEqualTo("mantido");
		assertThat(decidida.decididaEm()).isEqualTo(AGORA);
		assertThat(decidida.decididaPor()).isEqualTo("Ana da Equipe");
		assertThat(decidida.notaDaDecisao()).isEqualTo("Era um pedido de ajuda: a equipe falou com a pessoa.");
	}

	@Test
	void removerTiraDoArParaTodosEAvisaOAutorComAJanelaDaContestacao() {
		PostDaComunidade post = conversa(31, 8L, 5);
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 8, MotivoDaDenuncia.ASSEDIO, 3);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));

		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("apagar", null, null, null))), 400, "Escolha manter ou remover.");
		moderacao.decidir("90", new Decisao("remover", null, null, null));

		assertThat(post.visivel()).isFalse();
		assertThat(post.getOcultoPor()).isEqualTo("MODERACAO");
		assertThat(d.getSituacao()).isEqualTo(DenunciaDaComunidade.Situacao.REMOVIDO);
		assertThat(d.getContestavelAte()).isEqualTo(AGORA.plus(Duration.ofDays(30)));
		verify(avisos).publicacaoRemovida(d);
		verify(avisos).decisaoParaQuemDenunciou(d, List.of());
	}

	@Test
	void aExplicacaoTemLimiteEChegaAQuemPublicou() {
		when(posts.findById(31L)).thenReturn(Optional.of(conversa(31, 7L, 5)));
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 7, MotivoDaDenuncia.ASSEDIO, 3);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));
		when(denuncias.findById(90L)).thenReturn(Optional.of(d));

		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("remover", null, null, "x".repeat(301)))), 422,
				"A explicação pode ter até 300 caracteres.");
		moderacao.decidir("90", new Decisao("remover", "Só para nós.", null, "Fala de uma pessoa da equipe pelo nome."));

		assertThat(moderacao.decisao(simone, "90").explicacao()).isEqualTo("Fala de uma pessoa da equipe pelo nome.");
	}

	/** A equipe manteve, mas a pessoa foi suspensa nesse meio tempo: o que ela publicou só volta com ela. */
	@Test
	void oQueEDeUmaContaSuspensaNaoVoltaAntesDela() {
		PostDaComunidade post = conversa(31, 8L, 5);
		post.ocultar("SISTEMA", AGORA.minusSeconds(3600));
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		when(suspensas.suspensas(List.of(8L))).thenReturn(Set.of(8L));
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 8, MotivoDaDenuncia.VIDA, 1);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));

		moderacao.decidir("90", new Decisao("manter", null, null, null));

		assertThat(post.visivel()).isFalse();
		assertThat(post.getOcultoPor()).isEqualTo("SUSPENSAO");
		verify(avisos, never()).publicacaoVoltou(any());

		// O painel diz que quem escreveu está suspenso.
		when(denuncias.findBySituacaoOrderByPrazoEmAscIdAsc(DenunciaDaComunidade.Situacao.ABERTA)).thenReturn(List.of(d));
		assertThat(moderacao.denuncias(null).getFirst().autor().suspensa()).isTrue();
	}

	@Test
	void removerMensagensPedeOPrazoDaPausaEPassaParaAsMensagens() {
		DenunciaDaComunidade d = denuncia(90, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.INVESTIDA, 3);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));

		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("remover", null, null, null))), 422,
				"Escolha por quanto tempo a pessoa fica sem trocar mensagens.");
		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("remover", null, "15", null))), 422,
				"Escolha por quanto tempo a pessoa fica sem trocar mensagens.");
		verify(mensagens, never()).remover(anyLong(), anyLong(), any());

		moderacao.decidir("90", new Decisao("remover", null, "7", null));

		verify(mensagens).remover(90L, 8L, AGORA.plus(Duration.ofDays(7)));
		assertThat(d.getSituacao()).isEqualTo(DenunciaDaComunidade.Situacao.REMOVIDO);
		assertThat(d.pausadaAte()).isEqualTo(AGORA.plus(Duration.ofDays(7)));
		// Quem foi pausado recebe o aviso, com o pedido de revisão.
		verify(avisos).publicacaoRemovida(d);
	}

	@Test
	void umaPausaMaisLongaQueJaValiaContinuaValendo() {
		DenunciaDaComunidade d = denuncia(90, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.VENDA, 1);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));
		when(sql.pausaQueVale(8L, AGORA)).thenReturn(AGORA.plus(Duration.ofDays(20)));

		moderacao.decidir("90", new Decisao("remover", null, "7", null));

		verify(mensagens).remover(90L, 8L, AGORA.plus(Duration.ofDays(20)));
		assertThat(d.pausadaAte()).isEqualTo(AGORA.plus(Duration.ofDays(7)));
	}

	@Test
	void aPausaAcabaNoPrazoOuQuandoAEquipeLibera() {
		DenunciaDaComunidade d = denuncia(90, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.VENDA, 1);
		assertThat(d.pausada(AGORA)).isFalse();
		d.remover(AGORA, 5L, "Ana da Equipe", null);
		d.pausar(PausaDasMensagens.SETE_DIAS);
		assertThat(d.pausada(AGORA.plus(Duration.ofDays(6)))).isTrue();
		assertThat(d.pausada(AGORA.plus(Duration.ofDays(7)))).isFalse();

		d.pausar(PausaDasMensagens.SEM_PRAZO);
		assertThat(d.pausada(AGORA.plus(Duration.ofDays(3_650)))).isTrue();
		d.liberar(AGORA.plus(Duration.ofDays(2)), "Bia da Equipe");
		assertThat(d.pausada(AGORA.plus(Duration.ofDays(3)))).isFalse();
		assertThat(d.getLiberadaPor()).isEqualTo("Bia da Equipe");
	}

	@Test
	void aContestacaoAceitaAcabaComAPausaEDeixaAOutraSeHouver() {
		DenunciaDaComunidade d = denuncia(90, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.VENDA, 1);
		d.remover(AGORA.minus(Duration.ofHours(3)), 5L, "Ana da Equipe", null);
		d.pausar(PausaDasMensagens.TRINTA_DIAS);
		ContestacaoDaComunidade ct = new ContestacaoDaComunidade(90L, "Foi um engano.", AGORA.minus(Duration.ofHours(1)));
		when(contestacoes.travar(4L)).thenReturn(Optional.of(ct));
		when(denuncias.findById(90L)).thenReturn(Optional.of(d));
		when(sql.pausaQueVale(8L, AGORA)).thenReturn(null);

		moderacao.decidirContestacao("4", new ModeracaoDtos.DecisaoDaContestacao("restaurar"));

		verify(mensagens).liberar(8L, null);
		assertThat(d.getLiberadaEm()).isEqualTo(AGORA);
		assertThat(d.getLiberadaPor()).isEqualTo("Ana da Equipe");
		verify(avisos).contestacaoDecidida(d, true, null);
	}

	@Test
	void comOutraPausaValendoNinguemDizQueAPessoaJaPodeConversar() {
		PortalService.Pessoa juliana = lider(8, "Juliana Rocha");
		DenunciaDaComunidade d = denuncia(90, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.VENDA, 1);
		d.remover(AGORA.minus(Duration.ofHours(3)), 5L, "Ana da Equipe", null);
		d.pausar(PausaDasMensagens.SETE_DIAS);
		when(denuncias.findById(90L)).thenReturn(Optional.of(d));
		Instant propria = d.pausadaAte();

		// Só a desta decisão: não há outra para contar.
		when(sql.pausaQueVale(8L, AGORA)).thenReturn(propria);
		assertThat(moderacao.decisao(juliana, "90").outraPausaAte()).isNull();

		// Uma mais longa, de outra decisão.
		Instant outra = AGORA.plus(Duration.ofDays(30));
		when(sql.pausaQueVale(8L, AGORA)).thenReturn(outra);
		assertThat(moderacao.decisao(juliana, "90").outraPausaAte()).isEqualTo(outra);

		// A contestação desfaz esta, e a outra continua: o aviso diz até quando.
		when(contestacoes.travar(4L)).thenReturn(Optional.of(new ContestacaoDaComunidade(90L, "Foi um engano.", AGORA.minus(Duration.ofHours(1)))));
		moderacao.decidirContestacao("4", new ModeracaoDtos.DecisaoDaContestacao("restaurar"));
		verify(mensagens).liberar(8L, outra);
		verify(avisos).contestacaoDecidida(d, true, outra);

		AvisosDoPortal sino = mock(AvisosDoPortal.class);
		new AvisosDaComunidade(sino, consultas, RELOGIO).contestacaoDecidida(d, true, outra);
		verify(sino).daComunidade(eq(8L), eq("comunidade:moderacao:90:contestacao"), eq("Desfizemos uma decisão sobre as suas mensagens"),
				startsWith("Revimos a decisão com o que você explicou e a desfizemos. Outra decisão ainda vale: as suas mensagens ficam pausadas até "),
				eq("/portal-lider/comunidade/moderacao/90"), isNull());
	}

	@Test
	void aFilaDizSeQuemFoiDenunciadoNasMensagensEstaContido() {
		DenunciaDaComunidade d = denuncia(90, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.VENDA, 3);
		when(denuncias.findBySituacaoOrderByPrazoEmAscIdAsc(DenunciaDaComunidade.Situacao.ABERTA)).thenReturn(List.of(d));
		when(sql.quantasMensagens(List.of(90L))).thenReturn(Map.of(90L, 4));

		assertThat(moderacao.denuncias(null).getFirst().ocultoNaHora()).isFalse();
		when(mensagens.contidas(List.of(8L))).thenReturn(Set.of(8L));

		DenunciaNoPainel n = moderacao.denuncias(null).getFirst();
		assertThat(n.ocultoNaHora()).isTrue();
		assertThat(n.tipo()).isEqualTo("mensagens");
		assertThat(n.mensagens()).isEqualTo(4);
	}

	@Test
	void manterMensagensSoSoltaAPessoa() {
		DenunciaDaComunidade d = denuncia(90, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.VENDA, 3);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));

		moderacao.decidir("90", new Decisao("manter", null, "7", null));

		verify(mensagens).manter(8L);
		verify(mensagens, never()).remover(anyLong(), anyLong(), any());
		verify(avisos, never()).publicacaoRemovida(any());
		assertThat(d.pausadaAte()).isNull();
	}

	@Test
	void oAvisoDaRemocaoTrazOMotivoOPrazoEOLinkDaDecisao() {
		AvisosDoPortal sino = mock(AvisosDoPortal.class);
		AvisosDaComunidade deVerdade = new AvisosDaComunidade(sino, consultas, RELOGIO);
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 8, MotivoDaDenuncia.ASSEDIO, 3);
		d.remover(AGORA, 5L, "Ana da Equipe", null);

		deVerdade.publicacaoRemovida(d);
		deVerdade.contestacaoDecidida(d, true, null);

		verify(sino).daComunidade(8L, "comunidade:moderacao:90:removido", "Removemos uma publicação sua",
				"Motivo: Assédio ou ofensa a alguém. Se você discorda, peça para revermos até 14 de janeiro de 2027, às 12h.",
				"/portal-lider/comunidade/moderacao/90", null);
		verify(sino).daComunidade(8L, "comunidade:moderacao:90:contestacao", "Sua publicação voltou para a comunidade",
				"Revimos a decisão com o que você explicou e desfizemos a remoção.", "/portal-lider/comunidade/moderacao/90", null);
	}

	// ------------------------------------------------------------------ a contestação

	@Test
	void oAutorContestaUmaVezAteTrintaDiasDepoisDaDecisao() {
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 7, MotivoDaDenuncia.VENDA, 30);
		d.remover(AGORA.minus(Duration.ofDays(30)).plus(Duration.ofHours(1)), 5L, "Ana da Equipe", null);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));
		when(denuncias.findById(90L)).thenReturn(Optional.of(d));

		Moderacao pagina = moderacao.decisao(simone, "90");
		assertThat(pagina.podeContestar()).isTrue();
		assertThat(pagina.motivoNome()).isEqualTo("Venda, spam ou golpe");
		assertThat(pagina.decisao()).isEqualTo("removido");
		assertThat(pagina.situacao()).isEqualTo("REMOVIDO");
		assertThat(pagina.motivo()).isEqualTo("venda");
		assertThat(pagina.alvo()).isEqualTo("post");
		assertThat(pagina.contestavelAte()).isEqualTo(AGORA.plus(Duration.ofHours(1)));
		assertThat(pagina.contestacao()).isNull();

		erro(catchThrowable(() -> moderacao.contestar(simone, new Contestar("90", "  "))), 422, "Conte por que a decisão deveria mudar.");
		moderacao.contestar(simone, new Contestar("90", " Eu indiquei um livro, não vendi nada. "));

		ArgumentCaptor<ContestacaoDaComunidade> salva = ArgumentCaptor.forClass(ContestacaoDaComunidade.class);
		verify(contestacoes).save(salva.capture());
		assertThat(salva.getValue().getArgumento()).isEqualTo("Eu indiquei um livro, não vendi nada.");
		assertThat(salva.getValue().prazo()).isEqualTo(AGORA.plus(Duration.ofHours(24)));

		when(contestacoes.findByDenunciaId(90L)).thenReturn(Optional.of(salva.getValue()));
		erro(catchThrowable(() -> moderacao.contestar(simone, new Contestar("90", "De novo."))), 409, "Você já pediu para revermos esta decisão.");
		assertThat(moderacao.decisao(simone, "90").podeContestar()).isFalse();
		assertThat(moderacao.decisao(simone, "90").contestacao().situacao()).isEqualTo("ABERTA");
		assertThat(moderacao.decisao(simone, "90").contestacao().criadaEm()).isEqualTo(AGORA);
		assertThat(moderacao.decisao(simone, "90").contestacao().decididaEm()).isNull();
	}

	@Test
	void depoisDosTrintaDiasOuDeOutraPessoaNaoDaParaContestar() {
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 7, MotivoDaDenuncia.VENDA, 30);
		d.remover(AGORA.minus(Duration.ofDays(30)).minus(Duration.ofHours(1)), 5L, "Ana da Equipe", null);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));
		when(denuncias.findById(90L)).thenReturn(Optional.of(d));
		DenunciaDaComunidade aberta = denuncia(91, Alvo.POST, 32, 7, MotivoDaDenuncia.VENDA, 1);
		when(denuncias.findById(91L)).thenReturn(Optional.of(aberta));
		when(denuncias.travar(91L)).thenReturn(Optional.of(aberta));

		erro(catchThrowable(() -> moderacao.contestar(simone, new Contestar("90", "Não vendi nada."))), 409,
				"O prazo para pedir a revisão acabou: eram 30 dias depois da decisão.");
		assertThat(moderacao.decisao(simone, "90").podeContestar()).isFalse();
		// Quem não escreveu e a equipe: 404.
		erro(catchThrowable(() -> moderacao.decisao(lider(8, "Juliana Rocha"), "90")), 404, "Não achamos esta decisão.");
		erro(catchThrowable(() -> moderacao.decisao(equipe(3), "90")), 404, "Não achamos esta decisão.");
		// A ainda aberta nem o autor vê: ele não fica sabendo que alguém denunciou.
		erro(catchThrowable(() -> moderacao.decisao(simone, "91")), 404, "Não achamos esta decisão.");
		erro(catchThrowable(() -> moderacao.contestar(simone, new Contestar("91", "Não vendi nada."))), 404,
				"Não achamos esta decisão.");
		erro(catchThrowable(() -> moderacao.contestar(lider(8, "Juliana Rocha"), new Contestar("90", "Oi"))), 404, "Não achamos esta decisão.");
		verify(contestacoes, never()).save(any());
	}

	@Test
	void restaurarDevolveAPublicacaoEAvisaOAutor() {
		PostDaComunidade post = conversa(31, 7L, 30);
		post.ocultar("MODERACAO", AGORA.minus(Duration.ofHours(3)));
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 7, MotivoDaDenuncia.VENDA, 30);
		d.remover(AGORA.minus(Duration.ofHours(3)), 5L, "Ana da Equipe", null);
		when(denuncias.findById(90L)).thenReturn(Optional.of(d));
		ContestacaoDaComunidade ct = new ContestacaoDaComunidade(90L, "Não vendi nada.", AGORA.minus(Duration.ofHours(2)));
		ReflectionTestUtils.setField(ct, "id", 300L);
		when(contestacoes.travar(300L)).thenReturn(Optional.of(ct));
		when(sql.quemDenunciou(90L)).thenReturn(List.of(8L));

		erro(catchThrowable(() -> moderacao.decidirContestacao("300", new DecisaoDaContestacao("apagar"))), 400,
				"Escolha restaurar ou manter a decisão.");
		moderacao.decidirContestacao("300", new DecisaoDaContestacao("restaurar"));

		assertThat(post.visivel()).isTrue();
		assertThat(ct.getSituacao()).isEqualTo(ContestacaoDaComunidade.Situacao.RESTAURADO);
		assertThat(ct.getDecididaPor()).isEqualTo("Ana da Equipe");
		verify(avisos).contestacaoDecidida(d, true, null);
		// A decisão mudou: quem denunciou também fica sabendo.
		verify(avisos).decisaoMudou(d, List.of(8L));
		assertThat(ModeracaoDaComunidade.situacao(d, ct)).isEqualTo("restaurado");
		erro(catchThrowable(() -> moderacao.decidirContestacao("300", new DecisaoDaContestacao("manter"))), 409,
				"Esta contestação já foi decidida. Atualize a lista.");
	}

	@Test
	void manterAContestacaoDeixaAPublicacaoForaDoAr() {
		PostDaComunidade post = conversa(31, 7L, 30);
		post.ocultar("MODERACAO", AGORA.minus(Duration.ofHours(3)));
		when(posts.findById(31L)).thenReturn(Optional.of(post));
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 7, MotivoDaDenuncia.VENDA, 30);
		d.remover(AGORA.minus(Duration.ofHours(3)), 5L, "Ana da Equipe", null);
		when(denuncias.findById(90L)).thenReturn(Optional.of(d));
		ContestacaoDaComunidade ct = new ContestacaoDaComunidade(90L, "Não vendi nada.", AGORA.minus(Duration.ofHours(2)));
		when(contestacoes.travar(300L)).thenReturn(Optional.of(ct));

		moderacao.decidirContestacao("300", new DecisaoDaContestacao("manter"));

		assertThat(post.visivel()).isFalse();
		verify(avisos).contestacaoDecidida(d, false, null);
		verify(avisos, never()).decisaoMudou(any(), any());
		assertThat(ModeracaoDaComunidade.situacao(d, ct)).isEqualTo("removido");
	}

	// ------------------------------------------------------------------ o painel

	@Test
	void oPainelMostraAsDenunciasComOndeEstavaAsNotasEQuemEscreveu() {
		PostDaComunidade post = conversa(31, 8L, 5);
		ReflectionTestUtils.setField(post, "conteudo", "delegar-sem-medo");
		DenunciaDaComunidade grave = denuncia(90, Alvo.POST, 31, 8, MotivoDaDenuncia.INTIMO, 1);
		DenunciaDaComunidade comum = denuncia(91, Alvo.RESPOSTA, 40, 9, MotivoDaDenuncia.OUTRO, 2);
		when(denuncias.findBySituacaoOrderByPrazoEmAscIdAsc(DenunciaDaComunidade.Situacao.ABERTA)).thenReturn(List.of(grave, comum));
		when(respostas.findAllById(List.of(40L))).thenReturn(List.of(resposta(40, 32, null, 9)));
		when(posts.findAllById(any())).thenReturn(List.of(post, conversa(32, 8L, 9)));
		when(catalogo.mapa()).thenReturn(Map.of("delegar-sem-medo", new CatalogoService.ConteudoNoMapa("Delegar sem medo", "Trilha", List.of())));
		when(consultas.cartoes(List.of(8L, 9L))).thenReturn(Map.of(8L, new ConsultasDaComunidade.Cartao(8L, "juliana-rocha-k3f9", "Juliana Rocha",
				"", null, null), 9L, new ConsultasDaComunidade.Cartao(9L, "bruno-carvalho-a1b2", "Bruno Carvalho", "", null, null)));
		when(sql.notas(List.of(90L, 91L))).thenReturn(Map.of(91L, List.of("Expôs um colega pelo nome.")));

		List<DenunciaNoPainel> lista = moderacao.denuncias(null);

		assertThat(lista).hasSize(2);
		DenunciaNoPainel primeira = lista.getFirst();
		assertThat(primeira.motivo()).isEqualTo("intimo");
		assertThat(primeira.motivoNome()).isEqualTo("Conteúdo íntimo ou sexual");
		assertThat(primeira.tipo()).isEqualTo("post");
		assertThat(primeira.onde()).isEqualTo("em Delegar sem medo");
		assertThat(primeira.ocultoNaHora()).isTrue();
		assertThat(primeira.comunidade()).isEqualTo(RegrasDaComunidade.TITULO);
		assertThat(primeira.autor().nome()).isEqualTo("Juliana Rocha");
		assertThat(primeira.prazo()).isEqualTo(AGORA.minus(Duration.ofHours(1)).plus(Duration.ofHours(2)));
		assertThat(primeira.situacao()).isEqualTo("aberta");
		assertThat(primeira.notas()).isEmpty();
		DenunciaNoPainel segunda = lista.get(1);
		assertThat(segunda.tipo()).isEqualTo("comentario");
		assertThat(segunda.onde()).isEqualTo("no mural");
		assertThat(segunda.ocultoNaHora()).isFalse();
		assertThat(segunda.notas()).containsExactly("Expôs um colega pelo nome.");
		assertThat(segunda.autor().codigo()).isEqualTo("bruno-carvalho-a1b2");
	}

	@Test
	void oPlantaoSoComQuemEstaAtivoNoPainel() {
		PlantaoDaComunidade linha = new PlantaoDaComunidade(null, null);
		when(plantoes.findById(1)).thenReturn(Optional.of(linha));
		Usuario ana = new Usuario("Ana da Equipe", "ana@exemplo.test", "x", AGORA);
		Usuario bia = new Usuario("Bia da Equipe", "bia@exemplo.test", "x", AGORA);
		bia.desativar(AGORA);
		when(usuarios.findByEmailIgnoreCase("ana@exemplo.test")).thenReturn(Optional.of(ana));
		when(usuarios.findByEmailIgnoreCase("bia@exemplo.test")).thenReturn(Optional.of(bia));

		erro(catchThrowable(() -> moderacao.salvarPlantao(new Plantao(" ", null))), 422, "Escolha quem fica de titular no plantão.");
		erro(catchThrowable(() -> moderacao.salvarPlantao(new Plantao("bia@exemplo.test", null))), 422,
				"Este e-mail não é de ninguém ativo no painel.");
		erro(catchThrowable(() -> moderacao.salvarPlantao(new Plantao("ana@exemplo.test", "ANA@exemplo.test"))), 422,
				"A substituta precisa ser outra pessoa da equipe.");
		erro(catchThrowable(() -> moderacao.salvarPlantao(new Plantao("ana@exemplo.test", "ninguem@exemplo.test"))), 422,
				"Este e-mail não é de ninguém ativo no painel.");

		assertThat(moderacao.salvarPlantao(new Plantao(" Ana@Exemplo.test ", ""))).isEqualTo(new Plantao("ana@exemplo.test", null));
		assertThat(moderacao.plantao()).isEqualTo(new Plantao("ana@exemplo.test", null));
	}

	/** A denúncia aberta do post, que o banco devolve travada. */
	private DenunciaDaComunidade aberta(long id, PostDaComunidade post, MotivoDaDenuncia motivo) {
		DenunciaDaComunidade d = denuncia(id, Alvo.POST, post.getId(), post.getAutorId(), motivo, 0);
		ReflectionTestUtils.setField(d, "pessoas", 0);
		when(denuncias.travar(id)).thenReturn(Optional.of(d));
		return d;
	}

}
