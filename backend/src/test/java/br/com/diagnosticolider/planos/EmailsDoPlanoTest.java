package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.BancoDosPlanos.Chaves;
import br.com.diagnosticolider.planos.BancoDosPlanos.Plano;
import br.com.diagnosticolider.planos.NotificacoesDosPlanos.EmailPronto;
import br.com.diagnosticolider.portal.AvisosDoPortal;
import br.com.diagnosticolider.temporeal.TempoReal;

/** O que a pessoa recebe do plano dela: o resumo do que contratou, o protocolo do cancelamento e o prazo de um pagamento que não passou. */
class EmailsDoPlanoTest {

	private static final Instant AGORA = Instant.parse("2027-01-10T15:00:00Z");

	private final AvisosDoPortal sino = mock(AvisosDoPortal.class);

	private final TempoReal aparelhos = mock(TempoReal.class);

	private final BancoDosPlanos planos = mock(BancoDosPlanos.class);

	private final Provedores provedores = mock(Provedores.class);

	private final JdbcClient banco = mock(JdbcClient.class, RETURNS_DEEP_STUBS);

	private final Correio correio = mock(Correio.class);

	private final List<Object> publicados = new ArrayList<>();

	private NotificacoesDosPlanos notificacoes;

	@BeforeEach
	void montar() {
		var resolver = new ClassLoaderTemplateResolver();
		resolver.setPrefix("templates/");
		resolver.setSuffix(".html");
		resolver.setCharacterEncoding("UTF-8");
		var templates = new SpringTemplateEngine();
		templates.setTemplateResolver(resolver);
		when(planos.pago()).thenReturn(new Plano(2, "premium", "Premium", "", List.of(), true, null, null));
		when(planos.chaves()).thenReturn(new Chaves(true, true, 7, null, null));
		contaAtiva(true);
		ApplicationEventPublisher eventos = publicados::add;
		notificacoes = new NotificacoesDosPlanos(sino, aparelhos, planos, provedores, banco, eventos, templates, correio, new AppProperties("https://app.exemplo.test/", null, null, null, null));
	}

	private void contaAtiva(boolean ativa) {
		when(banco.sql(anyString()).param(anyString(), any()).query(any(RowMapper.class)).optional())
			.thenReturn(Optional.of(new NotificacoesDosPlanos.Conta("ana@exemplo.test", "Ana Prado", ativa)));
		when(banco.sql(anyString()).param(anyString(), any()).query(Boolean.class).optional()).thenReturn(Optional.of(ativa));
	}

	private String email(Passo passo, Quem quem, Assinatura a) throws IOException {
		return email(passo.name(), a, new Mudanca(passo, quem, null));
	}

	private String email(String nome, Assinatura a, Mudanca m) throws IOException {
		publicados.clear();
		notificacoes.aconteceu(a, m, 1043, AGORA);
		return corpo(nome);
	}

	/** O e-mail que sairia. Fica em target/emails-do-plano, para ver no navegador. */
	private String corpo(String nome) throws IOException {
		assertThat(publicados).hasSize(1);
		notificacoes.enviar((EmailPronto) publicados.getFirst());
		var mensagem = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(correio, org.mockito.Mockito.atLeastOnce()).enviar(mensagem.capture(), any());
		assertThat(mensagem.getValue().para()).containsExactly("ana@exemplo.test");
		assertThat(mensagem.getValue().assunto()).isNotBlank().hasSizeLessThanOrEqualTo(78);
		String html = mensagem.getValue().html();
		Path pasta = Files.createDirectories(Path.of("target/emails-do-plano"));
		Files.writeString(pasta.resolve(nome.toLowerCase() + ".html"), html);
		assertThat(html).contains("Olá, Ana.").doesNotContain("${", "null", "—");
		// As datas e os valores vão com um espaço que não quebra a linha.
		return html.replace('\u00a0', ' ');
	}

