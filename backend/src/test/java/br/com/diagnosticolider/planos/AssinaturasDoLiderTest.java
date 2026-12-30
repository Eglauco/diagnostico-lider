package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.pagamentos.Checkout;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.PedidoDeAssinatura;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.Motivo;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.NaSessao;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.BancoDosPlanos.Plano;
import br.com.diagnosticolider.planos.BancoDosPlanos.Preco;
import br.com.diagnosticolider.planos.PlanosDtos.Assinar;
import br.com.diagnosticolider.portal.PortalService;

/** O toque em "Ir para o pagamento" e em "Trocar": uma página de pagamento por pessoa, e nunca duas cobranças pelo mesmo mês. */
class AssinaturasDoLiderTest {

	/** Meio-dia de 12 de janeiro, em Brasília. */
	private static final Instant AGORA = Instant.parse("2027-01-12T15:00:00Z");

	private static final String ACEITE = FrasesDosPlanos.autorizacao("Premium", 4990, Periodo.MENSAL);

	private static final PortalService.Pessoa ANA = new PortalService.Pessoa(7L, "ana@exemplo.test", "Ana Prado", true, false, null, null, null, null, false,
			null);

	private final AcessoAosExclusivos acesso = mock(AcessoAosExclusivos.class);

	private final VendaDosPlanos venda = mock(VendaDosPlanos.class);

	private final Provedores provedores = mock(Provedores.class);

	private final ProvedorDePagamentos provedor = mock(ProvedorDePagamentos.class);

	private final BancoDosPlanos planos = mock(BancoDosPlanos.class);

	private final BancoDasAssinaturas assinaturas = mock(BancoDasAssinaturas.class);

	private final AcompanhamentoDasAssinaturas acompanhamento = mock(AcompanhamentoDasAssinaturas.class);

	private final AssinaturasDoLider doLider = new AssinaturasDoLider(acesso, venda, provedores, planos, assinaturas, acompanhamento,
			mock(NotificacoesDosPlanos.class), mock(JdbcClient.class), new TransactionTemplate(mock(PlatformTransactionManager.class)),
			Clock.fixed(AGORA, ZoneOffset.UTC), new AppProperties("https://app.exemplo.test/", null, null, null, null));

	/** A que nasce agora. */
	private Assinatura nova;

	@BeforeEach
	void montar() {
		when(acesso.naSessao(any())).thenReturn(Optional.of(new NaSessao("Gratuito", "Premium", false, Motivo.GRATUITO, null, null, null)));
		when(venda.quemVende()).thenReturn(Optional.of(provedor));
		when(provedor.codigo()).thenReturn("asaas");
		when(provedor.recursos()).thenReturn(Set.of(Recurso.values()));
		when(planos.pago()).thenReturn(new Plano(2, "premium", "Premium", "", List.of(), true, null, null));
		when(planos.precoAVenda(5)).thenReturn(Optional.of(new Preco(5, 2, Periodo.MENSAL, 4990, AGORA, null)));
		when(assinaturas.travarConta(anyLong())).thenReturn(Optional.of("2026-12-27"));
		doAnswer(i -> {
			nova = i.getArgument(0);
			nova.id = 90;
			when(assinaturas.travar(90)).thenReturn(Optional.of(nova));
			return null;
		}).when(assinaturas).abrir(any());
		when(provedor.iniciar(any())).thenReturn(new Checkout("https://asaas.exemplo.test/i/nova", "sub_nova", "cus_1"));
	}

	/** Uma que ela abriu e não pagou. */
	private Assinatura aberta(long id, Instant quando) {
		Assinatura a = AssinaturaTest.nova();
		a.id = id;
		a.codigo = UUID.randomUUID();
		a.provedor = "asaas";
		a.precoId = 5;
		a.criadaEm = quando;
		a.aceite = new Assinatura.Aceite(ACEITE, "2026-12-27", null, null);
		a.checkoutUrl = "https://asaas.exemplo.test/i/" + id;
		when(assinaturas.travar(id)).thenReturn(Optional.of(a));
		return a;
	}

	private String assinar() {
		return doLider.assinar(ANA, new Assinar(5L, ACEITE, null), "10.0.0.1", "Chrome").endereco();
	}

