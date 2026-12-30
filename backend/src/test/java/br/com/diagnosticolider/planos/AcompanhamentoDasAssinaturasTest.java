package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.BancoDasAssinaturas.ADesfazer;

/** A conversa com o provedor: a leitura que vence, o cancelamento que ele ainda não soube, o pagamento em dobro e a devolução. */
class AcompanhamentoDasAssinaturasTest {

	private static final Instant AGORA = Instant.parse("2027-01-12T15:00:00Z");

	private static final Instant DIA_10_DE_FEVEREIRO = Instant.parse("2027-02-10T15:00:00Z");

	private static final Instant HA_UM_MES = Instant.parse("2026-12-12T15:00:00Z");

	private final BancoDasAssinaturas banco = mock(BancoDasAssinaturas.class);

	private final ProvedorDePagamentos provedor = mock(ProvedorDePagamentos.class);

	private final Provedores provedores = mock(Provedores.class);

	private final NotificacoesDosPlanos notificacoes = mock(NotificacoesDosPlanos.class);

	private AcompanhamentoDasAssinaturas acompanhamento;

	@BeforeEach
	void montar() {
		when(provedor.recursos()).thenReturn(EnumSet.allOf(Recurso.class));
		when(provedores.doCodigo("simulado")).thenReturn(Optional.of(provedor));
		acompanhamento = new AcompanhamentoDasAssinaturas(banco, provedores, notificacoes, mock(ApplicationEventPublisher.class),
				new TransactionTemplate(mock(PlatformTransactionManager.class)), Clock.fixed(AGORA, ZoneOffset.UTC));
	}

	private Assinatura guardada(Assinatura a) {
		when(banco.doId(a.id)).thenReturn(Optional.of(a));
		when(banco.travar(a.id)).thenReturn(Optional.of(a));
		return a;
	}