	@Test
	void oComecoTrazOResumoDoQueFoiContratado() throws IOException {
		String html = email(Passo.COMECOU, Quem.PROVEDOR, AssinaturaTest.emDia());

		assertThat(html).contains("Plano Premium: R$ 49,90 por mês", "Pagamento: Visa final 4242", "Próxima cobrança: 10 de fevereiro", "renova sozinha todo mês",
				"Para cancelar", "Para desistir: até 17 de janeiro", "Autorizo a cobrança.", "https://app.exemplo.test/portal-lider/meu-plano",
				"Sua conta: ana@exemplo.test. Entre com este mesmo e-mail no computador, no iPhone ou no Android: o Premium abre em todos.");
		verify(sino).doPlano(7L, "plano:assinatura:1:1043", "Seu plano Premium começou", "Todos os conteúdos estão abertos para você.",
				"/portal-lider/meu-plano");
	}

	/** O pagamento caiu depois de o provedor encerrar: vale o período pago, e nada promete uma cobrança que não vem. */
	@Test
	void oComecoDeUmaQueNaoRenovaDizAteQuandoVale() throws IOException {
		Assinatura a = AssinaturaTest.emDia();
		a.estado = Assinatura.Estado.CANCELADA;

		assertThat(email(Passo.COMECOU, Quem.PROVEDOR, a)).contains("Vale até 10 de fevereiro. Não haverá outra cobrança.")
			.doesNotContain("Próxima cobrança", "renova sozinha", "Para cancelar");
	}

	@Test
	void oCancelamentoTrazOProtocoloEAteQuandoVale() throws IOException {
		Assinatura a = AssinaturaTest.emDia();
		a.cancelar(Quem.LIDER, null, AGORA);
		String html = email(Passo.CANCELOU, Quem.LIDER, a);

		assertThat(html).contains("Protocolo: 2027001043", "Não haverá novas cobranças.", "até 10 de fevereiro");
		// Quem acabou de cancelar já viu na tela: o sino não repete.
		verify(sino, never()).doPlano(anyLong(), anyString(), anyString(), anyString(), anyString());
	}

	@Test
	void oPagamentoQueNaoPassouDizAteQuandoAtualizar() throws IOException {
		Assinatura a = AssinaturaTest.emDia();
		a.estado = Assinatura.Estado.ATRASADA;
		a.atrasadaDesde = AGORA;
		assertThat(email(Passo.FALHOU, Quem.PROVEDOR, a)).contains("até 17 de janeiro", "Atualizar o pagamento");
	}

	/** O provedor recusou numa análise. Na primeira compra, o plano não abriu; na troca do cartão, nada mudou; em atraso, ela ainda precisa pagar. */
	@Test
	void oPagamentoRecusadoNaAnaliseDizOQueMudou() throws IOException {
		assertThat(email("nao-aprovou-a-primeira", AssinaturaTest.nova(), new Mudanca(Passo.NAO_APROVOU, Quem.PROVEDOR, null)))
			.contains("não foi aprovado", "O plano Premium não abriu.", "Tentar de novo</a>", "https://app.exemplo.test/portal-lider/planos", "porque foi assinar um plano")
			.doesNotContain("volta inteiro", "sua assinatura");
		verify(sino).doPlano(eq(7L), eq("plano:assinatura:1:1043"), eq("O pagamento não foi aprovado"), anyString(), eq("/portal-lider/planos"));
		assertThat(email("nao-aprovou-a-primeira-e-devolveu", AssinaturaTest.nova(), new Mudanca(Passo.NAO_APROVOU, Quem.PROVEDOR, null, 4990)))
			.contains("O valor de R$ 49,90 volta inteiro, pela mesma forma de pagamento.");

		assertThat(email("nao-aprovou-a-troca", AssinaturaTest.emDia(), new Mudanca(Passo.NAO_APROVOU, Quem.PROVEDOR, null)))
			.contains("O cartão novo não foi aprovado", "continua como estava", "Pagamento: Visa final 4242", "Próxima cobrança: 10 de fevereiro", "Ver o meu plano</a>");

		Assinatura atrasada = AssinaturaTest.emDia();
		atrasada.estado = Assinatura.Estado.ATRASADA;
		atrasada.atrasadaDesde = AGORA;
		assertThat(email("nao-aprovou-em-atraso", atrasada, new Mudanca(Passo.NAO_APROVOU, Quem.PROVEDOR, null)))
			.contains("Tente com outro cartão até 17 de janeiro para continuar assistindo a tudo.", "Atualizar o pagamento</a>");
		atrasada.estado = Assinatura.Estado.SUSPENSA;
		assertThat(email("nao-aprovou-parada", atrasada, new Mudanca(Passo.NAO_APROVOU, Quem.PROVEDOR, null)))
			.contains("Tente com outro cartão, e tudo volta a abrir.");
	}

