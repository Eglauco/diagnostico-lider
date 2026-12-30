package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.planos.CasosDaEquipe.Caso;
import br.com.diagnosticolider.planos.CasosDaEquipe.Tipo;

/** O que a equipe recebe quando só ela resolve: a contestação, com o prazo, e o que o provedor não aceitou. */
class AvisosAEquipeTest {

	private static final Instant AGORA = Instant.parse("2026-12-30T15:40:00Z");

	/** 7 de janeiro, às 17h, em Brasília. */
	private static final Instant PRAZO = Instant.parse("2027-01-07T20:00:00Z");

	private static final Instant ONTEM = Instant.parse("2026-12-29T15:00:00Z");

	private final CasosDaEquipe casos = mock(CasosDaEquipe.class);

	private final BancoDasAssinaturas assinaturas = mock(BancoDasAssinaturas.class);

	private final AcompanhamentoDasAssinaturas acompanhamento = mock(AcompanhamentoDasAssinaturas.class);

	private final Provedores provedores = mock(Provedores.class);

	private final Correio correio = mock(Correio.class);

	private AvisosAEquipe avisos;

	@BeforeEach
	void montar() {
		var resolver = new ClassLoaderTemplateResolver();
		resolver.setPrefix("templates/");
		resolver.setSuffix(".html");
		resolver.setCharacterEncoding("UTF-8");
		var templates = new SpringTemplateEngine();
		templates.setTemplateResolver(resolver);
		ProvedorDePagamentos asaas = mock(ProvedorDePagamentos.class);
		when(asaas.nome()).thenReturn("Asaas");
		when(provedores.doCodigo("asaas")).thenReturn(Optional.of(asaas));
		var email = new AppProperties.Email(null, "Liderança Adulta <contato@exemplo.test>", null, null, null, null);
		avisos = new AvisosAEquipe(casos, assinaturas, acompanhamento, provedores, templates, correio, Clock.fixed(AGORA, ZoneOffset.UTC),
				new AppProperties("https://app.exemplo.test/", null, email, null, null));
	}

	private static Caso contestacao(long id, long conta, boolean teste, Instant prazo) {
		return new Caso(Tipo.CONTESTACAO, id, id, conta, teste, "asaas", 4990, prazo, null);
	}

	private static Caso pedido(Tipo tipo, long id, Long conta, String resposta) {
		return new Caso(tipo, id, id, conta, false, "asaas", 4990, ONTEM, resposta);
	}

	private static Caso aviso(long id, String erro) {
		return new Caso(Tipo.AVISO, id, null, null, false, "asaas", 0, ONTEM, erro);
	}

	/** O e-mail que sairia. Fica em target/emails-do-plano, para ver no navegador. */
	private EmailSender.Mensagem email(String nome, Caso... novos) throws IOException {
		reset(correio);
		when(casos.novos(AGORA)).thenReturn(List.of(novos));
		avisos.avisar();
		var mensagem = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(correio).enviar(mensagem.capture(), any());
		assertThat(mensagem.getValue().para()).containsExactly("contato@exemplo.test");
		assertThat(mensagem.getValue().assunto()).isNotBlank().hasSizeLessThanOrEqualTo(78);
		assertThat(mensagem.getValue().html()).doesNotContain("${", "null", "—");
		Path pasta = Files.createDirectories(Path.of("target/emails-do-plano"));
		Files.writeString(pasta.resolve("equipe-" + nome + ".html"), mensagem.getValue().html());
		return mensagem.getValue();
	}

	private static String texto(EmailSender.Mensagem m) {
		return m.html().replace('\u00a0', ' ');
	}

	@Test
	void aContestacaoTrazOPrazoJaNoAssunto() throws IOException {
		EmailSender.Mensagem m = email("contestacao", contestacao(3, 705, false, PRAZO));

		assertThat(m.assunto().replace('\u00a0', ' ')).isEqualTo("Cobrança contestada no banco: responda até 7 de janeiro de 2027");
		assertThat(texto(m)).contains("Uma cobrança foi contestada no banco", "R$ 49,90", "7 de janeiro de 2027, às 17h", "No painel do provedor (Asaas)",
				"https://app.exemplo.test/administrador/planos/assinantes?conta=705", "Abrir a ficha da pessoa</a>");
		// Um ponto só: o título e o link não se repetem no quadro.
		assertThat(texto(m)).doesNotContain("<h2").containsOnlyOnce("assinantes?conta=705");

		assertThat(email("contestacao-sem-prazo", contestacao(3, 705, false, null))).satisfies(x -> {
			assertThat(x.assunto()).isEqualTo("Uma cobrança foi contestada no banco");
			assertThat(texto(x)).contains("O prazo está no painel do provedor");
		});
	}