	/** Começou há um mês, e o que foi pago vale até agora. */
	private Assinatura noDiaDeRenovar() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.comecouEm = HA_UM_MES;
		a.valeAte = AGORA;
		return a;
	}

	/** O que o provedor conta depois da renovação: a primeira cobrança, que este servidor já conhecia, e a deste mês. */
	private void renovouLa(Retrato.Situacao situacao, boolean renova) {
		when(banco.guardar(any(), org.mockito.ArgumentMatchers.argThat(c -> c != null && c.referencia().equals("c1")), any()))
			.thenReturn(Optional.of(CobrancaNoProvedor.Situacao.PAGA));
		when(provedor.consultar(any())).thenReturn(Optional.of(new Retrato(situacao, "sub_1", "cli_1", renova, HA_UM_MES, Instant.parse("2027-02-12T15:00:00Z"),
				"Visa final 4242", List.of(paga("c1", HA_UM_MES), paga("c2", AGORA)))));
	}

	private static CobrancaNoProvedor paga(String ref, Instant quando) {
		return new CobrancaNoProvedor(ref, 4990, CobrancaNoProvedor.Situacao.PAGA, "Visa final 4242", quando, quando, null, null);
	}

	private void oProvedorDiz(boolean renova, CobrancaNoProvedor.Situacao pagamento) {
		when(provedor.consultar(any())).thenReturn(Optional.of(new Retrato(Retrato.Situacao.EM_DIA, "sub_1", "cli_1", renova, AGORA, DIA_10_DE_FEVEREIRO,
				"Visa final 4242", List.of(new CobrancaNoProvedor("c1", 4990, pagamento, "Visa final 4242", AGORA, AGORA, null, null)))));
	}

	/** A pessoa cancelou, e o pedido ao provedor ainda não chegou: a leitura de agora diz que renova, e não vale. */
	@Test
	void quemCancelouNaoVoltaARenovarPorUmaLeituraDeAntes() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.cancelar(Quem.LIDER, null, AGORA);
		when(banco.vaiDesfazer(a.id)).thenReturn(true);
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(a.id);

		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
		verify(notificacoes, never()).aconteceu(any(), any(), anyLong(), any());
	}

	/** A página do pagamento foi aberta, e ninguém daqui sabe ainda no que deu. */
	private Assinatura comAPaginaAberta(Instant conferida) {
		Assinatura a = guardada(AssinaturaTest.nova());
		a.checkoutUrl = "https://provedor.exemplo.test/pagar/1";
		a.conferidaEm = conferida;
		when(banco.daConta(a.contaId)).thenReturn(List.of(a));
		return a;
	}

	/** Pagou, fechou a página antes de voltar, e o aviso se perdeu: ao tocar em "Assinar" de novo, o servidor descobre que ela já pagou. */
	@Test
	void quemPagouENaoVoltouNaoPagaDeNovo() {
		Assinatura a = comAPaginaAberta(null);
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferirAQueEspera(a.contaId, Duration.ofSeconds(4));

		assertThat(a.estado).isEqualTo(Estado.ATIVA);
	}

	/** Quem abre e fecha a mesma tela não faz o servidor perguntar toda vez. Uma compra da loja não tem página, e também não entra aqui. */
	@Test
	void quemAcabouDePerguntarNaoPerguntaDeNovo() {
		Assinatura a = comAPaginaAberta(AGORA.minusSeconds(3));

		acompanhamento.conferirAQueEspera(a.contaId, Duration.ofSeconds(4));
		a.conferidaEm = null;
		a.checkoutUrl = null;
		acompanhamento.conferirAQueEspera(a.contaId, Duration.ofSeconds(4));

		verify(provedor, never()).consultar(any());
	}

	/** Com o provedor fora do ar, a pessoa continua: quem diz que não dá é a página do pagamento. */
	@Test
	void semRespostaDoProvedorFicaOQueJaSeSabia() {
		Assinatura a = comAPaginaAberta(null);
		when(provedor.consultar(any())).thenThrow(FalhaNoProvedor.passageira("Fora do ar.", null));

		acompanhamento.conferirAQueEspera(a.contaId, Duration.ofSeconds(4));

		assertThat(a.estado).isEqualTo(Estado.PENDENTE);
	}

	/** O provedor conta sempre o que ainda falta pagar. A que não veio mais foi apagada lá, e a tela não pode continuar cobrando por ela. */
	@Test
	void aCobrancaQueSumiuDeLaDeixaDeSerDevida() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(a.id);

		verify(banco).cancelarAsQueSumiram(eq(a), org.mockito.ArgumentMatchers.argThat(vieram -> vieram.size() == 1 && vieram.getFirst().referencia().equals("c1")));
	}

	/** Duas leituras ao mesmo tempo: vale a que começou por último. */
	@Test
	void umaLeituraMaisVelhaQueAGravadaNaoVale() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.conferidaEm = AGORA.plusSeconds(1);
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.PAGA);

		assertThatThrownBy(() -> acompanhamento.conferir(a.id)).isInstanceOf(FalhaNoProvedor.class);
		assertThat(a.estado).isEqualTo(Estado.ATIVA);
		verify(banco, never()).salvar(any());
	}

	@Test
	void quemPagouDuasVezesRecebeASegundaDeVolta() {
		Assinatura primeira = guardada(AssinaturaTest.emDia());
		Assinatura segunda = AssinaturaTest.nova();
		segunda.id = 2;
		guardada(segunda);
		when(banco.valendo(7L)).thenReturn(Optional.of(primeira));
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(2);

		assertThat(primeira.estado).isEqualTo(Estado.ATIVA);
		assertThat(segunda.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(segunda.aDevolverDesde).isEqualTo(AGORA);
		verify(banco).desfazerNoProvedor(segunda, true, AGORA);
		verify(notificacoes).aconteceu(eq(segunda), org.mockito.ArgumentMatchers.argThat(m -> m.passo() == Passo.EM_DOBRO), anyLong(), any());
	}

	/** Quem ia sair e assinou de novo (outro cartão, o anual) fica só com a nova. */
	@Test
	void umaNovaTomaOLugarDaQueIaAcabar() {
		Assinatura velha = guardada(AssinaturaTest.emDia());
		velha.cancelar(Quem.LIDER, null, AGORA);
		Assinatura nova = AssinaturaTest.nova();
		nova.id = 2;
		guardada(nova);
		when(banco.valendo(7L)).thenReturn(Optional.of(velha));
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(2);

		assertThat(velha.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(nova.estado).isEqualTo(Estado.ATIVA);
		verify(banco).desfazerNoProvedor(velha, false, AGORA);
		// A velha sai do lugar antes de a nova ocupar: no banco só pode haver uma valendo por pessoa.
		var ordem = org.mockito.Mockito.inOrder(banco);
		ordem.verify(banco).salvar(velha);
		ordem.verify(banco).salvar(nova);
	}

	// ------------------------------------------------------------------ o pagamento que chega quando ninguém mais usa

	/** A página do pagamento ficou aberta em outro aparelho, a pessoa excluiu a conta, e o pagamento caiu depois. */
	@Test
	void oPagamentoDeQuemJaSaiuVoltaInteiro() {
		Assinatura a = AssinaturaTest.nova();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", AGORA.minusSeconds(3600));
		a.contaId = null;
		guardada(a);
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(a.id);

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.aDevolverDesde).isEqualTo(AGORA);
		// Sem o código de lá, não haveria a quem pedir a devolução.
		assertThat(a.assinaturaRef).isEqualTo("sub_1");
		verify(banco).desfazerNoProvedor(a, true, AGORA);
		verify(banco).anotar(eq(a), passo(Passo.PAGOU_DEPOIS), any());
	}

	/** A que ninguém pagou a tempo não foi desfeita por ninguém: o pagamento ainda a abriria, se a conta existisse. */
	@Test
	void oPagamentoAtrasadoDeUmaContaExcluidaTambemVolta() {
		Assinatura a = AssinaturaTest.nova();
		a.passarOTempo(AGORA.plus(Duration.ofDays(20)), 7);
		a.contaId = null;
		guardada(a);
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(a.id);

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		verify(banco).desfazerNoProvedor(a, true, AGORA);
		verify(notificacoes, never()).aconteceu(any(), passo(Passo.COMECOU), anyLong(), any());
	}

	/** O provedor cobrou mais um mês de quem já tinha saído: volta só esse mês, e ele ouve de novo que pare. */
	@Test
	void aRenovacaoQueCaiDepoisDoFimVolta() {
		Assinatura a = AssinaturaTest.emDia();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", AGORA.minus(Duration.ofDays(1)));
		a.contaId = null;
		guardada(a);
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(a.id);

		assertThat(a.aDevolverDesde).isEqualTo(AGORA);
		verify(banco).desfazerNoProvedor(a, true, AGORA);
	}

	/** O pagamento que já estava aqui é o do período que a pessoa usou: ele não volta, mas a cobrança precisa parar. */
	@Test
	void oPagamentoDeAntesDoFimNaoVolta() {
		Assinatura a = AssinaturaTest.emDia();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", AGORA);
		guardada(a);
		when(banco.guardar(any(), any(), any())).thenReturn(Optional.of(CobrancaNoProvedor.Situacao.PAGA));
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(a.id);

		assertThat(a.aDevolverDesde).isNull();
		verify(banco).desfazerNoProvedor(a, false, AGORA);
	}

	/** A conta estava suspensa e sem pagar, e o cartão passou antes de o provedor saber: a pessoa não entra, e o dinheiro volta. */
	@Test
	void oPagamentoDeUmaContaSuspensaVolta() {
		Assinatura a = AssinaturaTest.emDia();
		a.estado = Estado.SUSPENSA;
		a.atrasadaDesde = AGORA.minus(Duration.ofDays(9));
		a.cancelar(Quem.EQUIPE, PlanosAoSuspenderConta.MOTIVO, AGORA.minusSeconds(60));
		guardada(a);
		when(banco.suspensa(7L)).thenReturn(true);
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.conferir(a.id);

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.motivo).isEqualTo(PlanosAoSuspenderConta.MOTIVO);
		verify(banco).desfazerNoProvedor(a, true, AGORA);
		verify(notificacoes, never()).aconteceu(any(), passo(Passo.VOLTOU), anyLong(), any());
	}

	/** O mês que a pessoa já usou não volta porque a conta foi suspensa: só volta o que entrou depois. */
	@Test
	void semPagamentoNovoNadaVoltaParaQuemFoiSuspenso() {
		Assinatura a = noDiaDeRenovar();
		a.estado = Estado.ATRASADA;
		a.atrasadaDesde = AGORA.minusSeconds(7200);
		a.cancelar(Quem.EQUIPE, PlanosAoSuspenderConta.MOTIVO, AGORA.minusSeconds(60));
		when(banco.suspensa(7L)).thenReturn(true);
		when(banco.guardar(any(), any(), any())).thenReturn(Optional.of(CobrancaNoProvedor.Situacao.PAGA));
		// O Google a mostra cancelada, com a data de fim que a carência esticou.
		when(provedor.consultar(any())).thenReturn(Optional.of(new Retrato(Retrato.Situacao.EM_DIA, "sub_1", null, false, HA_UM_MES,
				AGORA.plus(Duration.ofDays(5)), "Google Play", List.of(paga("c1", HA_UM_MES)))));

		acompanhamento.conferir(a.id);

		assertThat(a.aDevolverDesde).isNull();
		verify(banco, never()).desfazerNoProvedor(any(), eq(true), any());
	}

	/** Cancelou com o boleto em aberto, e ele compensou no dia seguinte: a assinatura não volta, e o dinheiro sim. */
	@Test
	void oBoletoQueCompensaDepoisDoCancelamentoVolta() {
		Assinatura a = noDiaDeRenovar();
		a.estado = Estado.ATRASADA;
		a.atrasadaDesde = AGORA.minusSeconds(7200);
		a.cancelar(Quem.LIDER, null, AGORA.minusSeconds(3600));
		renovouLa(Retrato.Situacao.ENCERRADA, false);

		acompanhamento.conferir(a.id);

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.aDevolverDesde).isEqualTo(AGORA);
		// Nada mais a abre: sem isto, a própria devolução contaria outra vez que o dinheiro voltou.
		assertThat(a.desfeita).isTrue();
		verify(banco).desfazerNoProvedor(a, true, AGORA);
		verify(banco).anotar(eq(a), passo(Passo.PAGOU_DEPOIS), any());
		verify(notificacoes, never()).aconteceu(any(), any(), anyLong(), any());
	}

	/** O cancelamento ainda estava na fila, com o provedor fora do ar, e a renovação passou. A pessoa já leu que não haveria outra cobrança. */
	@Test
	void aRenovacaoQuePassaAntesDeOProvedorSaberDoCancelamentoVolta() {
		Assinatura a = noDiaDeRenovar();
		a.valeAte = AGORA.plusSeconds(1);
		a.cancelar(Quem.LIDER, null, AGORA.minusSeconds(3600));
		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
		when(banco.vaiDesfazer(a.id)).thenReturn(true);
		renovouLa(Retrato.Situacao.EM_DIA, true);

		acompanhamento.conferir(a.id);

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.aDevolverDesde).isEqualTo(AGORA);
		verify(banco).desfazerNoProvedor(a, true, AGORA);
		verify(notificacoes, never()).aconteceu(any(), passo(Passo.RENOVOU), anyLong(), any());
	}

	/** Pagou, e o provedor nunca abriu a assinatura: dias depois, o dinheiro volta sozinho. */
	@Test
	void oPrimeiroPagamentoQueNaoAbriuNadaVolta() {
		Assinatura a = guardada(AssinaturaTest.nova());
		a.passarOTempo(AGORA.plus(Duration.ofDays(20)), 7);
		when(provedor.consultar(any())).thenReturn(Optional.of(new Retrato(Retrato.Situacao.AGUARDANDO, "sub_1", null, false, null, null, null,
				List.of(paga("c1", AGORA.minus(Duration.ofDays(3)))))));

		acompanhamento.conferir(a.id);

		assertThat(a.aDevolverDesde).isEqualTo(AGORA);
		verify(banco).desfazerNoProvedor(a, true, AGORA);
	}

	/** A da App Store de quem foi suspenso continua: daqui não dá para cancelar nem devolver, e a pessoa já leu como faz. */
	@Test
	void aDaAppStoreDeUmaContaSuspensaContinuaComoLa() {
		LojaDeAplicativos apple = loja("apple");
		Assinatura a = guardada(AssinaturaTest.nova());
		a.provedor = "apple";
		when(banco.suspensa(7L)).thenReturn(true);
		when(apple.consultar(any())).thenReturn(Optional.of(naLoja(false)));

		acompanhamento.conferir(a.id);

		assertThat(a.estado).isEqualTo(Estado.ATIVA);
	}

	/** A compra continuou em outra assinatura, com o mesmo código da loja: a que já tinha acabado não o toma de volta. */
	@Test
	void aQueAcabouNaoTomaOCodigoDaNova() {
		loja("google", Recurso.CANCELAR);
		LojaDeAplicativos google = (LojaDeAplicativos) provedores.doCodigo("google").orElseThrow();
		Assinatura velha = AssinaturaTest.nova();
		velha.provedor = "google";
		velha.desfazer(Quem.SISTEMA, "Continuou em outra compra, na mesma loja.", AGORA);
		guardada(velha);
		Assinatura dona = AssinaturaTest.emDia();
		dona.id = 2;
		when(banco.comOMesmoCodigo(velha)).thenReturn(List.of(dona));
		when(google.consultar(any())).thenReturn(Optional.of(naLoja(false)));

		acompanhamento.conferir(velha.id);

		assertThat(velha.assinaturaRef).isNull();
		assertThat(dona.assinaturaRef).isEqualTo("sub_1");
		verify(banco, never()).desfazerNoProvedor(any(), anyBoolean(), any());
	}

	/** A pessoa pediu o dinheiro aqui e também no banco: é o banco quem devolve, e ela não ouve duas vezes a mesma coisa. */
	@Test
	void aContestacaoNoBancoFechaADevolucaoDaqui() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.desistir(Quem.LIDER, AGORA);
		when(banco.cobrancas(a.id)).thenReturn(List.of(cobranca("c1", CobrancaNoProvedor.Situacao.CONTESTADA)));
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.CONTESTADA);

		acompanhamento.conferir(a.id);

		assertThat(a.aDevolverDesde).isNull();
		verify(banco).anotar(eq(a), passo(Passo.CONTESTOU), any());
		verify(notificacoes, never()).aconteceu(any(), any(), anyLong(), any());
	}

	@Test
	void aDevolucaoTerminaQuandoOProvedorConfirma() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.desistir(Quem.LIDER, AGORA);
		when(banco.cobrancas(a.id)).thenReturn(List.of(cobranca("c1", CobrancaNoProvedor.Situacao.DEVOLVIDA)));
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.DEVOLVIDA);

		acompanhamento.conferir(a.id);

		assertThat(a.aDevolverDesde).isNull();
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		verify(notificacoes).aconteceu(eq(a), eq(new Assinatura.Mudanca(Passo.DEVOLVEU, Quem.PROVEDOR, null, 4990)), anyLong(), any());
	}

	/** Pagou de uma vez as duas que estavam em aberto, depois de a assinatura acabar: a devolução só termina com as duas, e diz o total. */
	@Test
	void aDevolucaoSoTerminaQuandoTudoVoltou() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.desfazer(Quem.SISTEMA, "O pagamento não veio.", AGORA.minus(Duration.ofDays(1)));
		a.aDevolverDesde = AGORA;
		var velha = cobranca("c1", CobrancaNoProvedor.Situacao.PAGA, HA_UM_MES);
		when(banco.guardar(any(), any(), any())).thenReturn(Optional.of(CobrancaNoProvedor.Situacao.PAGA));
		when(banco.cobrancas(a.id)).thenReturn(
				List.of(cobranca("c3", CobrancaNoProvedor.Situacao.DEVOLVIDA), cobranca("c2", CobrancaNoProvedor.Situacao.PAGA), velha));
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.DEVOLVIDA);

		acompanhamento.conferir(a.id);
		assertThat(a.aDevolverDesde).isEqualTo(AGORA);

		when(banco.cobrancas(a.id)).thenReturn(
				List.of(cobranca("c3", CobrancaNoProvedor.Situacao.DEVOLVIDA), cobranca("c2", CobrancaNoProvedor.Situacao.DEVOLVIDA), velha));
		acompanhamento.conferir(a.id);
		assertThat(a.aDevolverDesde).isNull();
		verify(notificacoes).aconteceu(eq(a), eq(new Assinatura.Mudanca(Passo.DEVOLVEU, Quem.PROVEDOR, null, 9980)), anyLong(), any());
	}

	// ------------------------------------------------------------------ o que falta pedir ao provedor

	/** O mês que ela já usou não volta. */
	@Test
	void devolveSoOPagamentoMaisNovo() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.comecouEm = HA_UM_MES;
		a.desistir(Quem.LIDER, AGORA);
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(new ADesfazer(a.id, true, AGORA, 0)));
		when(banco.cobrancas(a.id)).thenReturn(List.of(cobranca("c3", CobrancaNoProvedor.Situacao.ABERTA), cobranca("c2", CobrancaNoProvedor.Situacao.PAGA),
				cobranca("c1", CobrancaNoProvedor.Situacao.PAGA, HA_UM_MES)));
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.DEVOLVIDA);

		acompanhamento.desfazerOQueFalta();

		verify(provedor).cancelar(any());
		verify(provedor).devolver(any(), eq("c2"));
		verify(provedor, never()).devolver(any(), eq("c1"));
		verify(banco).desfeita(new ADesfazer(a.id, true, AGORA, 0));
	}

	/** Trocou o cartão pagando já fevereiro e desistiu em seguida: voltam os dois, e a tela disse o total antes. */
	@Test
	void devolveTambemOMesPagoAdiantado() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		var deJaneiro = cobranca("c1", CobrancaNoProvedor.Situacao.PAGA, a.comecouEm);
		var deFevereiro = new BancoDasAssinaturas.Cobranca(2, 1, "c2", 4990, CobrancaNoProvedor.Situacao.PAGA, "Mastercard final 8275", DIA_10_DE_FEVEREIRO,
				AGORA.minusSeconds(3600), null, null, a.comecouEm);
		assertThat(AcompanhamentoDasAssinaturas.quantoVolta(a, List.of(deJaneiro), AGORA)).isEqualTo(4990);
		assertThat(AcompanhamentoDasAssinaturas.quantoVolta(a, List.of(deFevereiro, deJaneiro), AGORA)).isEqualTo(9980);
		assertThat(AcompanhamentoDasAssinaturas.quantoVolta(a, List.of(deFevereiro, deJaneiro), DIA_10_DE_FEVEREIRO)).as("janeiro acabou").isEqualTo(4990);

		a.desistir(Quem.LIDER, AGORA);
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(new ADesfazer(a.id, true, AGORA, 0)));
		when(banco.cobrancas(a.id)).thenReturn(List.of(deFevereiro, deJaneiro));
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.DEVOLVIDA);
		assertThat(acompanhamento.quantoFaltaVoltar(a)).isEqualTo(9980);

		acompanhamento.desfazerOQueFalta();

		verify(provedor).devolver(any(), eq("c1"));
		verify(provedor).devolver(any(), eq("c2"));
	}

	/** Uma delas a equipe recebeu por fora, e o provedor não tem o que devolver: a outra volta na hora, e a que falta continua na lista. */
	@Test
	void aDevolucaoRecusadaNaoSeguraAOutra() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		var deJaneiro = cobranca("c1", CobrancaNoProvedor.Situacao.PAGA, a.comecouEm);
		var deFevereiro = new BancoDasAssinaturas.Cobranca(2, 1, "c2", 4990, CobrancaNoProvedor.Situacao.PAGA, null, DIA_10_DE_FEVEREIRO, AGORA.minusSeconds(3600), null,
				null, a.comecouEm);
		a.desistir(Quem.LIDER, AGORA);
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(new ADesfazer(a.id, true, AGORA, 0)));
		when(banco.cobrancas(a.id)).thenReturn(List.of(deFevereiro, deJaneiro));
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.PAGA);
		org.mockito.Mockito.doThrow(FalhaNoProvedor.definitiva("Só as confirmadas voltam.")).when(provedor).devolver(any(), eq("c2"));

		acompanhamento.desfazerOQueFalta();

		verify(provedor).devolver(any(), eq("c1"));
		verify(banco).naoDesfez(a.id, "Só as confirmadas voltam.", AGORA.plus(Duration.ofMinutes(1)));
		verify(banco, never()).desfeita(any());
	}

	/** Os que caíram depois do fim voltam todos. O mês que ela usou, não. */
	@Test
	void devolveTudoOQueCaiuDepoisDoFim() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.desfazer(Quem.SISTEMA, "O pagamento não veio.", AGORA.minus(Duration.ofDays(1)));
		a.aDevolverDesde = AGORA;
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(new ADesfazer(a.id, true, AGORA, 0)));
		when(banco.cobrancas(a.id)).thenReturn(List.of(cobranca("c3", CobrancaNoProvedor.Situacao.PAGA), cobranca("c2", CobrancaNoProvedor.Situacao.PAGA),
				cobranca("c1", CobrancaNoProvedor.Situacao.PAGA, HA_UM_MES)));
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.DEVOLVIDA);

		acompanhamento.desfazerOQueFalta();

		verify(provedor).devolver(any(), eq("c3"));
		verify(provedor).devolver(any(), eq("c2"));
		verify(provedor, never()).devolver(any(), eq("c1"));
	}

	/** Com a chave de outro ambiente, o provedor diz que não a conhece: por uns dias, isso não vale como "já parou de cobrar". */
	@Test
	void oProvedorQueNaoAConheceOuveDeNovo() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.cancelar(Quem.LIDER, null, AGORA);
		when(provedor.consultar(any())).thenReturn(Optional.empty());

		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(new ADesfazer(a.id, false, AGORA, 0)));
		acompanhamento.desfazerOQueFalta();
		verify(banco, never()).desfeita(any());
		verify(banco).naoDesfez(eq(a.id), anyString(), any());

		ADesfazer diasDepois = new ADesfazer(a.id, false, AGORA, 9);
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(diasDepois));
		acompanhamento.desfazerOQueFalta();
		verify(banco).desfeita(diasDepois);
	}

	/** O pagamento caiu e o provedor ainda não o mostra: dar o pedido por feito deixaria a pessoa sem o dinheiro. */
	@Test
	void semVerOPagamentoADevolucaoContinuaNaLista() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.desistir(Quem.LIDER, AGORA);
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(new ADesfazer(a.id, true, AGORA, 0)));
		when(banco.cobrancas(a.id)).thenReturn(List.of(cobranca("c1", CobrancaNoProvedor.Situacao.ABERTA)));
		when(provedor.consultar(any())).thenReturn(Optional.empty());

		acompanhamento.desfazerOQueFalta();

		verify(provedor, never()).devolver(any(), anyString());
		verify(banco, never()).desfeita(any());
		verify(banco).naoDesfez(eq(a.id), anyString(), any());
	}

	@Test
	void oQueJaVoltouNaoEPedidoDeNovo() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.comecouEm = HA_UM_MES;
		a.desistir(Quem.LIDER, AGORA);
		ADesfazer pedido = new ADesfazer(a.id, true, AGORA, 2);
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(pedido));
		when(banco.cobrancas(a.id))
			.thenReturn(List.of(cobranca("c2", CobrancaNoProvedor.Situacao.DEVOLVIDA), cobranca("c1", CobrancaNoProvedor.Situacao.PAGA, HA_UM_MES)));
		oProvedorDiz(false, CobrancaNoProvedor.Situacao.DEVOLVIDA);

		acompanhamento.desfazerOQueFalta();

		verify(provedor, never()).devolver(any(), anyString());
		verify(banco).desfeita(pedido);
	}

	/** Quem foi para o pagamento e não pagou: sem este pedido, a página que ficou aberta começaria a cobrar semanas depois. */
	@Test
	void aPaginaQueNinguemPagouTambemPara() {
		Assinatura a = guardada(AssinaturaTest.nova());
		a.criadaEm = AGORA.minus(Duration.ofDays(6));
		when(banco.vivas()).thenReturn(List.of(a.id));

		acompanhamento.passarOTempo(7);

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		// Um pagamento que ainda caia abre o plano: ela não foi desfeita por ninguém.
		assertThat(a.desfeita).isFalse();
		verify(banco).desfazerNoProvedor(a, false, AGORA);
	}

	/** Na loja de aplicativos não há página aberta: quem não comprou não deixou nada por lá. */
	@Test
	void aCompraQueNaoSaiuNaLojaNaoTemOQueParar() {
		loja("google", Recurso.CANCELAR);
		Assinatura a = guardada(AssinaturaTest.nova());
		a.provedor = "google";
		a.criadaEm = AGORA.minus(Duration.ofDays(6));
		when(banco.vivas()).thenReturn(List.of(a.id));

		acompanhamento.passarOTempo(7);

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		verify(banco, never()).desfazerNoProvedor(any(), anyBoolean(), any());
	}

	@Test
	void oQueOProvedorNaoFezVoltaMaisTarde() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.cancelar(Quem.LIDER, null, AGORA);
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(new ADesfazer(a.id, false, AGORA, 1)));
		org.mockito.Mockito.doThrow(FalhaNoProvedor.passageira("Fora do ar.", null)).when(provedor).cancelar(any());

		acompanhamento.desfazerOQueFalta();

		verify(banco).naoDesfez(a.id, "Fora do ar.", AGORA.plus(Duration.ofMinutes(5)));
		verify(banco, never()).desfeita(any());
	}

	/** Só sai da lista quando ele confirma. */
	@Test
	void enquantoOProvedorDizQueRenovaOPedidoContinua() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.cancelar(Quem.LIDER, null, AGORA);
		when(banco.vaiDesfazer(a.id)).thenReturn(true);
		when(banco.aDesfazer(any(), anyInt())).thenReturn(List.of(new ADesfazer(a.id, false, AGORA, 0)));
		oProvedorDiz(true, CobrancaNoProvedor.Situacao.PAGA);

		acompanhamento.desfazerOQueFalta();

		verify(banco, never()).desfeita(any());
		verify(banco).naoDesfez(eq(a.id), anyString(), any());
	}

	/** Nas lojas de aplicativo, quem cancela é a pessoa, no celular dela. */
	@Test
	void ondeSoAPessoaCancelaNaoHaOQuePedir() {
		when(provedor.recursos()).thenReturn(EnumSet.noneOf(Recurso.class));
		acompanhamento.desfazerDepois(AssinaturaTest.emDia(), false, AGORA);
		verify(banco, never()).desfazerNoProvedor(any(), anyBoolean(), any());
	}

	// ------------------------------------------------------------------ as lojas de aplicativos

	private LojaDeAplicativos loja(String codigo, Recurso... recursos) {
		LojaDeAplicativos loja = mock(LojaDeAplicativos.class);
		when(loja.recursos()).thenReturn(Set.of(recursos));
		when(provedores.loja(codigo)).thenReturn(Optional.of(loja));
		when(provedores.doCodigo(codigo)).thenReturn(Optional.of(loja));
		return loja;
	}

	private static Retrato naLoja(boolean aEntregar) {
		return new Retrato(Retrato.Situacao.EM_DIA, "compra_1", null, true, AGORA, DIA_10_DE_FEVEREIRO, "Google Play",
				List.of(new CobrancaNoProvedor("GPA.1", 4490, CobrancaNoProvedor.Situacao.PAGA, "Google Play", AGORA, AGORA, null, null)), 4490, false, aEntregar);
	}

	/** O app caiu antes de trazer o comprovante, e o aviso da loja chegou: o código dela vem nele. */
	@Test
	void oAvisoDaLojaTrazOCodigoQueFaltava() {
		LojaDeAplicativos google = loja("google", Recurso.CANCELAR, Recurso.DEVOLVER);
		Assinatura a = guardada(AssinaturaTest.nova());
		a.provedor = "google";
		when(google.consultar(any())).thenReturn(Optional.of(naLoja(true)));

		acompanhamento.conferir(a.id, new Referencias(null, null, "compra_1", null));

		verify(google).consultar(new Referencias(a.codigo, a.checkoutRef, "compra_1", a.clienteRef));
		assertThat(a.estado).isEqualTo(Estado.ATIVA);
		assertThat(a.assinaturaRef).isEqualTo("compra_1");
		// O preço é o que a loja cobrou.
		assertThat(a.centavos).isEqualTo(4490);
		verify(google).entregar(a.referencias());
	}

	@Test
	void aEntregaQueALojaNaoRecebeuNaoTiraOAcesso() {
		LojaDeAplicativos google = loja("google", Recurso.CANCELAR);
		Assinatura a = guardada(AssinaturaTest.nova());
		a.provedor = "google";
		when(google.consultar(any())).thenReturn(Optional.of(naLoja(true)));
		org.mockito.Mockito.doThrow(FalhaNoProvedor.passageira("Fora do ar.", null)).when(google).entregar(any());

		assertThat(acompanhamento.conferir(a.id).estado).isEqualTo(Estado.ATIVA);
	}

	/** Não dá para devolver a da App Store: quem sai é a outra, com o dinheiro de volta. */
	@Test
	void aDaAppStoreFicaEAOutraVolta() {
		LojaDeAplicativos apple = loja("apple");
		Assinatura doSite = guardada(AssinaturaTest.emDia());
		Assinatura daApple = AssinaturaTest.nova();
		daApple.id = 2;
		daApple.provedor = "apple";
		guardada(daApple);
		when(banco.valendo(7L)).thenReturn(Optional.of(doSite));
		when(apple.consultar(any())).thenReturn(Optional.of(naLoja(false)));

		acompanhamento.conferir(2);

		assertThat(daApple.estado).isEqualTo(Estado.ATIVA);
		assertThat(doSite.estado).isEqualTo(Estado.ENCERRADA);
		verify(banco).desfazerNoProvedor(doSite, true, AGORA);
	}

	/** Voltou a assinar meses depois, e a App Store repetiu o código: a de antes solta o que guardava. */
	@Test
	void aAssinaturaDeAntesSoltaOCodigoDaLoja() {
		LojaDeAplicativos google = loja("google", Recurso.CANCELAR);
		Assinatura antes = AssinaturaTest.emDia();
		antes.id = 9;
		antes.desfazer(Quem.PROVEDOR, "Acabou.", AGORA);
		antes.assinaturaRef = "compra_1";
		Assinatura a = guardada(AssinaturaTest.nova());
		a.provedor = "google";
		when(banco.comOMesmoCodigo(a)).thenReturn(List.of(antes));
		when(google.consultar(any())).thenReturn(Optional.of(naLoja(false)));

		acompanhamento.conferir(a.id);

		assertThat(antes.assinaturaRef).isNull();
		var ordem = org.mockito.Mockito.inOrder(banco);
		ordem.verify(banco).salvar(antes);
		ordem.verify(banco).salvar(a);
	}

	/** A Apple tenta cobrar por semanas. Se conseguir depois de o plano terminar aqui, ele volta. */
	@Test
	void aDaAppStoreQueTerminouSemPagarPodeVoltar() {
		loja("apple");
		Assinatura a = guardada(AssinaturaTest.emDia());
		a.provedor = "apple";
		a.estado = Estado.SUSPENSA;
		a.atrasadaDesde = AGORA.minus(Duration.ofDays(60));
		when(banco.vivas()).thenReturn(List.of(a.id));

		acompanhamento.passarOTempo(7);

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.desfeita).isFalse();
	}

	// ------------------------------------------------------------------ o pagamento que o provedor segura para análise

	/** O que este servidor já sabia: um pagamento em análise, de uma cobrança que vence neste dia. */
	private void emAnalise(Assinatura a, String ref, Instant vence) {
		when(banco.cobrancas(a.id)).thenReturn(List.of(new BancoDasAssinaturas.Cobranca(1, a.id, ref, 4990, CobrancaNoProvedor.Situacao.EM_ANALISE,
				"Mastercard final 5510", vence, null, null, null, AGORA)));
	}

	private static CobrancaNoProvedor la(String ref, CobrancaNoProvedor.Situacao situacao, Instant vence) {
		return new CobrancaNoProvedor(ref, 4990, situacao, null, vence, null, null, null);
	}

	/** O que o provedor mostra agora, e o que a pessoa ficou sabendo. */
	private List<Assinatura.Mudanca> leu(Assinatura a, Retrato.Situacao situacao, CobrancaNoProvedor... cobrancas) {
		when(provedor.consultar(any())).thenReturn(Optional.of(new Retrato(situacao, "sub_1", "cli_1", true, null, null, "Visa final 4242", List.of(cobrancas))));
		acompanhamento.conferir(a.id);
		var contadas = ArgumentCaptor.forClass(Assinatura.Mudanca.class);
		verify(notificacoes, atLeast(0)).aconteceu(eq(a), contadas.capture(), anyLong(), any());
		return contadas.getAllValues();
	}

	private Assinatura novaComId(long id) {
		Assinatura a = AssinaturaTest.nova();
		a.id = id;
		a.checkoutUrl = "https://provedor.exemplo.test/pagar/" + id;
		return guardada(a);
	}

	private static Assinatura.Mudanca naoAprovou(Integer volta) {
		return new Assinatura.Mudanca(Passo.NAO_APROVOU, Quem.PROVEDOR, null, volta);
	}

	/** Ela pagou, e a análise recusou. A página continua aberta, porque ela pode estar digitando outro cartão ali mesmo. */
	@Test
	void aPrimeiraCompraRecusadaNaAnaliseChegaAPessoa() {
		Assinatura sumiu = novaComId(1);
		emAnalise(sumiu, "c1", AGORA);
		assertThat(leu(sumiu, Retrato.Situacao.AGUARDANDO)).containsExactly(naoAprovou(null));
		assertThat(sumiu.estado).isEqualTo(Estado.PENDENTE);

		Assinatura espera = novaComId(2);
		emAnalise(espera, "c1", AGORA);
		assertThat(leu(espera, Retrato.Situacao.AGUARDANDO, la("c1", CobrancaNoProvedor.Situacao.ABERTA, AGORA))).containsExactly(naoAprovou(null));
		assertThat(espera.estado).isEqualTo(Estado.PENDENTE);

		verify(banco, never()).desfazerNoProvedor(any(), anyBoolean(), any());
		// O que se sabia antes é lido antes de gravar o que ele diz agora: depois, já seria a mesma coisa.
		var ordem = inOrder(banco);
		ordem.verify(banco, atLeastOnce()).cobrancas(2);
		ordem.verify(banco).guardar(eq(espera), any(), any());
	}

	/** O dinheiro chegou a sair e voltou: é uma notícia só, com o valor, e a assinatura também acaba lá. */
	@Test
	void aRecusadaQueJaFoiDevolvidaAcabaEDizQuantoVolta() {
		Assinatura a = novaComId(1);
		emAnalise(a, "c1", AGORA);

		assertThat(leu(a, Retrato.Situacao.EM_DIA, new CobrancaNoProvedor("c1", 4990, CobrancaNoProvedor.Situacao.DEVOLVIDA, null, AGORA, AGORA, AGORA, null)))
			.containsExactly(naoAprovou(4990));
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		verify(banco).desfazerNoProvedor(a, false, AGORA);
	}

	@Test
	void enquantoAAnaliseNaoAcabaNadaMudaEAprovadaElaComeca() {
		Assinatura a = novaComId(1);
		emAnalise(a, "c1", AGORA);
		assertThat(leu(a, Retrato.Situacao.AGUARDANDO, la("c1", CobrancaNoProvedor.Situacao.EM_ANALISE, AGORA))).isEmpty();
		assertThat(a.estado).isEqualTo(Estado.PENDENTE);

		assertThat(leu(a, Retrato.Situacao.EM_DIA, paga("c1", AGORA))).extracting(Assinatura.Mudanca::passo).containsExactly(Passo.COMECOU);
		assertThat(a.estado).isEqualTo(Estado.ATIVA);
	}

	/** O cartão novo não passou na análise: ela sabe, e o plano continua com o de antes. */
	@Test
	void aTrocaRecusadaNaAnaliseChegaAPessoaEOPlanoContinua() {
		Assinatura voltaAEsperar = guardada(AssinaturaTest.emDia());
		emAnalise(voltaAEsperar, "c2", DIA_10_DE_FEVEREIRO);
		assertThat(leu(voltaAEsperar, Retrato.Situacao.EM_DIA, paga("c1", HA_UM_MES), la("c2", CobrancaNoProvedor.Situacao.ABERTA, DIA_10_DE_FEVEREIRO)))
			.containsExactly(naoAprovou(null));
		assertThat(voltaAEsperar.estado).isEqualTo(Estado.ATIVA);

		Assinatura devolvida = AssinaturaTest.emDia();
		devolvida.id = 2;
		guardada(devolvida);
		emAnalise(devolvida, "c2", DIA_10_DE_FEVEREIRO);
		assertThat(leu(devolvida, Retrato.Situacao.EM_DIA, paga("c1", AGORA),
				new CobrancaNoProvedor("c2", 4990, CobrancaNoProvedor.Situacao.DEVOLVIDA, null, DIA_10_DE_FEVEREIRO, AGORA, AGORA, null))).containsExactly(naoAprovou(4990));
		assertThat(devolvida.estado).isEqualTo(Estado.ATIVA);
		verify(banco, never()).desfazerNoProvedor(any(), anyBoolean(), any());
	}

	/** Quem devia pagou, e a análise recusou: ela ainda precisa pagar. */
	@Test
	void oAtrasadoRecusadoNaAnaliseChegaAPessoa() {
		Assinatura a = noDiaDeRenovar();
		a.valeAte = AGORA.minus(Duration.ofDays(2));
		a.estado = Estado.ATRASADA;
		a.atrasadaDesde = AGORA.minus(Duration.ofDays(1));
		emAnalise(a, "c2", a.valeAte);

		assertThat(leu(a, Retrato.Situacao.ATRASADA, paga("c1", HA_UM_MES), la("c2", CobrancaNoProvedor.Situacao.FALHOU, a.valeAte))).containsExactly(naoAprovou(null));
		assertThat(a.estado).isEqualTo(Estado.ATRASADA);
	}

	/** A renovação sai sozinha, e ninguém estava pagando: a notícia é a de sempre, a de que o pagamento não passou. */
	@Test
	void aRenovacaoRecusadaNaAnaliseTemUmaNoticiaSo() {
		Assinatura a = noDiaDeRenovar();
		emAnalise(a, "c2", AGORA);
		assertThat(leu(a, Retrato.Situacao.ATRASADA, paga("c1", HA_UM_MES), la("c2", CobrancaNoProvedor.Situacao.FALHOU, AGORA))).extracting(Assinatura.Mudanca::passo)
			.containsExactly(Passo.FALHOU);

		// No próprio dia, a cobrança ainda pode sair de novo.
		Assinatura b = AssinaturaTest.emDia();
		b.id = 2;
		b.comecouEm = HA_UM_MES;
		b.valeAte = AGORA;
		guardada(b);
		emAnalise(b, "c2", AGORA);
		assertThat(leu(b, Retrato.Situacao.EM_DIA, paga("c1", HA_UM_MES), la("c2", CobrancaNoProvedor.Situacao.ABERTA, AGORA))).isEmpty();
	}

	/** Ela não esperou a resposta e abriu outra página: a de antes já foi fechada, e a recusa não diz mais nada a ela. */
	@Test
	void aRecusaDeUmaPaginaJaFechadaNaoViraAviso() {
		Assinatura a = novaComId(1);
		a.desfazer(Quem.SISTEMA, "Abriu outra página de pagamento.", AGORA.minusSeconds(60));
		emAnalise(a, "c1", AGORA);
		assertThat(leu(a, Retrato.Situacao.ENCERRADA)).isEmpty();
	}

	/** Ela já fez a parte dela: a página não se fecha por falta de pagamento enquanto o provedor confere. */
	@Test
	void aQueEstaEmAnaliseNaoVenceSemAResposta() {
		Assinatura a = novaComId(1);
		a.criadaEm = AGORA.minus(Duration.ofDays(6));
		when(banco.vivas()).thenReturn(List.of(1L));
		emAnalise(a, "c1", AGORA);
		acompanhamento.passarOTempo(7);
		assertThat(a.estado).isEqualTo(Estado.PENDENTE);

		when(banco.cobrancas(1)).thenReturn(List.of());
		acompanhamento.passarOTempo(7);
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
	}

	private static Assinatura.Mudanca passo(Passo passo) {
		return org.mockito.ArgumentMatchers.argThat(m -> m != null && m.passo() == passo);
	}

	private static BancoDasAssinaturas.Cobranca cobranca(String ref, CobrancaNoProvedor.Situacao estado) {
		return cobranca(ref, estado, AGORA);
	}

	private static BancoDasAssinaturas.Cobranca cobranca(String ref, CobrancaNoProvedor.Situacao estado, Instant pagaEm) {
		return new BancoDasAssinaturas.Cobranca(1, 1, ref, 4990, estado, "Visa final 4242", pagaEm, pagaEm, null, null, pagaEm);
	}

}