	/** Só cartão, por enquanto: nenhum e-mail fala de uma forma de pagamento que a pessoa não viu. */
	@Test
	void aDesistenciaFalaSoDoCartao() throws IOException {
		assertThat(email(Passo.DESISTIU, Quem.LIDER, AssinaturaTest.emDia())).contains("até duas faturas").doesNotContain("Pix");
	}

	/** Quem teve a conta suspensa não entra: o convite para ver os planos não sai, e o aviso do dinheiro de volta, sim, sem um botão que não abre. */
	@Test
	void aContaSuspensaSoRecebeOQueEDoDinheiroDela() throws IOException {
		contaAtiva(false);
		notificacoes.aconteceu(AssinaturaTest.emDia(), new Mudanca(Passo.ENCERROU, Quem.SISTEMA, null), 1043, AGORA);
		assertThat(publicados).isEmpty();

		assertThat(email(Passo.DEVOLVEU, Quem.PROVEDOR, AssinaturaTest.emDia())).contains("R$ 49,90", "As regras ficam nos").doesNotContain("eu plano</a>");
		contaAtiva(true);
		assertThat(email(Passo.DEVOLVEU, Quem.PROVEDOR, AssinaturaTest.emDia())).contains("Ver o meu plano</a>", "Meu plano</a>").doesNotContain("As regras ficam nos");
	}

	@Test
	void osOutrosPassosTambemSeLeem() throws IOException {
		for (Passo passo : List.of(Passo.SUSPENDEU, Passo.DESFEZ_CANCELAMENTO, Passo.ENCERROU, Passo.DESISTIU, Passo.DEVOLVEU, Passo.CONTESTOU, Passo.EM_DOBRO)) {
			assertThat(email(passo, Quem.SISTEMA, AssinaturaTest.emDia())).isNotBlank();
		}
		publicados.clear();
		notificacoes.vaiRenovar(AssinaturaTest.emDia(), AGORA);
		assertThat(corpo("vai-renovar")).contains("renova em 10 de fevereiro", "R$ 49,90", "no Visa final 4242");
		publicados.clear();
		notificacoes.ganhouCortesia(7, 3, Instant.parse("2027-02-01T02:59:59Z"), AGORA);
		assertThat(corpo("cortesia")).contains("até 31 de janeiro", "não há cobrança", "porque ganhou um plano").doesNotContain("sua assinatura");
		publicados.clear();
		notificacoes.vendasAbriram(7, AGORA);
		assertThat(corpo("vendas-abriram")).contains("Conhecer o plano", "porque pediu este aviso").doesNotContain("sua assinatura");
	}

	/** Uma assinatura feita na loja de aplicativos: na App Store, só a pessoa cancela e pede o dinheiro de volta. */
	private Assinatura naLoja(String codigo, String nome, Set<Recurso> recursos, String pedirDeVolta) {
		LojaDeAplicativos loja = mock(LojaDeAplicativos.class);
		when(loja.codigo()).thenReturn(codigo);
		when(loja.nome()).thenReturn(nome);
		when(loja.recursos()).thenReturn(recursos);
		when(loja.pedirDeVolta()).thenReturn(Optional.ofNullable(pedirDeVolta));
		when(provedores.loja(codigo)).thenReturn(Optional.of(loja));
		Assinatura a = AssinaturaTest.emDia();
		a.provedor = codigo;
		a.pagamento = nome;
		a.aceite = new Assinatura.Aceite("R$ 49,90 por mês. Renova todo mês, até você cancelar.", "2027-01-01", null, null);
		return a;
	}

