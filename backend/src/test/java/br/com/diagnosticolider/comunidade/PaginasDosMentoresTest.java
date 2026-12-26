package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.COMUNIDADE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.deTeste;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.equipe;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.lider;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.membro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.pergunta;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.semDiagnostico;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Cartao;
import br.com.diagnosticolider.comunidade.PerguntasDtos.DuvidaRespondida;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PaginaDoMentor;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo.MentorPublico;
import br.com.diagnosticolider.portal.AvisoPorEmail;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;
import br.com.diagnosticolider.portal.PerfilDoPortal;
import br.com.diagnosticolider.portal.PortalService;

/** A página única do mentor: as dúvidas das aulas que ele respondeu, a comunidade dele e quem não vê o quê. */
class PaginasDosMentoresTest {

	private static final String FEEDBACK = "feedback-que-move";

	private final MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final PerguntaDaAulaRepository perguntas = mock(PerguntaDaAulaRepository.class);

	private final RespostaDoMentorRepository respostas = mock(RespostaDoMentorRepository.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final MentoresDoPortal acessos = mock(MentoresDoPortal.class);

	private final EntradaNaComunidade entrada = new EntradaNaComunidade(membros, consultas, Clock.fixed(AGORA, ZoneOffset.UTC));

	private final PaginasDosMentores paginas = new PaginasDosMentores(entrada, acessos,
			new PerfisDaComunidade(entrada, new CartoesDaComunidade(consultas), consultas, membros, mock(PostDaComunidadeRepository.class),
					mock(CertificadosDoPortal.class), mock(PerfilDoPortal.class), catalogo),
			perguntas, respostas, consultas, catalogo);

	private final PortalService.Pessoa simone = lider(7, "Simone Cardoso");

	@BeforeEach
	void montar() {
		when(membros.findById(7L)).thenReturn(Optional.of(membro(7, "simone-cardoso-ab12", COMUNIDADE, true)));
		when(membros.findById(20L)).thenReturn(Optional.of(membro(20, "juliana-ferraz-ef56", COMUNIDADE, true)));
		when(consultas.cartoes(any())).thenReturn(Map.of(20L, new Cartao(20L, "juliana-ferraz-ef56", "Juliana", "A linha antiga dela", null, null,
				new MentorPublico(2, "Juliana Ferraz", "Conversas difíceis", "https://s3/juliana.jpg", null))));
		when(catalogo.citaveis(anyCollection())).thenReturn(Map.of(FEEDBACK, new CatalogoService.ConteudoNoMapa("Feedback que move", "Trilha",
				List.of(new CatalogoService.AulaNoMapa("a11", "Por que feedback"), new CatalogoService.AulaNoMapa("a12", "Situação e impacto")))));
		when(acessos.comAcesso()).thenReturn(List.of(acesso(2, 20L)));
	}

	@Test
	void mostraAsDuvidasQueORespondeuEAComunidadeDele() {
		dadas(resposta(500, 6), resposta(501, 1));
		when(perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(List.of(500L, 501L)))
			.thenReturn(List.of(pergunta(1, 8, 5, 0, 500L), pergunta(2, 9, 4, 3, 500L), pergunta(3, 9, 2, 0, 501L)));

		PaginaDoMentor pagina = paginas.pagina(simone, "2");

		assertThat(pagina.responde()).isTrue();
		assertThat(pagina.suaPagina()).isFalse();
		// Uma resposta que cobre duas perguntas aparece uma vez, com a mais marcada.
		assertThat(pagina.duvidas()).extracting(DuvidaRespondida::id).containsExactly("2", "3");
		assertThat(pagina.duvidas().getFirst()).satisfies(d -> {
			assertThat(d.resposta()).isEqualTo("Resposta 500");
			assertThat(d.resolveu()).isEqualTo(6);
			assertThat(d.conteudoNome()).isEqualTo("Feedback que move");
			assertThat(d.aulaNome()).isEqualTo("Situação e impacto");
		});
		// O cadastro do mentor vale mais do que a linha que ele escreveu na comunidade.
		assertThat(pagina.perfil().membro().nome()).isEqualTo("Juliana Ferraz");
		assertThat(pagina.perfil().membro().linha()).isEqualTo("Conversas difíceis");
	}

	@Test
	void asParticularesAsApagadasEAsForaDoArNaoAparecem() {
		dadas(resposta(500, 0), resposta(501, 0), resposta(502, 0), resposta(503, 0), resposta(504, 0));
		PerguntaDaAula particular = pergunta(1, 8, 5, 0, 500L);
		particular.paraAEquipe();
		PerguntaDaAula apagada = pergunta(2, 8, 5, 0, 501L);
		apagada.apagar(AGORA);
		PerguntaDaAula aulaQueSaiu = pergunta(3, 8, "a99", 5, 0, 502L);
		PerguntaDaAula conteudoArquivado = pergunta(4, 8, 5, 0, 503L);
		ReflectionTestUtils.setField(conteudoArquivado, "conteudo", "saiu-do-ar");
		PerguntaDaAula deNovo = pergunta(5, 8, 5, 0, 504L);
		ReflectionTestUtils.setField(deNovo, "continuaDeId", 90L);
		when(perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(anyCollection()))
			.thenReturn(List.of(particular, apagada, aulaQueSaiu, conteudoArquivado, deNovo));

		assertThat(paginas.pagina(simone, "2").duvidas()).isEmpty();
	}

	/** O que quem lê denunciou some só para ele; o que a equipe tirou do ar, para todos. */
	@Test
	void aDuvidaDenunciadaSomeParaQuemDenunciouEAEscondidaParaTodos() {
		dadas(resposta(500, 6), resposta(501, 1));
		PerguntaDaAula denunciada = pergunta(1, 8, 5, 0, 500L);
		PerguntaDaAula escondida = pergunta(3, 9, 2, 0, 501L);
		escondida.ocultar(PublicacoesDaComunidade.MODERACAO, AGORA);
		when(perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(anyCollection())).thenReturn(List.of(denunciada, escondida));
		assertThat(paginas.pagina(simone, "2").duvidas()).extracting(DuvidaRespondida::id).containsExactly("1");

		when(consultas.ocultosPara(7L, CartoesDaComunidade.PERGUNTA)).thenReturn(Set.of(1L));

		assertThat(paginas.pagina(simone, "2").duvidas()).isEmpty();
		assertThat(paginas.pagina(equipe(3), "2").duvidas()).extracting(DuvidaRespondida::id).containsExactly("1");
	}

	/** O mentor de demonstração não existe para um líder: nem como página, nem como quem responde. */
	@Test
	void oMentorDeDemonstracaoSoExisteParaAsContasDeTeste() {
		when(acessos.comAcesso())
			.thenReturn(List.of(new ComAcesso(3, 9, "Vera Campos", "mentor@exemplo.example", 20L, AvisoPorEmail.NA_HORA, Instant.EPOCH, null, true)));
		when(membros.findById(9L)).thenReturn(Optional.of(membro(9, "rita-moreira-aa11", RegrasDaComunidade.TESTE, true)));

		assertThat(paginas.pagina(simone, "9").responde()).isFalse();
		assertThat(paginas.pagina(deTeste(9, "Rita Moreira"), "9").responde()).isTrue();
	}

	@Test
	void semAcessoOuBloqueadoOsConteudosContinuamSemAComunidade() {
		PaginaDoMentor semAcesso = paginas.pagina(simone, "4");
		assertThat(semAcesso.responde()).isFalse();
		assertThat(semAcesso.perfil()).isNull();
		assertThat(semAcesso.duvidas()).isEmpty();

		when(consultas.bloqueio(7L, 20L)).thenReturn(true);
		PaginaDoMentor bloqueado = paginas.pagina(simone, "2");
		assertThat(bloqueado.responde()).isTrue();
		assertThat(bloqueado.perfil()).isNull();

		when(acessos.comAcesso()).thenReturn(List.of(acesso(2, null)));
		assertThat(paginas.pagina(simone, "2").perfil()).isNull();
	}

	@Test
	void oMentorReconheceASuaPaginaEAEquipeLe() {
		PortalService.Pessoa juliana = new PortalService.Pessoa(20L, "juliana@exemplo.test", "Juliana Ferraz", false, false, null, null, null,
				null, false, null, new MentoresDoPortal.ComoMentor(2, "Juliana Ferraz"));

		assertThat(paginas.pagina(juliana, "2").suaPagina()).isTrue();
		assertThat(paginas.pagina(juliana, "4").suaPagina()).isFalse();
		assertThat(paginas.pagina(equipe(3), "2").perfil()).isNotNull();
		erro(catchThrowable(() -> paginas.pagina(semDiagnostico(5), "2")), 403, "A comunidade é dos líderes e dos mentores.");
		erro(catchThrowable(() -> paginas.pagina(simone, "dois")), 404, "Este mentor não está mais no catálogo.");
	}

	private void dadas(RespostaDoMentor... lista) {
		when(respostas.findTop100ByMentorIdOrderByResolveuDescRespondidaEmDescIdDesc(2L)).thenReturn(List.of(lista));
	}

	private static RespostaDoMentor resposta(long id, int resolveu) {
		RespostaDoMentor r = RespostaDoMentor.doMentor(FEEDBACK, "a12", "Resposta " + id, AGORA.minusSeconds(3600), 2, "Juliana Ferraz");
		ReflectionTestUtils.setField(r, "id", id);
		ReflectionTestUtils.setField(r, "resolveu", resolveu);
		return r;
	}

	private static ComAcesso acesso(long mentor, Long conta) {
		return new ComAcesso(1, mentor, "Juliana Ferraz", "juliana@exemplo.test", conta, AvisoPorEmail.NA_HORA, Instant.EPOCH, null, false);
	}

}
