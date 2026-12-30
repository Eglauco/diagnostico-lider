package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.Retrato;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;

/** Os passos de uma assinatura: o que o provedor conta, o que a pessoa faz e o que o tempo faz. */
class AssinaturaTest {

	private static final Instant DIA_10 = Instant.parse("2027-01-10T15:00:00Z");

	private static final Instant DIA_10_DE_FEVEREIRO = Instant.parse("2027-02-10T15:00:00Z");

	private static final Instant DIA_10_DE_MARCO = Instant.parse("2027-03-10T15:00:00Z");

	private static final int TOLERANCIA = 7;

	// ------------------------------------------------------------------ começar e renovar

	@Test
	void comecaQuandoOPagamentoEConfirmado() {
		Assinatura a = nova();
		assertThat(a.acompanhar(retrato(Retrato.Situacao.AGUARDANDO, true, null), DIA_10)).isEmpty();
		assertThat(a.estado).isEqualTo(Estado.PENDENTE);
		assertThat(a.abre(DIA_10, TOLERANCIA)).isFalse();

		assertThat(passos(a.acompanhar(paga(DIA_10_DE_FEVEREIRO, cobranca("c1", DIA_10)), DIA_10))).containsExactly(Passo.COMECOU);

		assertThat(a.estado).isEqualTo(Estado.ATIVA);
		assertThat(a.valeAte).isEqualTo(DIA_10_DE_FEVEREIRO);
		assertThat(a.abre(DIA_10, TOLERANCIA)).isTrue();
		assertThat(a.renova()).isTrue();
	}

	@Test
	void umAvisoRepetidoNaoMudaNada() {
		Assinatura a = emDia();
		assertThat(a.acompanhar(paga(DIA_10_DE_FEVEREIRO, cobranca("c1", DIA_10)), DIA_10.plusSeconds(60))).isEmpty();
	}

