package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.COMUNIDADE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.membro;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import br.com.diagnosticolider.comunidade.ModeracaoDtos.ContaSuspensa;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Suspender;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.portal.AoSuspenderConta;
import br.com.diagnosticolider.portal.ContasSuspensas;
import br.com.diagnosticolider.portal.ContasSuspensas.Suspensa;
import br.com.diagnosticolider.temporeal.TempoReal;

/** Suspender uma conta: a pessoa sai, o que publicou sai do ar e o e-mail conta a regra, o que ela fez e como pedir a revisão. */
class SuspensoesDaComunidadeTest {

	private static final Suspensa BRUNO = new Suspensa(40, 8, "Bruno Lima", "bruno@exemplo.test", "assedio", "Mandou três recados depois de um \"não\".",
			AGORA, "Ana da Equipe", false);

	private final MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final PublicacoesDaComunidade publicacoes = mock(PublicacoesDaComunidade.class);

	private final ContasSuspensas contas = mock(ContasSuspensas.class);

	private final TempoReal tempoReal = mock(TempoReal.class);

	private final QuemDaEquipe equipe = mock(QuemDaEquipe.class);

	private final ApplicationEventPublisher eventos = mock(ApplicationEventPublisher.class);

	private final Correio correio = mock(Correio.class);

	private final AoSuspenderConta plano = mock(AoSuspenderConta.class);

	private EmailsDaSuspensao emails;

	private SuspensoesDaComunidade suspensoes;

	@BeforeEach
	void montar() {
		var resolver = new ClassLoaderTemplateResolver();
		resolver.setPrefix("templates/");
		resolver.setSuffix(".html");
		resolver.setCharacterEncoding("UTF-8");
		var templates = new SpringTemplateEngine();
		templates.setTemplateResolver(resolver);
		emails = new EmailsDaSuspensao(eventos, templates, correio, new AppProperties("https://app.exemplo.com/", null, null, null, null));
		suspensoes = new SuspensoesDaComunidade(membros, consultas, publicacoes, contas, emails, tempoReal, equipe,
				new EntradaNaComunidade(membros, consultas, Clock.fixed(AGORA, ZoneOffset.UTC)), List.of(plano, mock(AoSuspenderConta.class)));
		when(equipe.agora()).thenReturn(new QuemDaEquipe.Autor(5L, "Ana da Equipe"));
		when(membros.findByCodigo("bruno-lima-cd34")).thenReturn(Optional.of(membro(8, "bruno-lima-cd34", COMUNIDADE, true)));
	}

	@Test
	void aContaSaiOQuePublicouSaiDoArEOEmailExplica() {
		when(contas.suspender(8L, "assedio", "Mandou três recados depois de um \"não\".", 5L, "Ana da Equipe", AGORA)).thenReturn(BRUNO);

		suspensoes.suspender("bruno-lima-cd34", new Suspender("assedio", " Mandou três recados depois de um \"não\". "));

		var ordem = inOrder(contas, publicacoes, tempoReal);
		ordem.verify(contas).suspender(anyLong(), anyString(), anyString(), any(), anyString(), any());
		ordem.verify(publicacoes).tirarAsDe(8L, AGORA);
		ordem.verify(tempoReal).fechar(8L);
		EmailSender.Mensagem m = enviado();
		assertThat(m.para()).containsExactly("bruno@exemplo.test");
		assertThat(m.assunto()).isEqualTo("Suspendemos a sua conta");
		assertThat(m.html())
			.contains("Bruno, suspendemos a sua conta", "Assédio ou ofensa a alguém", "Mandou três recados depois de um &quot;não&quot;.",
					"contato@liderancaadulta.com.br", "em até 30 dias", "https://app.exemplo.com/excluir-conta")
			.doesNotContain("voltou", "Ana da Equipe", "novas cobranças");
	}