	private static HttpStatus estado(Throwable e) {
		return HttpStatus.valueOf(((RegraNegocioException) e).getStatusCode().value());
	}

	/** Fechou a página, tocou de novo, ou abriu no celular: é a mesma cobrança, e só dá para pagar uma. */
	@Test
	void noMesmoDiaElaContinuaNaMesmaPagina() {
		Assinatura deManha = aberta(80, AGORA.minus(Duration.ofHours(6)));
		when(assinaturas.daConta(7)).thenReturn(List.of(deManha));

		assertThat(assinar()).isEqualTo("https://asaas.exemplo.test/i/80");

		verify(provedor, never()).iniciar(any());
		verify(assinaturas, never()).abrir(any());
	}

	/** A análise do provedor recusou o pagamento de hoje de manhã: a página dele pode não aceitar outro cartão, e ela ganha uma nova. */
	@Test
	void quemNaoFoiAprovadoGanhaUmaPaginaNova() {
		Assinatura deManha = aberta(80, AGORA.minus(Duration.ofHours(6)));
		when(assinaturas.daConta(7)).thenReturn(List.of(deManha));
		when(assinaturas.naoAprovada(80)).thenReturn(true);

		assertThat(assinar()).isEqualTo("https://asaas.exemplo.test/i/nova");
		assertThat(deManha.estado).isEqualTo(Estado.ENCERRADA);
	}

	/** O que ela já pagou está com o provedor: outra página seria pagar duas vezes. */
	@Test
	void comUmPagamentoEmAnaliseNaoHaOQueTrocar() {
		when(assinaturas.valendo(7)).thenReturn(Optional.of(AssinaturaTest.emDia()));
		when(assinaturas.temEmAnalise(7)).thenReturn(true);

		assertThatThrownBy(() -> doLider.trocarPagamento(ANA)).isInstanceOfSatisfying(RegraNegocioException.class, e -> {
			assertThat(estado(e)).isEqualTo(HttpStatus.CONFLICT);
			assertThat(e.getBody().getDetail()).contains("em análise", "Não precisa pagar de novo");
		});
		verify(provedor, never()).paginaDaAssinatura(any(), anyString());
	}

	/** A tela diz que o pagamento está em análise, com ou sem uma assinatura valendo. */
	@Test
	void meuPlanoSabeDoPagamentoEmAnalise() {
		assertThat(doLider.meu(ANA, null).emAnalise()).isFalse();
		when(assinaturas.temEmAnalise(7)).thenReturn(true);
		assertThat(doLider.meu(ANA, null).emAnalise()).isTrue();
	}

	/** A volta da página do pagamento diz que ele foi recusado na análise: a tela não fica esperando o que não vem. */
	@Test
	void aVoltaDizQueOPagamentoNaoFoiAprovado() {
		Assinatura a = aberta(80, AGORA.minus(Duration.ofMinutes(20)));
		when(assinaturas.doCodigo(a.codigo)).thenReturn(Optional.of(a));
		when(acompanhamento.conferir(80)).thenReturn(a);
		assertThat(doLider.conferir(ANA, a.codigo).naoAprovado()).isFalse();

		when(assinaturas.naoAprovada(80)).thenReturn(true);
		assertThat(doLider.conferir(ANA, a.codigo).naoAprovado()).isTrue();

		// Pagou com outro cartão na mesma página, e o plano começou: a recusa de antes já não diz nada.
		a.comecouEm = AGORA;
		assertThat(doLider.conferir(ANA, a.codigo).naoAprovado()).isFalse();
	}

