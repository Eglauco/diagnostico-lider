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
import br.com.diagnosticolider.portal.PerfilDoPortal;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As denúncias: some na hora para quem denunciou (e para todos nos motivos graves, com o e-mail ao plantão), várias
 * pessoas numa denúncia só com o motivo e o prazo do mais grave, a decisão da equipe, a contestação em até 24 horas e
 * os avisos ao autor.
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

	private final ModeracaoDasMensagens mensagens = mock(ModeracaoDasMensagens.class);

	private final EntradaNaComunidade entrada = new EntradaNaComunidade(membros, consultas, RELOGIO);

	private final ModeracaoDaComunidade moderacao = new ModeracaoDaComunidade(entrada, consultas, sql, denuncias, contestacoes, plantoes,
			posts, respostas, membros, catalogo, avisos, plantao, new NomesDasComunidades(), equipe, usuarios, mensagens);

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
			.containsExactly(MotivoDaDenuncia.MENOR, MotivoDaDenuncia.INTIMO, MotivoDaDenuncia.VIDA, MotivoDaDenuncia.MULHER);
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

		moderacao.decidir("90", new Decisao("manter", "  Era um pedido de ajuda: a equipe falou com a pessoa. ", null));

		assertThat(post.visivel()).isTrue();
		assertThat(d.getSituacao()).isEqualTo(DenunciaDaComunidade.Situacao.MANTIDO);
		assertThat(d.getDecididaEm()).isEqualTo(AGORA);
		assertThat(d.getDecididaPor()).isEqualTo("Ana da Equipe");
		assertThat(d.getNotaDaDecisao()).isEqualTo("Era um pedido de ajuda: a equipe falou com a pessoa.");
		assertThat(d.getContestavelAte()).isNull();
		verify(avisos, never()).publicacaoRemovida(any());

		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("remover", null, null))), 409, "Esta denúncia já foi decidida. Atualize a lista.");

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

		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("apagar", null, null))), 400, "Escolha manter ou remover.");
		moderacao.decidir("90", new Decisao("remover", null, null));

		assertThat(post.visivel()).isFalse();
		assertThat(post.getOcultoPor()).isEqualTo("MODERACAO");
		assertThat(d.getSituacao()).isEqualTo(DenunciaDaComunidade.Situacao.REMOVIDO);
		assertThat(d.getContestavelAte()).isEqualTo(AGORA.plus(Duration.ofHours(24)));
		verify(avisos).publicacaoRemovida(d);
	}

	@Test
	void removerMensagensPedeOPrazoDaPausaEPassaParaAsMensagens() {
		DenunciaDaComunidade d = denuncia(90, Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.INVESTIDA, 3);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));

		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("remover", null, null))), 422,
				"Escolha por quanto tempo a pessoa fica sem trocar mensagens.");
		erro(catchThrowable(() -> moderacao.decidir("90", new Decisao("remover", null, "15"))), 422,
				"Escolha por quanto tempo a pessoa fica sem trocar mensagens.");
		verify(mensagens, never()).remover(anyLong(), anyLong(), any());

		moderacao.decidir("90", new Decisao("remover", null, "7"));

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

		moderacao.decidir("90", new Decisao("remover", null, "7"));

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

		moderacao.decidir("90", new Decisao("manter", null, "7"));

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
				"Motivo: Assédio ou ofensa a alguém. Se você discorda, peça para revermos até 16 de dezembro, às 12h.",
				"/portal-lider/comunidade/moderacao/90", null);
		verify(sino).daComunidade(8L, "comunidade:moderacao:90:contestacao", "Sua publicação voltou para a comunidade",
				"Revimos a decisão com o que você explicou e desfizemos a remoção.", "/portal-lider/comunidade/moderacao/90", null);
	}

	// ------------------------------------------------------------------ a contestação

	@Test
	void oAutorContestaUmaVezAteVinteEQuatroHorasDepoisDaDecisao() {
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 7, MotivoDaDenuncia.VENDA, 30);
		d.remover(AGORA.minus(Duration.ofHours(23)), 5L, "Ana da Equipe", null);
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
	void depoisDasVinteEQuatroHorasOuDeOutraPessoaNaoDaParaContestar() {
		DenunciaDaComunidade d = denuncia(90, Alvo.POST, 31, 7, MotivoDaDenuncia.VENDA, 30);
		d.remover(AGORA.minus(Duration.ofHours(25)), 5L, "Ana da Equipe", null);
		when(denuncias.travar(90L)).thenReturn(Optional.of(d));
		when(denuncias.findById(90L)).thenReturn(Optional.of(d));
		DenunciaDaComunidade aberta = denuncia(91, Alvo.POST, 32, 7, MotivoDaDenuncia.VENDA, 1);
		when(denuncias.findById(91L)).thenReturn(Optional.of(aberta));
		when(denuncias.travar(91L)).thenReturn(Optional.of(aberta));

		erro(catchThrowable(() -> moderacao.contestar(simone, new Contestar("90", "Não vendi nada."))), 409,
				"O prazo para pedir a revisão acabou: eram 24 horas depois da decisão.");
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

		erro(catchThrowable(() -> moderacao.decidirContestacao("300", new DecisaoDaContestacao("apagar"))), 400,
				"Escolha restaurar ou manter a decisão.");
		moderacao.decidirContestacao("300", new DecisaoDaContestacao("restaurar"));

		assertThat(post.visivel()).isTrue();
		assertThat(ct.getSituacao()).isEqualTo(ContestacaoDaComunidade.Situacao.RESTAURADO);
		assertThat(ct.getDecididaPor()).isEqualTo("Ana da Equipe");
		verify(avisos).contestacaoDecidida(d, true, null);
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