	/** Um cartão recusado na primeira vez é só mais uma tentativa na página do provedor. */
	@Test
	void aPrimeiraRecusaNaoMudaNada() {
		Assinatura a = nova();
		assertThat(a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, null), DIA_10)).isEmpty();
		assertThat(a.estado).isEqualTo(Estado.PENDENTE);
	}

	@Test
	void cadaRenovacaoEmpurraOFim() {
		Assinatura a = emDia();
		assertThat(passos(a.acompanhar(paga(DIA_10_DE_MARCO, cobranca("c1", DIA_10), cobranca("c2", DIA_10_DE_FEVEREIRO)), DIA_10_DE_FEVEREIRO)))
			.containsExactly(Passo.RENOVOU);
		assertThat(a.valeAte).isEqualTo(DIA_10_DE_MARCO);
	}

	/** Nem todo provedor diz até quando vale: aí a conta sai do último pagamento. */
	@Test
	void semADataDoProvedorOFimEUmPeriodoDepoisDoUltimoPagamento() {
		Assinatura a = nova();
		a.acompanhar(paga(null, cobranca("c1", DIA_10)), DIA_10);
		assertThat(a.valeAte).isEqualTo(DIA_10_DE_FEVEREIRO);

		Assinatura anual = nova();
		anual.periodo = Periodo.ANUAL;
		anual.acompanhar(paga(null, cobranca("c1", DIA_10)), DIA_10);
		assertThat(anual.valeAte).isEqualTo(Instant.parse("2028-01-10T15:00:00Z"));
	}

	/** Quem assina no dia 31 é cobrado no último dia de fevereiro, e em março volta ao dia 31. */
	@Test
	void osPeriodosSeContamSempreDoDiaEmQueComecou() {
		Assinatura a = noDia31();
		assertThat(a.valeAte).isEqualTo(as15("2027-02-28"));
		assertThat(a.acompanhar(semData(cobranca("c1", as15("2027-01-31")), cobranca("c2", as15("2027-02-28"))), as15("2027-02-28"))).hasSize(1);
		assertThat(a.valeAte).isEqualTo(as15("2027-03-31"));
		a.acompanhar(semData(cobranca("c2", as15("2027-02-28")), cobranca("c3", as15("2027-03-31"))), as15("2027-03-31"));
		assertThat(a.valeAte).isEqualTo(as15("2027-04-30"));
	}

	/** Pagou adiantado: vale o período que ainda vai começar. Pagou com atraso: o que comprou não pode já ter passado. */
	@Test
	void oPagamentoForaDoDiaCaiNoPeriodoMaisPerto() {
		Assinatura adiantou = noDia31();
		adiantou.acompanhar(semData(new CobrancaNoProvedor("c2", 4990, CobrancaNoProvedor.Situacao.PAGA, null, as15("2027-02-28"), as15("2027-02-10"), null, null)),
				as15("2027-02-10"));
		assertThat(adiantou.valeAte).isEqualTo(as15("2027-03-31"));

		Assinatura poucoAtraso = noDia31();
		poucoAtraso.acompanhar(semData(vencida("c2", "2027-02-28", "2027-03-10")), as15("2027-03-10"));
		assertThat(poucoAtraso.valeAte).isEqualTo(as15("2027-03-31"));

		Assinatura muitoAtraso = noDia31();
		muitoAtraso.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, null), as15("2027-02-28"));
		muitoAtraso.passarOTempo(as15("2027-03-08"), TOLERANCIA);
		assertThat(passos(muitoAtraso.acompanhar(semData(vencida("c2", "2027-02-28", "2027-04-08")), as15("2027-04-08")))).containsExactly(Passo.VOLTOU);
		assertThat(muitoAtraso.valeAte).isEqualTo(as15("2027-04-30"));
	}

	/** A página do pagamento vale por uns dias: quem a abriu no dia 10 e pagou no dia 12 tem o mês contado do dia 12. */
	@Test
	void quemPagaDiasDepoisDeAbrirAPaginaTemOMesInteiro() {
		Assinatura a = nova();
		assertThat(passos(a.acompanhar(semData(vencida("c1", "2027-01-10", "2027-01-12")), as15("2027-01-12")))).containsExactly(Passo.COMECOU);
		assertThat(a.comecouEm).isEqualTo(as15("2027-01-12"));
		assertThat(a.valeAte).isEqualTo(as15("2027-02-12"));
	}

	/** Onde trocar o cartão é pagar já a próxima: ela ganha o mês que pagou, e o dia da cobrança continua o mesmo. */
	@Test
	void pagarJaAProximaAbreMaisUmMesSemMudarODia() {
		Assinatura a = emDia();
		Retrato la = new Retrato(Retrato.Situacao.EM_DIA, "sub_1", "cli_1", true, null, null, "Mastercard final 8275",
				List.of(cobranca("c1", DIA_10), deFevereiro(dia(-20))));

		assertThat(passos(a.acompanhar(la, dia(-20)))).containsExactly(Passo.TROCOU_PAGAMENTO, Passo.RENOVOU);

		assertThat(a.valeAte).isEqualTo(DIA_10_DE_MARCO);
		assertThat(a.pagamento).isEqualTo("Mastercard final 8275");
	}

	@Test
	void umMesPagoAdiantadoSoSobraAteComecar() {
		assertThat(emDia().pagouAdiantado(dia(-20))).isFalse();
		Assinatura a = comFevereiroPago();

		assertThat(a.pagouAdiantado(dia(-20))).isTrue();
		assertThat(a.pagouAdiantado(dia(-2))).isTrue();
		assertThat(a.pagouAdiantado(dia(0))).isFalse();
		assertThat(a.pagouAdiantado(dia(10))).isFalse();
		// Quem cancelou continua até o fim do que pagou, e o mês que ainda não começou é dela do mesmo jeito.
		a.cancelar(Quem.LIDER, null, dia(-10));
		assertThat(a.pagouAdiantado(dia(-10))).isTrue();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", dia(-9));
		assertThat(a.pagouAdiantado(dia(-9))).isFalse();
	}

	/** A cobrança de todo mês pode cair umas horas antes do fim do anterior, e os meses têm tamanhos diferentes. */
	@Test
	void aRenovacaoDoDiaNaoEUmMesPagoAdiantado() {
		Assinatura a = noDia31();
		assertThat(a.pagouAdiantado(as15("2027-01-31"))).isFalse();
		Instant cedo = as15("2027-02-28").minus(Duration.ofHours(9));
		a.acompanhar(semData(cobranca("c1", as15("2027-01-31")), cobranca("c2", cedo)), cedo);
		assertThat(a.valeAte).isEqualTo(as15("2027-03-31"));

		assertThat(a.pagouAdiantado(cedo)).isFalse();
		assertThat(a.pagouAdiantado(as15("2027-03-01"))).isFalse();
	}

	/** A cobrança de fevereiro paga no fim do mês é a de fevereiro: a próxima continua no dia 10 de março. */
	@Test
	void umasSemanasDeAtrasoNaoEmpurramAProximaCobranca() {
		for (int depois : new int[] { 1, 13, 18, 27 }) {
			Assinatura a = nova();
			a.acompanhar(semData(cobranca("c1", DIA_10)), DIA_10);
			a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, null), DIA_10_DE_FEVEREIRO);

			a.acompanhar(semData(cobranca("c1", DIA_10), deFevereiro(dia(depois))), dia(depois));

			assertThat(a.estado).isEqualTo(Estado.ATIVA);
			assertThat(a.valeAte).isEqualTo(DIA_10_DE_MARCO);
		}
	}

	/** Há provedor que só informa o dia. Quem assinou ao meio-dia tem o mês até o meio-dia, e a leitura seguinte não é uma renovação. */
	@Test
	void deQuemSoInformaODiaOPrimeiroMesVaiAteAMesmaHora() {
		Assinatura a = nova();
		Retrato primeiro = semData(soODia("c1", "2027-01-10"));

		assertThat(passos(a.acompanhar(primeiro, DIA_10))).containsExactly(Passo.COMECOU);
		assertThat(a.comecouEm).isEqualTo(DIA_10);
		assertThat(a.valeAte).isEqualTo(DIA_10_DE_FEVEREIRO);
		assertThat(a.acompanhar(primeiro, DIA_10.plusSeconds(5))).isEmpty();

		assertThat(passos(a.acompanhar(semData(soODia("c1", "2027-01-10"), soODia("c2", "2027-02-10")), DIA_10_DE_FEVEREIRO.minusSeconds(7200))))
			.containsExactly(Passo.RENOVOU);
		assertThat(a.valeAte).isEqualTo(DIA_10_DE_MARCO);
	}

	/** Soubemos dois dias depois: os períodos continuam no dia em que ele cobra, e o do fim vale inteiro. */
	@Test
	void deQuemSoInformaODiaAContaFicaNoDiaDaCobranca() {
		Assinatura a = nova();
		a.acompanhar(semData(soODia("c1", "2027-01-10")), DIA_10.plus(Duration.ofDays(2)));

		assertThat(a.comecouEm).isEqualTo(Instant.parse("2027-01-11T02:59:59Z"));
		assertThat(a.valeAte).isEqualTo(Instant.parse("2027-02-11T02:59:59Z"));
	}

	/** Um mês sem conseguir falar com o provedor: ninguém paga por um período que não abriu. */
	@Test
	void oPrimeiroPagamentoSabidoDepoisDoMesDeleAbreUmMesInteiro() {
		Assinatura a = nova();
		assertThat(passos(a.acompanhar(semData(soODia("c1", "2027-01-10")), dia(5)))).containsExactly(Passo.COMECOU);
		assertThat(a.valeAte).isEqualTo(Instant.parse("2027-03-15T15:00:00Z"));

		// Já houve uma renovação nesse meio-tempo: vale o que ela pagou, no dia de sempre.
		Assinatura renovou = nova();
		renovou.acompanhar(semData(soODia("c1", "2027-01-10"), soODia("c2", "2027-02-10")), dia(5));
		assertThat(renovou.valeAte).isEqualTo(Instant.parse("2027-03-11T02:59:59Z"));
	}

	/** Qualquer dia do mês, por mais de um ano: cada cobrança é uma renovação, e o fim é sempre o dia da próxima. */
	@Test
	void deQuemSoInformaODiaCadaCobrancaEUmaRenovacao() {
		for (int d = 1; d <= 31; d++) {
			LocalDate comeco = LocalDate.of(2027, 1, d);
			Assinatura a = nova();
			List<CobrancaNoProvedor> pagas = new ArrayList<>(List.of(soODia("c0", comeco.toString())));
			a.acompanhar(semData(pagas.toArray(CobrancaNoProvedor[]::new)), as15(comeco.toString()));
			for (int mes = 1; mes <= 14; mes++) {
				String cobra = comeco.plusMonths(mes).toString();
				pagas.add(soODia("c" + mes, cobra));
				Retrato r = semData(pagas.toArray(CobrancaNoProvedor[]::new));

				assertThat(passos(a.acompanhar(r, Instant.parse(cobra + "T09:00:00Z")))).as("dia %d, %s", d, cobra).containsExactly(Passo.RENOVOU);
				assertThat(a.valeAte).isEqualTo(as15(comeco.plusMonths(mes + 1).toString()));
				assertThat(a.acompanhar(r, as15(cobra))).isEmpty();
			}
		}
	}

	/** Uma notícia de renovação atrasada não fecha a porta de quem está em dia. */
	@Test
	void quemEstaEmDiaTemUnsDiasDeFolgaDepoisDoFim() {
		Assinatura a = emDia();
		assertThat(a.abre(DIA_10_DE_FEVEREIRO.plus(Duration.ofDays(2)), TOLERANCIA)).isTrue();
		assertThat(a.passarOTempo(DIA_10_DE_FEVEREIRO.plus(Duration.ofDays(2)), TOLERANCIA)).isNull();

		assertThat(a.passarOTempo(DIA_10_DE_FEVEREIRO.plus(Duration.ofDays(4)), TOLERANCIA).passo()).isEqualTo(Passo.FALHOU);
		assertThat(a.estado).isEqualTo(Estado.ATRASADA);
	}

	@Test
	void trocarOCartaoSoFicaNoHistorico() {
		Assinatura a = emDia();
		Retrato outro = new Retrato(Retrato.Situacao.EM_DIA, "sub_1", "cli_1", true, DIA_10, DIA_10_DE_FEVEREIRO, "Mastercard final 5454",
				List.of(cobranca("c1", DIA_10)));
		assertThat(a.acompanhar(outro, DIA_10)).containsExactly(new Mudanca(Passo.TROCOU_PAGAMENTO, Quem.PROVEDOR, "Mastercard final 5454"));
	}

	// ------------------------------------------------------------------ o pagamento que não passa

	@Test
	void aRenovacaoRecusadaMantemOAcessoPelaTolerancia() {
		Assinatura a = emDia();
		assertThat(passos(a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), DIA_10_DE_FEVEREIRO))).containsExactly(Passo.FALHOU);
		// A mesma recusa, contada de novo, não reinicia o prazo.
		assertThat(a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), dia(3))).isEmpty();

		assertThat(a.abre(dia(6), TOLERANCIA)).isTrue();
		assertThat(a.abre(dia(8), TOLERANCIA)).isFalse();
		assertThat(a.passarOTempo(dia(6), TOLERANCIA)).isNull();
		assertThat(a.passarOTempo(dia(8), TOLERANCIA).passo()).isEqualTo(Passo.SUSPENDEU);
		assertThat(a.estado).isEqualTo(Estado.SUSPENSA);
	}

	@Test
	void umPagamentoTrazDeVoltaQuemEstavaSuspenso() {
		Assinatura a = emDia();
		a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), DIA_10_DE_FEVEREIRO);
		a.passarOTempo(dia(8), TOLERANCIA);

		assertThat(passos(a.acompanhar(paga(DIA_10_DE_MARCO, cobranca("c1", DIA_10), cobranca("c2", dia(12))), dia(12)))).containsExactly(Passo.VOLTOU);
		assertThat(a.estado).isEqualTo(Estado.ATIVA);
		assertThat(a.atrasadaDesde).isNull();
	}

	/** Parou, e pagou a cobrança mais antiga com a seguinte já em aberto: para o provedor, ela segue em atraso. Para a pessoa, o mês que pagou vale. */
	@Test
	void pagarACobrancaMaisAntigaTambemTrazDeVolta() {
		Instant pagou = Instant.parse("2027-03-12T15:00:00Z");
		CobrancaNoProvedor deMarco = new CobrancaNoProvedor("c3", 4990, CobrancaNoProvedor.Situacao.FALHOU, null, DIA_10_DE_MARCO, null, null, null);
		// O provedor que diz até quando vale fala do período da cobrança paga, que já passou. O outro não diz nada.
		for (Instant valeLa : Arrays.asList(null, DIA_10_DE_MARCO)) {
			Assinatura a = emDia();
			a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), DIA_10_DE_FEVEREIRO);
			a.passarOTempo(dia(8), TOLERANCIA);
			Retrato la = new Retrato(Retrato.Situacao.ATRASADA, "sub_1", "cli_1", true, DIA_10, valeLa, null, List.of(cobranca("c1", DIA_10), deFevereiro(pagou), deMarco));

			assertThat(passos(a.acompanhar(la, pagou))).containsExactly(Passo.VOLTOU);

			assertThat(a.estado).isEqualTo(Estado.ATIVA);
			assertThat(a.valeAte).isEqualTo(Instant.parse("2027-04-10T15:00:00Z"));
			// A leitura seguinte diz a mesma coisa, e não a derruba.
			assertThat(a.acompanhar(la, pagou.plusSeconds(3600))).isEmpty();
			// Quando o mês que ela pagou termina, volta a faltar o pagamento.
			assertThat(passos(a.acompanhar(la, Instant.parse("2027-04-10T15:05:00Z")))).containsExactly(Passo.FALHOU);
		}
	}

	/** Na carência, o Google estica a data de fim. Não é um pagamento. */
	@Test
	void aDataEsticadaDeQuemEstaEmAtrasoNaoEUmPagamento() {
		Assinatura a = emDia();
		Retrato naCarencia = new Retrato(Retrato.Situacao.ATRASADA, "sub_1", null, true, DIA_10, dia(7), "Google Play", List.of(cobranca("c1", DIA_10)));

		assertThat(passos(a.acompanhar(naCarencia, DIA_10_DE_FEVEREIRO))).contains(Passo.FALHOU);

		assertThat(a.estado).isEqualTo(Estado.ATRASADA);
		assertThat(a.valeAte).isEqualTo(DIA_10_DE_FEVEREIRO);
	}

	/** Quem cancelou não tem o que atualizar. */
	@Test
	void quemCancelouNaoOuveQueOPagamentoNaoPassou() {
		Assinatura a = emDia();
		a.cancelar(Quem.LIDER, null, dia(-1));

		assertThat(a.acompanhar(retrato(Retrato.Situacao.ATRASADA, false, DIA_10_DE_FEVEREIRO), dia(-1))).isEmpty();

		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
	}

	/** Há provedor que a mostra em dia enquanto tenta cobrar: o período de que ele fala é o que já passou. */
	@Test
	void emDiaComUmPeriodoQueJaPassouNaoTrazNinguemDeVolta() {
		Assinatura a = emDia();
		a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), DIA_10_DE_FEVEREIRO);
		assertThat(a.acompanhar(paga(DIA_10_DE_FEVEREIRO, cobranca("c1", DIA_10)), dia(3))).isEmpty();
		assertThat(a.acompanhar(paga(null, cobranca("c1", DIA_10)), dia(3))).isEmpty();

		assertThat(a.estado).isEqualTo(Estado.ATRASADA);
		assertThat(a.atrasadaDesde).isEqualTo(DIA_10_DE_FEVEREIRO);
	}

	/** Quem parou no pagamento já não assiste, e o cartão ainda pode ser cobrado: para quem vai sair, isso é continuar assinando. */
	@Test
	void aSuspensaAindaPodeSerCobrada() {
		Assinatura a = emDia();
		a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), DIA_10_DE_FEVEREIRO);
		a.passarOTempo(dia(8), TOLERANCIA);
		assertThat(a.renova()).isFalse();
		assertThat(a.aindaCobra()).isTrue();

		a.cancelar(Quem.LIDER, null, dia(9));
		assertThat(a.aindaCobra()).isFalse();
	}

	/** Meses depois, o provedor ainda poderia cobrar o cartão de quem já não assiste. */
	@Test
	void semPagamentoElaAcabaENaoVoltaMais() {
		Assinatura a = emDia();
		a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), DIA_10_DE_FEVEREIRO);
		a.passarOTempo(dia(8), TOLERANCIA);
		assertThat(a.passarOTempo(dia(30), TOLERANCIA)).isNull();

		assertThat(a.passarOTempo(dia(38), TOLERANCIA).passo()).isEqualTo(Passo.ENCERROU);
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.desfeita).isTrue();
		assertThat(a.acompanhar(paga(DIA_10_DE_MARCO, cobranca("c2", dia(39))), dia(39))).isEmpty();
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
	}

	@Test
	void quemFoiParaOPagamentoENaoPagouSaiDaFilaSemAviso() {
		Assinatura a = nova();
		assertThat(a.passarOTempo(DIA_10.plus(Duration.ofDays(4)), TOLERANCIA)).isNull();
		assertThat(a.estado).isEqualTo(Estado.PENDENTE);
		assertThat(a.passarOTempo(DIA_10.plus(Duration.ofDays(6)), TOLERANCIA)).isNull();
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
	}

	/** O Pix caiu depois de pararmos de esperar, e o provedor já tinha encerrado: a pessoa pagou por um mês, e tem um mês. */
	@Test
	void oPrimeiroPagamentoQueChegaTardeValeOPeriodoSemRenovar() {
		Assinatura a = nova();
		a.passarOTempo(DIA_10.plus(Duration.ofDays(6)), TOLERANCIA);
		Instant caiu = DIA_10.plus(Duration.ofDays(8));
		Retrato encerradaLa = new Retrato(Retrato.Situacao.ENCERRADA, "sub_1", "cli_1", false, null, null, "Pix", List.of(cobranca("c1", caiu)));

		assertThat(passos(a.acompanhar(encerradaLa, caiu))).containsExactly(Passo.COMECOU);

		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
		assertThat(a.valeAte).isEqualTo(Instant.parse("2027-02-18T15:00:00Z"));
		assertThat(a.renova()).isFalse();
		// O mesmo aviso, repetido, não conta de novo.
		assertThat(a.acompanhar(encerradaLa, caiu.plusSeconds(60))).isEmpty();
	}

	/** A renovação passou, e logo depois ela foi encerrada no painel do provedor: o mês pago vale até o fim. */
	@Test
	void aRenovacaoQuePassouAntesDeEncerraremLaVale() {
		Assinatura a = emDia();
		Retrato la = new Retrato(Retrato.Situacao.ENCERRADA, "sub_1", "cli_1", false, DIA_10, DIA_10_DE_MARCO, null,
				List.of(cobranca("c1", DIA_10), cobranca("c2", DIA_10_DE_FEVEREIRO)));

		assertThat(passos(a.acompanhar(la, DIA_10_DE_FEVEREIRO.plusSeconds(300)))).containsExactly(Passo.RENOVOU, Passo.CANCELOU);

		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
		assertThat(a.valeAte).isEqualTo(DIA_10_DE_MARCO);
	}

	// ------------------------------------------------------------------ cancelar, voltar atrás e desistir

	@Test
	void cancelarMantemOAcessoAteOFimDoQueFoiPago() {
		Assinatura a = emDia();
		assertThat(a.cancelar(Quem.LIDER, "Sem tempo", DIA_10.plusSeconds(3600)).passo()).isEqualTo(Passo.CANCELOU);

		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
		assertThat(a.renova()).isFalse();
		assertThat(a.abre(DIA_10_DE_FEVEREIRO.minusSeconds(1), TOLERANCIA)).isTrue();
		assertThat(a.abre(DIA_10_DE_FEVEREIRO.plusSeconds(1), TOLERANCIA)).isFalse();
		assertThat(a.passarOTempo(DIA_10_DE_FEVEREIRO.plusSeconds(1), TOLERANCIA).passo()).isEqualTo(Passo.ENCERROU);
	}

	@Test
	void cancelarComOPagamentoEmAtrasoAcabaNaHora() {
		Assinatura a = emDia();
		a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), DIA_10_DE_FEVEREIRO);
		a.cancelar(Quem.LIDER, null, dia(1));
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
	}

	/** Alguns provedores encerram na hora do cancelamento: os dias já pagos continuam valendo aqui. */
	@Test
	void oProvedorQueEncerraNaHoraNaoTiraOsDiasPagos() {
		Assinatura a = emDia();
		assertThat(passos(a.acompanhar(retrato(Retrato.Situacao.ENCERRADA, false, null), DIA_10.plusSeconds(60)))).containsExactly(Passo.CANCELOU);
		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
		assertThat(a.canceladaPor).isEqualTo(Quem.PROVEDOR);

		// Quem cancelou por aqui não recebe um segundo aviso quando o provedor confirma.
		Assinatura b = emDia();
		b.cancelar(Quem.LIDER, null, DIA_10.plusSeconds(30));
		assertThat(b.acompanhar(retrato(Retrato.Situacao.ENCERRADA, false, null), DIA_10.plusSeconds(60))).isEmpty();
		assertThat(b.canceladaPor).isEqualTo(Quem.LIDER);
		assertThat(b.valeAte).isEqualTo(DIA_10_DE_FEVEREIRO);
	}

	@Test
	void voltarAtrasNoCancelamentoFazElaRenovar() {
		Assinatura a = emDia();
		a.cancelar(Quem.LIDER, "Sem tempo", DIA_10);
		assertThat(a.desfazerCancelamento(Quem.LIDER).passo()).isEqualTo(Passo.DESFEZ_CANCELAMENTO);
		assertThat(a.estado).isEqualTo(Estado.ATIVA);
		assertThat(a.canceladaEm).isNull();
		assertThat(a.motivo).isNull();
	}

	/** O sétimo dia vale inteiro, no horário de Brasília. */
	@Test
	void desistirValeSeteDiasInteiros() {
		Assinatura a = emDia();
		assertThat(a.desisteAte(DIA_10)).isEqualTo(Instant.parse("2027-01-18T02:59:59Z"));
		assertThat(a.desisteAte(Instant.parse("2027-01-18T02:59:00Z"))).isNotNull();
		assertThat(a.desisteAte(Instant.parse("2027-01-18T03:00:00Z"))).isNull();
		assertThat(nova().desisteAte(DIA_10)).isNull();

		a.desistir(Quem.LIDER, DIA_10.plusSeconds(60));
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.aDevolverDesde).isNotNull();
		assertThat(a.desisteAte(DIA_10.plusSeconds(61))).isNull();
		// O provedor ainda a vê em dia até a devolução passar: aqui, ela já acabou.
		assertThat(a.acompanhar(paga(DIA_10_DE_FEVEREIRO, cobranca("c1", DIA_10)), DIA_10.plusSeconds(90))).isEmpty();
	}

	// ------------------------------------------------------------------ o dinheiro que volta

	@Test
	void oPagamentoDevolvidoOuContestadoNoProvedorEncerraNaHora() {
		Assinatura devolvida = emDia();
		assertThat(passos(devolvida.acompanhar(paga(DIA_10_DE_FEVEREIRO, com("c1", CobrancaNoProvedor.Situacao.DEVOLVIDA)), DIA_10.plusSeconds(60))))
			.containsExactly(Passo.DEVOLVEU);
		assertThat(devolvida.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(devolvida.desfeita).isTrue();

		Assinatura contestada = emDia();
		assertThat(passos(contestada.acompanhar(paga(DIA_10_DE_FEVEREIRO, com("c1", CobrancaNoProvedor.Situacao.CONTESTADA)), DIA_10.plusSeconds(60))))
			.containsExactly(Passo.CONTESTOU);
	}

	/**
	 * O único pagamento já tinha voltado quando este servidor soube dele: o provedor o segurou para análise e recusou, ou a equipe o devolveu no painel de lá. O
	 * provedor ainda mostra a assinatura em dia, e nada ficou pago: ela não começa.
	 */
	@Test
	void oPagamentoQueJaVoltouNaoComecaOPlano() {
		Assinatura devolvida = nova();
		assertThat(passos(devolvida.acompanhar(semData(com("c1", CobrancaNoProvedor.Situacao.DEVOLVIDA)), DIA_10))).containsExactly(Passo.DEVOLVEU);
		assertThat(devolvida.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(devolvida.desfeita).isTrue();
		assertThat(devolvida.abre(DIA_10, TOLERANCIA)).isFalse();

		Assinatura contestada = nova();
		assertThat(passos(contestada.acompanhar(semData(com("c1", CobrancaNoProvedor.Situacao.CONTESTADA)), DIA_10))).containsExactly(Passo.CONTESTOU);
		assertThat(contestada.estado).isEqualTo(Estado.ENCERRADA);

		// Voltou o primeiro, e ela pagou de novo: vale o que ficou.
		Assinatura pagouDeNovo = nova();
		assertThat(passos(pagouDeNovo.acompanhar(semData(com("c1", CobrancaNoProvedor.Situacao.DEVOLVIDA), cobranca("c2", DIA_10)), DIA_10))).containsExactly(Passo.COMECOU);
	}

	@Test
	void aDevolucaoDeUmMesAntigoNaoTiraOAcessoDeAgora() {
		Assinatura a = emDia();
		assertThat(passos(a.acompanhar(paga(DIA_10_DE_MARCO, com("c1", CobrancaNoProvedor.Situacao.DEVOLVIDA), cobranca("c2", DIA_10_DE_FEVEREIRO)),
				DIA_10_DE_FEVEREIRO))).containsExactly(Passo.RENOVOU);
		assertThat(a.estado).isEqualTo(Estado.ATIVA);
	}

	/** Voltou, no painel do provedor, só a mensalidade que ela tinha adiantado: o mês de agora continua pago. A contestação no banco encerra. */
	@Test
	void aDevolucaoDoMesAdiantadoNaoTiraODeAgora() {
		Assinatura a = comFevereiroPago();

		assertThat(a.acompanhar(semData(cobranca("c1", DIA_10), fevereiro(CobrancaNoProvedor.Situacao.DEVOLVIDA)), dia(-15))).isEmpty();
		assertThat(a.estado).isEqualTo(Estado.ATIVA);
		assertThat(a.valeAte).isEqualTo(DIA_10_DE_FEVEREIRO);

		Assinatura contestada = comFevereiroPago();
		assertThat(passos(contestada.acompanhar(semData(cobranca("c1", DIA_10), fevereiro(CobrancaNoProvedor.Situacao.CONTESTADA)), dia(-15))))
			.containsExactly(Passo.CONTESTOU);
		assertThat(contestada.estado).isEqualTo(Estado.ENCERRADA);
	}

	/** Acabou com o dinheiro de volta: volta o que a pessoa não terminou de usar, e o mês que já passou não. */
	@Test
	void comODinheiroDeVoltaVoltaOQueElaNaoTerminouDeUsar() {
		Assinatura a = comFevereiroPago();
		a.desistir(Quem.LIDER, dia(-27));
		assertThat(a.volta(DIA_10, DIA_10)).isTrue();
		assertThat(a.volta(DIA_10_DE_FEVEREIRO, dia(-28))).isTrue();

		Assinatura depois = comFevereiroPago();
		depois.desfazer(Quem.EQUIPE, "Pediu o dinheiro de volta.", dia(5));
		depois.aDevolverDesde = dia(5);
		assertThat(depois.volta(DIA_10, DIA_10)).isFalse();
		assertThat(depois.volta(DIA_10_DE_FEVEREIRO, dia(-20))).isTrue();
	}

	/** Acabou sem devolver nada, e meses depois caiu um pagamento: volta só ele, e não o mês em que ela estava quando acabou. */
	@Test
	void oQueCaiuDepoisDoFimNaoTrazJuntoOMesQueElaUsava() {
		Assinatura a = emDia();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", dia(-10));
		assertThat(a.volta(DIA_10, DIA_10)).isFalse();
		a.devolverOQueSobrou(dia(1));

		assertThat(a.volta(DIA_10, DIA_10)).isFalse();
		assertThat(a.volta(DIA_10_DE_FEVEREIRO, dia(0))).isTrue();
	}

	/** Sem os códigos do provedor, não haveria como parar a cobrança nem devolver um pagamento que caísse depois. */
	@Test
	void aQueAcabouPorDecisaoDaquiSoGuardaOsCodigosDele() {
		Assinatura a = nova();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", DIA_10);

		assertThat(a.acompanhar(paga(DIA_10_DE_FEVEREIRO, cobranca("c1", DIA_10)), DIA_10.plusSeconds(60))).isEmpty();

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.assinaturaRef).isEqualTo("sub_1");
		assertThat(a.clienteRef).isEqualTo("cli_1");
	}

	/** Cancelou com o boleto em aberto, e ele compensou depois: ela não volta a abrir, e o dinheiro sobra. */
	@Test
	void oQueCaiDepoisDoFimSobra() {
		Assinatura a = emDia();
		a.acompanhar(retrato(Retrato.Situacao.ATRASADA, true, DIA_10_DE_FEVEREIRO), DIA_10_DE_FEVEREIRO);
		a.cancelar(Quem.LIDER, null, dia(1));
		CobrancaNoProvedor boleto = cobranca("c2", dia(3));
		Retrato la = new Retrato(Retrato.Situacao.ENCERRADA, "sub_1", "cli_1", false, DIA_10, DIA_10_DE_MARCO, null, List.of(cobranca("c1", DIA_10), boleto));

		assertThat(a.acompanhar(la, dia(3))).isEmpty();

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.sobrouPagamento(la, List.of(boleto), dia(3))).isTrue();
		// Uma leitura repetida não traz nada de novo.
		assertThat(a.sobrouPagamento(la, List.of(), dia(4))).isFalse();
	}

	@Test
	void umPagamentoSobraDesdeODiaEmQueElaAcabou() {
		Assinatura nuncaPaga = nova();
		nuncaPaga.desfazer(Quem.LIDER, "Excluiu a conta.", dia(0));
		assertThat(sobrou(nuncaPaga, cobranca("c1", DIA_10))).isTrue();

		Assinatura a = emDia();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", dia(0));
		assertThat(sobrou(a, cobranca("c1", DIA_10))).isFalse();
		// Há provedor que só conta a data: o dia do fim vale inteiro.
		assertThat(sobrou(a, cobranca("c2", dia(0).minus(Duration.ofHours(10))))).isTrue();
		assertThat(sobrou(a, cobranca("c2", dia(20)))).isTrue();
		// Paga na véspera, para um mês que ela não chegou a abrir.
		assertThat(sobrou(a, new CobrancaNoProvedor("c2", 4990, CobrancaNoProvedor.Situacao.PAGA, null, dia(0), dia(-1), null, null))).isTrue();
	}

	/** Há provedor que confirma o pagamento antes de abrir a assinatura: devolver na hora tiraria o plano de quem acabou de pagar. */
	@Test
	void oPrimeiroPagamentoEsperaDoisDiasPelaAberturaDela() {
		Assinatura a = nova();
		a.passarOTempo(DIA_10.plus(Duration.ofDays(6)), TOLERANCIA);
		Instant caiu = DIA_10.plus(Duration.ofDays(8));
		Retrato soOPagamento = new Retrato(Retrato.Situacao.ENCERRADA, "sub_1", "cli_1", false, caiu, caiu, "Pix", List.of(cobranca("c1", caiu)));

		assertThat(a.acompanhar(soOPagamento, caiu)).isEmpty();

		assertThat(a.sobrouPagamento(soOPagamento, soOPagamento.cobrancas(), caiu.plusSeconds(60))).isFalse();
		assertThat(a.sobrouPagamento(soOPagamento, List.of(), caiu.plus(Duration.ofDays(3)))).isTrue();
	}

	/** Os pagamentos do mesmo dia: o da manhã serviu à pessoa, e o da noite não. De quem só conta a data, o dia do fim vale inteiro. */
	@Test
	void aHoraDoPagamentoSeparaOQueCaiuDepoisDoFim() {
		Assinatura a = emDia();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", dia(0));

		assertThat(a.pagouDepoisDoFim(dia(0).minusSeconds(3600))).isFalse();
		assertThat(a.pagouDepoisDoFim(dia(0).plusSeconds(3600))).isTrue();
		assertThat(a.pagouDepoisDoFim(Instant.parse("2027-02-10T03:00:00Z"))).isTrue();
		assertThat(a.pagouDepoisDoFim(Instant.parse("2027-02-09T03:00:00Z"))).isFalse();
		assertThat(a.pagouDepoisDoFim(null)).isFalse();
	}

	/** O que voltou é o que ela pagou, e não o preço de hoje. */
	@Test
	void aDevolucaoDizOValorDaCobranca() {
		Assinatura a = emDia();
		CobrancaNoProvedor voltou = new CobrancaNoProvedor("c1", 3990, CobrancaNoProvedor.Situacao.DEVOLVIDA, null, DIA_10, DIA_10, DIA_10.plusSeconds(30), null);

		assertThat(a.acompanhar(paga(DIA_10_DE_FEVEREIRO, voltou), DIA_10.plusSeconds(60))).containsExactly(new Mudanca(Passo.DEVOLVEU, Quem.PROVEDOR, null, 3990));
	}

	// ------------------------------------------------------------------ apoio

	private static Instant as15(String dia) {
		return Instant.parse(dia + "T15:00:00Z");
	}

	/** Assinada no dia 31 de janeiro, num provedor que não diz até quando vale. */
	private static Assinatura noDia31() {
		Assinatura a = nova();
		a.criadaEm = as15("2027-01-31");
		a.acompanhar(semData(cobranca("c1", as15("2027-01-31"))), as15("2027-01-31"));
		return a;
	}

	/** Paga no vencimento, de um provedor que não informa a hora: a meia-noite de Brasília. */
	private static CobrancaNoProvedor soODia(String ref, String dia) {
		Instant meiaNoite = Instant.parse(dia + "T03:00:00Z");
		return new CobrancaNoProvedor(ref, 4990, CobrancaNoProvedor.Situacao.PAGA, "Visa final 4242", meiaNoite, meiaNoite, null, null);
	}

	private static Retrato semData(CobrancaNoProvedor... cobrancas) {
		return new Retrato(Retrato.Situacao.EM_DIA, "sub_1", "cli_1", true, null, null, "Visa final 4242", List.of(cobrancas));
	}

	private static boolean sobrou(Assinatura a, CobrancaNoProvedor paga) {
		return a.sobrouPagamento(semData(paga), List.of(paga), dia(30));
	}

	/** A que venceu no dia 10 de fevereiro. */
	private static CobrancaNoProvedor deFevereiro(Instant pagou) {
		return new CobrancaNoProvedor("c2", 4990, CobrancaNoProvedor.Situacao.PAGA, null, DIA_10_DE_FEVEREIRO, pagou, null, null);
	}

	private static CobrancaNoProvedor fevereiro(CobrancaNoProvedor.Situacao situacao) {
		return new CobrancaNoProvedor("c2", 4990, situacao, null, DIA_10_DE_FEVEREIRO, dia(-20), dia(-15), null);
	}

	/** Em dia, e com a mensalidade de fevereiro paga já no dia 21 de janeiro. */
	static Assinatura comFevereiroPago() {
		Assinatura a = emDia();
		a.acompanhar(semData(cobranca("c1", DIA_10), deFevereiro(dia(-20))), dia(-20));
		return a;
	}

	private static CobrancaNoProvedor vencida(String ref, String vencia, String pagou) {
		return new CobrancaNoProvedor(ref, 4990, CobrancaNoProvedor.Situacao.PAGA, null, as15(vencia), as15(pagou), null, null);
	}

	private static Instant dia(int depoisDoFim) {
		return DIA_10_DE_FEVEREIRO.plus(Duration.ofDays(depoisDoFim));
	}

	static Assinatura nova() {
		Assinatura a = new Assinatura();
		a.id = 1;
		a.contaId = 7L;
		a.periodo = Periodo.MENSAL;
		a.centavos = 4990;
		a.provedor = "simulado";
		a.criadaEm = DIA_10;
		a.estado = Estado.PENDENTE;
		a.aceite = new Assinatura.Aceite("Autorizo a cobrança.", "2026-12-27", "10.0.0.1", "Chrome");
		return a;
	}

	/** Assinada no dia 10, já paga até o dia 10 do mês seguinte. */
	static Assinatura emDia() {
		Assinatura a = nova();
		a.acompanhar(paga(DIA_10_DE_FEVEREIRO, cobranca("c1", DIA_10)), DIA_10);
		return a;
	}

	private static CobrancaNoProvedor cobranca(String ref, Instant quando) {
		return new CobrancaNoProvedor(ref, 4990, CobrancaNoProvedor.Situacao.PAGA, "Visa final 4242", quando, quando, null, null);
	}

	private static CobrancaNoProvedor com(String ref, CobrancaNoProvedor.Situacao situacao) {
		return new CobrancaNoProvedor(ref, 4990, situacao, "Visa final 4242", DIA_10, DIA_10, DIA_10.plusSeconds(30), null);
	}

	private static Retrato paga(Instant ate, CobrancaNoProvedor... cobrancas) {
		return new Retrato(Retrato.Situacao.EM_DIA, "sub_1", "cli_1", true, DIA_10, ate, "Visa final 4242", new ArrayList<>(Arrays.asList(cobrancas)));
	}

	private static Retrato retrato(Retrato.Situacao situacao, boolean renova, Instant ate) {
		return new Retrato(situacao, "sub_1", "cli_1", renova, null, ate, null, List.of());
	}

	private static List<Passo> passos(List<Mudanca> mudou) {
		return mudou.stream().map(Mudanca::passo).toList();
	}

}
