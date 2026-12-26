package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.pergunta;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.portal.AvisoPorEmail;
import br.com.diagnosticolider.portal.AvisosDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;

/** Os e-mails das perguntas: quando cada um sai, quem recebe o quê (sem o nome de quem perguntou) e o lembrete. */
class EmailsDasPerguntasTest {

	private static final String FEEDBACK = "feedback-que-move";

	private final PerguntaDaAulaRepository perguntas = mock(PerguntaDaAulaRepository.class);

	private final MentoresDoPortal acessos = mock(MentoresDoPortal.class);

	private final MentoresDoCatalogo mentores = mock(MentoresDoCatalogo.class);

	private final PerguntasPorEmailDaEquipe equipe = mock(PerguntasPorEmailDaEquipe.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final AvisosDoPortal sino = mock(AvisosDoPortal.class);

	private final Correio correio = mock(Correio.class);

	private EmailsDasPerguntas emails;

	@BeforeEach
	void montar() {
		Clock relogio = Clock.fixed(AGORA, ZoneOffset.UTC);
		var resolver = new ClassLoaderTemplateResolver();
		resolver.setPrefix("templates/");
		resolver.setSuffix(".html");
		resolver.setCharacterEncoding("UTF-8");
		var templates = new SpringTemplateEngine();
		templates.setTemplateResolver(resolver);
		when(catalogo.mapa()).thenReturn(Map.of(FEEDBACK,
				new CatalogoService.ConteudoNoMapa("Feedback que move", "Trilha", List.of(new CatalogoService.AulaNoMapa("a12", "Situação e impacto")))));
		when(mentores.porConteudo()).thenReturn(Map.of(FEEDBACK, List.of(2L)));
		when(mentores.conteudosDe(2)).thenReturn(Set.of(FEEDBACK));
		when(acessos.reservarEmail(any(), any(), any())).thenReturn(true);
		when(equipe.reservar(any(), any(), any())).thenReturn(true);
		when(equipe.destinatarios()).thenReturn(List.of());
		emails = new EmailsDasPerguntas(perguntas, new QuemResponde(acessos, mentores), acessos, equipe, catalogo,
				new AvisosDaComunidade(sino, mock(ConsultasDaComunidade.class), relogio), templates, correio,
				new TransactionTemplate(mock(PlatformTransactionManager.class)), new AppProperties("https://exemplo.com/", null, null, null, null),
				relogio);
	}

	@Test
	void naHoraMandaAPrimeiraEJuntaAsSeguintesPorTresHoras() {
		assertThat(EmailsDasPerguntas.chegouAHora(AvisoPorEmail.NA_HORA, null, AGORA)).isTrue();
		assertThat(EmailsDasPerguntas.chegouAHora(AvisoPorEmail.NA_HORA, AGORA.minus(Duration.ofMinutes(179)), AGORA)).isFalse();
		assertThat(EmailsDasPerguntas.chegouAHora(AvisoPorEmail.NA_HORA, AGORA.minus(Duration.ofHours(3)), AGORA)).isTrue();
		assertThat(EmailsDasPerguntas.chegouAHora(AvisoPorEmail.DESLIGADO, null, AGORA)).isFalse();
	}

	@Test
	void umaVezPorDiaSaiAsOitoDeBrasilia() {
		Instant seteEMeia = Instant.parse("2026-12-22T10:30:00Z");
		Instant oito = Instant.parse("2026-12-22T11:00:00Z");

		assertThat(EmailsDasPerguntas.chegouAHora(AvisoPorEmail.UMA_VEZ_POR_DIA, null, seteEMeia)).isFalse();
		assertThat(EmailsDasPerguntas.chegouAHora(AvisoPorEmail.UMA_VEZ_POR_DIA, oito.minus(Duration.ofDays(1)), oito)).isTrue();
		assertThat(EmailsDasPerguntas.chegouAHora(AvisoPorEmail.UMA_VEZ_POR_DIA, oito, oito.plus(Duration.ofHours(5)))).isFalse();
	}

	@Test
	void oMentorRecebeAsDeleSemONomeDeQuemPerguntou() {
		ComAcesso juliana = acesso(AvisoPorEmail.NA_HORA, 20L);
		when(acessos.comAcesso()).thenReturn(List.of(juliana));
		PerguntaDaAula comNome = pergunta(1, 7, 1, 0, null);
		comNome.mostrarNome(QuemVeONome.TODOS);
		PerguntaDaAula aEquipe = pergunta(2, 7, 1, 0, null);
		aEquipe.paraAEquipe();
		when(perguntas.semRespostaQueChegaram(any(), any())).thenReturn(List.of(comNome, aEquipe));

		emails.mandarAsNovas();

		EmailSender.Mensagem m = enviado();
		assertThat(m.para()).containsExactly("juliana@exemplo.test");
		assertThat(m.assunto()).isEqualTo("Uma pergunta nova numa aula sua");
		assertThat(m.html()).contains("Pergunta 1", "Feedback que move, Situação e impacto",
				"https://exemplo.com/portal-lider/mentor?pergunta=1", "https://exemplo.com/portal-lider/mentor?avisos=1")
			.doesNotContain("Pergunta 2", "conta7", "Simone");
		verify(acessos).reservarEmail(juliana, AGORA.minus(EmailsDasPerguntas.FOLGA), AGORA);
	}

	@Test
	void semContaDesligadoOuJaReservadoNaoSai() {
		when(perguntas.semRespostaQueChegaram(any(), any())).thenReturn(List.of(pergunta(1, 7, 1, 0, null)));

		when(acessos.comAcesso()).thenReturn(List.of(acesso(AvisoPorEmail.NA_HORA, null)));
		emails.mandarAsNovas();
		when(acessos.comAcesso()).thenReturn(List.of(acesso(AvisoPorEmail.DESLIGADO, 20L)));
		emails.mandarAsNovas();
		when(acessos.comAcesso()).thenReturn(List.of(acesso(AvisoPorEmail.NA_HORA, 20L)));
		when(acessos.reservarEmail(any(), any(), any())).thenReturn(false);
		emails.mandarAsNovas();

		verify(correio, never()).enviar(any(), any());
	}

	@Test
	void aEquipeRecebeAsQueEsperamPorEla() {
		when(acessos.comAcesso()).thenReturn(List.of());
		when(equipe.destinatarios())
			.thenReturn(List.of(new PerguntasPorEmailDaEquipe.Destinatario(5, "Ana", "ana@exemplo.test", Instant.EPOCH, null)));
		PerguntaDaAula foraDaAula = new PerguntaDaAula(7L, DadosDeTeste.COMUNIDADE, null, null, "Não recebi o certificado", null, "nao recebi",
				AGORA);
		foraDaAula.paraAEquipe();
		// A do mentor também: nenhum mentor deste conteúdo tem acesso.
		when(perguntas.semRespostaQueChegaram(any(), any())).thenReturn(List.of(foraDaAula, pergunta(2, 7, 1, 0, null)));

		emails.mandarAsNovas();

		EmailSender.Mensagem m = enviado();
		assertThat(m.para()).containsExactly("ana@exemplo.test");
		assertThat(m.assunto()).isEqualTo("2 perguntas novas esperam a equipe");
		assertThat(m.html()).contains("Pergunta sobre a plataforma", "Não recebi o certificado", "Pergunta 2",
				"https://exemplo.com/administrador/comunidade");
	}

	@Test
	void oLembreteVaiUmaVezEJuntaTudo() {
		when(acessos.comAcesso()).thenReturn(List.of(acesso(AvisoPorEmail.UMA_VEZ_POR_DIA, 20L)));
		PerguntaDaAula antiga = pergunta(1, 7, 100, 0, null);
		PerguntaDaAula outra = pergunta(2, 8, 80, 0, null);
		when(perguntas.paradas(AGORA.minus(EmailsDasPerguntas.PARADA))).thenReturn(List.of(antiga, outra));

		emails.lembrar();

		assertThat(List.of(antiga, outra)).allSatisfy(p -> assertThat(p.getLembradaEm()).isEqualTo(AGORA));
		verify(sino).doMentor(20L, "mentor:pergunta:1:lembrete", "2 perguntas ainda esperam a sua resposta", "A mais antiga: “Pergunta 1”",
				"/portal-lider/mentor?pergunta=1", FEEDBACK);
		assertThat(enviado().assunto()).isEqualTo("2 perguntas ainda esperam a sua resposta");
	}

	@Test
	void comOsEmailsDesligadosOLembreteFicaSoNoSino() {
		when(acessos.comAcesso()).thenReturn(List.of(acesso(AvisoPorEmail.DESLIGADO, 20L)));
		when(perguntas.paradas(any())).thenReturn(List.of(pergunta(1, 7, 100, 0, null)));

		emails.lembrar();

		verify(sino, times(1)).doMentor(eq(20L), anyString(), eq("Uma pergunta ainda espera a sua resposta"), eq("“Pergunta 1”"), anyString(),
				anyString());
		verify(correio, never()).enviar(any(), any());
	}

	private static ComAcesso acesso(AvisoPorEmail como, Long conta) {
		return new ComAcesso(1, 2, "Juliana Ferraz", "juliana@exemplo.test", conta, como, Instant.EPOCH, null, false);
	}

	private EmailSender.Mensagem enviado() {
		var captor = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(correio).enviar(captor.capture(), any());
		return captor.getValue();
	}

}