	@Test
	void aDaAppStoreMandaCancelarLa() throws IOException {
		Assinatura a = naLoja("apple", "App Store", Set.of(), "https://reportaproblem.apple.com");

		assertThat(email(Passo.COMECOU, Quem.PROVEDOR, a)).contains("Pagamento: App Store", "abra as suas assinaturas na App Store",
				"quem recebe o pedido é a Apple, em reportaproblem.apple.com", "O que você viu ao assinar").doesNotContain("Para desistir", "Você marcou");
		a.estado = Assinatura.Estado.ATRASADA;
		a.atrasadaDesde = AGORA;
		assertThat(email(Passo.FALHOU, Quem.PROVEDOR, a)).contains("Atualize a forma de pagamento na App Store até 17 de janeiro");
		assertThat(email(Passo.EM_DOBRO, Quem.SISTEMA, a)).contains("Só você pode cancelar a segunda").doesNotContain("Cancelamos a segunda");
		publicados.clear();
		notificacoes.vaiRenovar(naLoja("apple", "App Store", Set.of(), "https://reportaproblem.apple.com"), AGORA);
		assertThat(corpo("apple-vai-renovar")).contains(", pela App Store.", "cancele na App Store até a véspera");
	}

	/** O Google deixa cancelar e devolver daqui: para a pessoa, é como a do site. */
	@Test
	void aDoGooglePlaySeResolveEmMeuPlano() throws IOException {
		Assinatura a = naLoja("google", "Google Play", Set.of(Recurso.CANCELAR, Recurso.DEVOLVER), null);

		assertThat(email(Passo.COMECOU, Quem.PROVEDOR, a)).contains("Pagamento: Google Play", "abra Meu plano no Portal do Líder",
				"Para desistir: até 17 de janeiro").doesNotContain("Apple");
		publicados.clear();
		notificacoes.vaiRenovar(a, AGORA);
		assertThat(corpo("google-vai-renovar")).contains(", pelo Google Play.", "cancele até a véspera");
	}

	/** O recibo de cada mês é do provedor: um e-mail nosso por mês seria só barulho. */
	@Test
	void aRenovacaoNaoMandaNada() {
		notificacoes.aconteceu(AssinaturaTest.emDia(), new Mudanca(Passo.RENOVOU, Quem.PROVEDOR, null), 9, AGORA);
		// Nem o pagamento que caiu depois do fim: a notícia é a da devolução, quando ela sai.
		notificacoes.aconteceu(AssinaturaTest.emDia(), new Mudanca(Passo.PAGOU_DEPOIS, Quem.PROVEDOR, null), 10, AGORA);
		assertThat(publicados).isEmpty();
		verify(sino, never()).doPlano(anyLong(), anyString(), anyString(), anyString(), anyString());
	}

	/** O pagamento passou no celular: o computador que está ao lado abre na hora, sem esperar a pessoa recarregar. Vale para tudo o que muda. */
	@Test
	void osAparelhosAbertosLeemOPlanoDeNovo() {
		int passos = 0;
		for (Passo passo : Passo.values()) {
			notificacoes.aconteceu(AssinaturaTest.emDia(), new Mudanca(passo, Quem.PROVEDOR, null), ++passos, AGORA);
		}
		notificacoes.ganhouCortesia(7, 3, null, AGORA);
		notificacoes.cortesiaAcabou(7, 3);
		verify(aparelhos, times(passos + 2)).avisar(7L, Map.of("t", "plano"));
	}

	/** A conta saiu: sobra a assinatura, sem dono. Não há para quem mandar. */
	@Test
	void semContaNaoHaParaQuemMandar() {
		Assinatura a = AssinaturaTest.emDia();
		a.contaId = null;
		notificacoes.aconteceu(a, new Mudanca(Passo.DEVOLVEU, Quem.PROVEDOR, null), 9, AGORA);
		assertThat(publicados).isEmpty();
		verifyNoInteractions(aparelhos);
	}

}