	/** A de ontem já venceu, e a de outro preço não é a que ela aceitou agora: nasce outra página, e a de antes não dá mais para pagar. */
	@Test
	void aNovaPaginaFechaADeAntes() {
		Assinatura deOntem = aberta(80, AGORA.minus(Duration.ofHours(13)));
		Assinatura deOutroPreco = aberta(81, AGORA.minus(Duration.ofHours(1)));
		deOutroPreco.precoId = 4;
		when(assinaturas.daConta(7)).thenReturn(List.of(deOutroPreco, deOntem));

		assertThat(assinar()).isEqualTo("https://asaas.exemplo.test/i/nova");

		assertThat(nova.checkoutRef).isEqualTo("sub_nova");
		assertThat(nova.clienteRef).isEqualTo("cus_1");
		assertThat(nova.estado).isEqualTo(Estado.PENDENTE);
		for (Assinatura velha : List.of(deOntem, deOutroPreco)) {
			assertThat(velha.desfeita).isTrue();
			assertThat(velha.estado).isEqualTo(Estado.ENCERRADA);
			verify(acompanhamento).desfazerDepois(velha, false, AGORA);
			verify(assinaturas).salvar(velha);
		}
		verify(acompanhamento, never()).desfazerDepois(nova, false, AGORA);
	}

	/** O cadastro de uma página abandonada sai do provedor com ela, e levaria a nova junto. Só quem já pagou volta com o mesmo. */
	@Test
	void aPaginaNovaNaoUsaOCadastroDaQueNinguemPagou() {
		Assinatura abandonada = aberta(80, AGORA.minus(Duration.ofDays(6)));
		abandonada.clienteRef = "cus_da_abandonada";
		Assinatura deOutroProvedor = paga("simulado", "cli_de_outro");
		when(assinaturas.daConta(7)).thenReturn(List.of(abandonada, deOutroProvedor));
		assinar();
		assertThat(cadastroPedido()).isNull();

		when(assinaturas.daConta(7)).thenReturn(List.of(abandonada, deOutroProvedor, paga("asaas", "cus_que_pagou"), paga("asaas", "cus_mais_antigo")));
		assinar();
		assertThat(cadastroPedido()).isEqualTo("cus_que_pagou");
	}

	private static Assinatura paga(String provedor, String cliente) {
		Assinatura a = AssinaturaTest.emDia();
		a.provedor = provedor;
		a.clienteRef = cliente;
		a.estado = Estado.ENCERRADA;
		return a;
	}

	/** O que foi no último pedido ao provedor. */
	private String cadastroPedido() {
		var pedido = ArgumentCaptor.forClass(PedidoDeAssinatura.class);
		verify(provedor, atLeastOnce()).iniciar(pedido.capture());
		return pedido.getValue().cliente();
	}

	/** Dois aparelhos ao mesmo tempo: enquanto o provedor abria esta, nasceu uma mais nova. Esta se fecha, e a pessoa não a recebe. */
	@Test
	void aQueDemorouAAbrirDaLugarAMaisNova() {
		when(provedor.iniciar(any())).thenAnswer(i -> {
			nova.desfazer(Assinatura.Quem.SISTEMA, "Abriu outra página de pagamento.", AGORA);
			return new Checkout("https://asaas.exemplo.test/i/nova", "sub_nova", "cus_1");
		});

		assertThatThrownBy(this::assinar).satisfies(e -> assertThat(estado(e)).isEqualTo(HttpStatus.CONFLICT));

		assertThat(nova.checkoutUrl).isNull();
		assertThat(nova.checkoutRef).as("é por ele que ela se fecha no provedor").isEqualTo("sub_nova");
		verify(acompanhamento).desfazerDepois(nova, false, AGORA);
	}

	/** Sem a resposta dele, não dá para saber se a cobrança nasceu: ela é desfeita, e a pessoa tenta de novo. */
	@Test
	void comOProvedorForaDoArNadaFicaAberto() {
		when(provedor.iniciar(any())).thenThrow(FalhaNoProvedor.passageira("fora do ar", null));

		assertThatThrownBy(this::assinar).satisfies(e -> assertThat(estado(e)).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));