	/** Quem não consegue entrar não paga: o e-mail conta o que acontece com o plano dela, na ida e na volta. */
	@Test
	void oEmailContaOQueAconteceComAAssinatura() {
		when(contas.suspender(8L, "assedio", "Ofendeu.", 5L, "Ana da Equipe", AGORA)).thenReturn(BRUNO);
		when(plano.aoSuspender(8L, AGORA)).thenReturn("Sua assinatura do plano Premium foi cancelada: não haverá novas cobranças.");

		suspensoes.suspender("bruno-lima-cd34", new Suspender("assedio", "Ofendeu."));

		assertThat(enviado().html()).contains("Sua assinatura do plano Premium foi cancelada: não haverá novas cobranças.");
	}

	@Test
	void naVoltaOEmailContaComoFicouOPlano() {
		when(contas.desfazer(40, "Ana da Equipe", AGORA)).thenReturn(BRUNO);
		when(plano.aoVoltar(8L, AGORA)).thenReturn("Seu plano Premium continua aberto até 17 de janeiro e não renova sozinho.");

		suspensoes.desfazer("40");

		assertThat(enviado().html()).contains("Bruno, a sua conta voltou", "continua aberto até 17 de janeiro e não renova sozinho.");
	}

	@Test
	void semARegraOuSemOQueAPessoaFezNaoSuspende() {
		erro(catchThrowable(() -> suspensoes.suspender("bruno-lima-cd34", new Suspender("chato", "Oi"))), 422,
				"Escolha a regra que a pessoa descumpriu.");
		erro(catchThrowable(() -> suspensoes.suspender("bruno-lima-cd34", new Suspender("assedio", "  "))), 422,
				"Conte o que a pessoa fez: isso vai no e-mail que ela recebe.");
		erro(catchThrowable(() -> suspensoes.suspender("bruno-lima-cd34", new Suspender("assedio", "x".repeat(501)))), 422,
				"A explicação pode ter até 500 caracteres.");
		erro(catchThrowable(() -> suspensoes.suspender("ninguem-aa11", new Suspender("assedio", "Ofendeu."))), 404, "Este perfil não existe mais.");

		verify(contas, never()).suspender(anyLong(), anyString(), anyString(), any(), anyString(), any());
		verify(eventos, never()).publishEvent(any(Object.class));
	}

	@Test
	void desfazerDevolveOQuePublicouEAvisa() {
		when(contas.desfazer(40, "Ana da Equipe", AGORA)).thenReturn(BRUNO);

		suspensoes.desfazer("40");

		verify(publicacoes).devolverAsDe(8L);
		EmailSender.Mensagem m = enviado();
		assertThat(m.assunto()).isEqualTo("A sua conta voltou");
		assertThat(m.html()).contains("Bruno, a sua conta voltou", "https://app.exemplo.com/portal-lider")
			.doesNotContain("suspendemos a sua conta", "Mandou três recados");
		erro(catchThrowable(() -> suspensoes.desfazer("quarenta")), 404, "Não achamos esta suspensão.");
	}

	@Test
	void aListaTrazARegraPeloNomeEOPerfil() {
		when(contas.valendo()).thenReturn(List.of(BRUNO));
		when(consultas.cartoes(List.of(8L)))
			.thenReturn(Map.of(8L, new ConsultasDaComunidade.Cartao(8L, "bruno-lima-cd34", "Bruno Lima", "", null, null)));

		assertThat(suspensoes.lista()).containsExactly(new ContaSuspensa("40", "bruno-lima-cd34", "Bruno Lima", "bruno@exemplo.test",
				"Assédio ou ofensa a alguém", "Mandou três recados depois de um \"não\".", AGORA, "Ana da Equipe", false));
	}

	/** O e-mail sai do evento publicado na transação. */
	private EmailSender.Mensagem enviado() {
		var evento = ArgumentCaptor.forClass(Object.class);
		verify(eventos).publishEvent(evento.capture());
		emails.enviar((EmailsDaSuspensao.Pronto) evento.getValue());
		var mensagem = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(correio).enviar(mensagem.capture(), any());
		return mensagem.getValue();
	}

}