	@Test
	void oQueOProvedorNaoAceitouDizOQueEleRespondeu() throws IOException {
		Assinatura a = AssinaturaTest.emDia();
		when(assinaturas.doId(9)).thenReturn(Optional.of(a));
		when(acompanhamento.quantoFaltaVoltar(a)).thenReturn(9980);

		EmailSender.Mensagem devolucao = email("devolucao", pedido(Tipo.DEVOLUCAO, 9, 705L, "Saldo insuficiente para o estorno."));
		assertThat(devolucao.assunto()).isEqualTo("Uma devolução não saiu");
		assertThat(texto(devolucao)).contains("R$ 99,80", "29 de dezembro", "Saldo insuficiente para o estorno.");

		EmailSender.Mensagem cancelamento = email("cancelamento", pedido(Tipo.CANCELAMENTO, 9, null, "Fora do ar."));
		assertThat(cancelamento.assunto()).isEqualTo("Um cancelamento não saiu");
		// Quem excluiu a conta não tem ficha: o botão leva aos planos.
		assertThat(texto(cancelamento)).contains("ainda pode ser cobrada", "Abrir os planos no painel</a>", "https://app.exemplo.test/administrador/planos\"")
			.doesNotContain("Valor", "?conta=");

		assertThat(texto(email("devolucao-parada", pedido(Tipo.DEVOLUCAO_PARADA, 9, 705L, null)))).contains("Uma devolução não terminou").doesNotContain("respondeu");
	}

	/** Um problema do provedor derruba muitos avisos de uma vez: é um ponto só, com o motivo mais novo. */
	@Test
	void osAvisosQueFalharamVaoJuntos() throws IOException {
		EmailSender.Mensagem um = email("um-aviso", aviso(1, null));
		assertThat(um.assunto()).isEqualTo("Um aviso de pagamento não deu certo");
		EmailSender.Mensagem varios = email("avisos", aviso(1, "Antigo."), aviso(2, "x".repeat(900)));
		assertThat(varios.assunto()).isEqualTo("2 avisos de pagamento não deram certo");
		assertThat(texto(varios)).contains("x".repeat(299) + "…").doesNotContain("Antigo.", "x".repeat(300));
	}

	@Test
	void variosPontosVaoNumEmailSoComOMaisUrgenteNoAssunto() throws IOException {
		EmailSender.Mensagem m = email("varios", contestacao(3, 705, false, PRAZO), pedido(Tipo.DEVOLUCAO, 9, 706L, "Fora do ar."), aviso(1, "Fora do ar."));

		assertThat(m.assunto().replace('\u00a0', ' ')).isEqualTo("Cobrança contestada no banco: responda até 7 de janeiro de 2027, e mais 2");
		assertThat(texto(m)).contains("3 pontos dos planos esperam a equipe", "Uma cobrança foi contestada no banco</h2>", "Uma devolução não saiu</h2>",
				"Um aviso de pagamento não deu certo</h2>", "?conta=705", "?conta=706", "Abrir os planos no painel</a>");
	}

	@Test
	void oDeUmaContaDeTesteDizQueETeste() throws IOException {
		EmailSender.Mensagem m = email("teste", contestacao(3, 705, true, PRAZO));
		assertThat(m.assunto()).startsWith("Teste. Cobrança contestada").doesNotContain("Teste. Teste.");
		assertThat(texto(m)).contains("Teste. Uma cobrança foi contestada no banco");
	}

	@Test
	void semNadaNovoNaoSaiNada() {
		when(casos.novos(AGORA)).thenReturn(List.of());
		avisos.avisar();
		verifyNoInteractions(correio);
		verify(casos, never()).contados(anyList(), any());
	}

	/** Só fica contado o que saiu: com o correio fora do ar, a próxima hora tenta de novo. */
	@Test
	void soMarcaDepoisDeSair() {
		List<Caso> novos = List.of(contestacao(3, 705, false, PRAZO));
		when(casos.novos(AGORA)).thenReturn(novos);
		doThrow(new IllegalStateException("fora do ar")).when(correio).enviar(any(), any());
		avisos.avisar();
		verify(casos, never()).contados(anyList(), any());

		reset(correio);
		avisos.avisar();
		var ordem = inOrder(correio, casos);
		ordem.verify(correio).enviar(any(), any());
		ordem.verify(casos).contados(novos, AGORA);
	}

}