		assertThat(nova.desfeita).isTrue();
		verify(acompanhamento).desfazerDepois(nova, false, AGORA);
	}

	/** O preço mudou enquanto ela lia: nada se abre com o de antes. */
	@Test
	void aFraseQueElaAceitouTemDeSerADeAgora() {
		assertThatThrownBy(() -> doLider.assinar(ANA, new Assinar(5L, "Autorizo a cobrança de R$ 39,90.", null), null, null)).hasMessageContaining("409");
		verify(provedor, never()).iniciar(any());
	}

	// ------------------------------------------------------------------ trocar o cartão

	private String porQueNaoTroca(Instant valeAte) {
		Assinatura a = AssinaturaTest.emDia();
		a.valeAte = valeAte;
		when(assinaturas.valendo(7)).thenReturn(Optional.of(a));
		when(acompanhamento.provedorDe(a)).thenReturn(provedor);
		when(provedor.trocaPagandoAProxima()).thenReturn(OptionalInt.of(40));
		when(provedor.paginaDaAssinatura(any(), anyString())).thenReturn(Optional.empty());
		try {
			doLider.trocarPagamento(ANA);
			throw new AssertionError("abriu uma página que não existe");
		}
		catch (RegraNegocioException e) {
			return e.getBody().getDetail();
		}
	}

	/** Onde trocar é pagar a próxima cobrança, e ela ainda não abriu, a pessoa lê o dia em que dá. */
	@Test
	void antesDeAProximaAbrirElaLeAPartirDeQuando() {
		assertThat(porQueNaoTroca(Instant.parse("2027-02-12T03:00:00Z"))).as("assinou hoje: a próxima abre de madrugada").contains("a partir de amanhã.");
		assertThat(porQueNaoTroca(Instant.parse("2027-03-12T03:00:00Z"))).as("já pagou a de fevereiro").contains("a partir de 1º\u00a0de fevereiro.");
	}

	private String trocaDesde(String comecouEm, String valeAte) {
		Assinatura a = AssinaturaTest.emDia();
		a.comecouEm = Instant.parse(comecouEm);
		a.valeAte = Instant.parse(valeAte);
		when(assinaturas.valendo(7)).thenReturn(Optional.of(a));
		when(planos.chaves()).thenReturn(new BancoDosPlanos.Chaves(true, true, 7, null, null));
		when(provedores.doCodigo(a.provedor)).thenReturn(Optional.of(provedor));
		when(provedor.trocaPagandoAProxima()).thenReturn(OptionalInt.of(40));
		return doLider.meu(ANA, null).assinatura().trocaDesde();
	}

	/** A tela não oferece um botão que ainda não funciona: ela já diz o dia. */
	@Test
	void aTelaSabeAntesDoToqueDesdeQuandoDaParaTrocar() {
		assertThat(trocaDesde("2027-01-12T14:00:00Z", "2027-02-12T14:00:00Z")).as("assinou hoje").isEqualTo("amanhã");
		assertThat(trocaDesde("2027-01-12T02:30:00Z", "2027-02-11T02:30:00Z")).as("assinou ontem, às 23h30 de Brasília").isNull();
		assertThat(trocaDesde("2027-01-10T14:00:00Z", "2027-02-10T14:00:00Z")).as("assinou há dois dias").isNull();
		assertThat(trocaDesde("2027-01-10T14:00:00Z", "2027-03-12T03:00:00Z")).as("já pagou a de fevereiro").isEqualTo("1º\u00a0de fevereiro");
		assertThat(trocaDesde("2027-01-10T14:00:00Z", "2027-02-21T14:00:00Z")).as("a próxima abre nesta madrugada").isEqualTo("amanhã");
		assertThat(trocaDesde("2026-06-10T14:00:00Z", "2027-02-20T14:00:00Z")).as("abriu hoje").isNull();
	}

	@Test
	void aTrocaAbreAPaginaDoProvedorEVoltaParaMeuPlano() {
		Assinatura a = AssinaturaTest.emDia();
		a.codigo = UUID.randomUUID();
		when(assinaturas.valendo(7)).thenReturn(Optional.of(a));
		when(acompanhamento.provedorDe(a)).thenReturn(provedor);
		when(provedor.paginaDaAssinatura(any(), anyString())).thenReturn(Optional.of("https://asaas.exemplo.test/i/de-fevereiro"));

		assertThat(doLider.trocarPagamento(ANA).endereco()).isEqualTo("https://asaas.exemplo.test/i/de-fevereiro");
		verify(provedor).paginaDaAssinatura(a.referencias(), "https://app.exemplo.test/portal-lider/meu-plano?assinatura=" + a.codigo);
	}

}
