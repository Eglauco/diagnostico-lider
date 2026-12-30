package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.pagamentos.Checkout;
import br.com.diagnosticolider.pagamentos.PedidoDeAssinatura;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.asaas.AsaasNaRede;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;

/**
 * Uma assinatura de verdade passando pelo Asaas, mês a mês: a peça dele e as nossas contas, juntas. Quem começa no dia 31 é o caso mais difícil, e o
 * Asaas só conta o dia de cada pagamento, nunca a hora.
 */
class AssinaturaNoAsaasTest {

	private static final int TOLERANCIA = 7;

	private static final String VISA = "4829";

	private static final String OUTRO = "5510";

	private static final String MEU_PLANO = "https://app.exemplo.test/meu-plano?assinatura=1";

	private AsaasNaRede asaas;

	private ProvedorDePagamentos provedor;

	private Assinatura a;

	private final List<Passo> passos = new ArrayList<>();

	/** Os dias em que ela não abriria os exclusivos. */
	private final List<LocalDate> fechada = new ArrayList<>();

	@BeforeEach
	void assinarNoDia31() {
		assinar("2027-01-31T15:00:00Z", Duration.ZERO);
	}

	/** Abre a página do pagamento neste instante e paga depois de um tempo. */
	private void assinar(String quando, Duration depois) {
		String pagina = abrir(quando);
		asaas.passar(depois);
		asaas.pagarNaPagina(pagina, VISA);
		conferir();
		assertThat(passos).containsExactly(Passo.COMECOU);
		passos.clear();
	}

	/** Só abre a página do pagamento. */
	private String abrir(String quando) {
		asaas = new AsaasNaRede(Instant.parse(quando));
		provedor = asaas.provedor();
		a = AssinaturaTest.nova();
		a.codigo = UUID.randomUUID();
		a.criadaEm = agora();
		Checkout pagina = provedor.iniciar(new PedidoDeAssinatura(a.codigo, "ana@exemplo.test", "Ana Prado", "Plano Premium", Periodo.MENSAL, 4990, null, null,
				MEU_PLANO, "https://app.exemplo.test/planos"));
		a.checkoutRef = pagina.referencia();
		a.clienteRef = pagina.cliente();
		conferir();
		assertThat(a.estado).isEqualTo(Estado.PENDENTE);
		return pagina.endereco();
	}

	private Instant agora() {
		return asaas.relogio.instant();
	}

	private void conferir() {
		anotar(a.acompanhar(provedor.consultar(a.referencias()).orElseThrow(), agora()));
	}

	private void anotar(List<Mudanca> mudou) {
		mudou.forEach(m -> passos.add(m.passo()));
	}

	/** Um dia de cada vez: o servidor pergunta todo dia e olha o que o tempo faz. */
	private void ate(int mes, int dia) {
		for (LocalDate d = asaas.relogio.hoje().plusDays(1); !d.isAfter(LocalDate.of(2027, mes, dia)); d = d.plusDays(1)) {
			asaas.passarAte(d);
			conferir();
			Mudanca m = a.passarOTempo(agora(), TOLERANCIA);
			anotar(m == null ? List.of() : List.of(m));
			if (!a.abre(agora(), TOLERANCIA)) {
				fechada.add(d);
			}
		}
	}

	/** Paga a próxima cobrança com outro cartão, que é como se troca. */
	private void trocarOCartao() {
		asaas.pagarNaPagina(provedor.paginaDaAssinatura(a.referencias(), MEU_PLANO).orElseThrow(), OUTRO);
		conferir();
	}

	private LocalDate valeAte() {
		return a.valeAte.atZone(Datas.FUSO).toLocalDate();
	}

	private static LocalDate dia(int mes, int dia) {
		return LocalDate.of(2027, mes, dia);
	}

	/** O que a pessoa lê como "a próxima cobrança" é o dia em que o cartão é cobrado, todos os meses, e o acesso nunca fecha. */
	@Test
	void umAnoEmDia() {
		assertThat(valeAte()).isEqualTo(dia(2, 28));
		List<LocalDate> lidas = new ArrayList<>(List.of(dia(1, 31)));
		while (lidas.size() < 12) {
			lidas.add(valeAte());
			LocalDate proxima = valeAte();
			ate(proxima.getMonthValue(), proxima.getDayOfMonth());
		}

		assertThat(asaas.diasPagos()).isEqualTo(lidas);
		assertThat(passos).hasSize(11).containsOnly(Passo.RENOVOU);
		assertThat(fechada).isEmpty();
	}

	/** Ele segurou o primeiro pagamento por dois dias: o mês começa quando o plano abre, e é nesse dia que o cartão é cobrado daí em diante. */
	@Test
	void oMesComecaQuandoAAnaliseAprova() {
		String pagina = abrir("2027-01-11T15:00:00Z");
		String paga = asaas.pagarEAnalisar(pagina, VISA);
		asaas.passarAte(dia(1, 13));
		conferir();
		assertThat(a.estado).isEqualTo(Estado.PENDENTE);
		assertThat(passos).isEmpty();

		asaas.aprovarNaAnalise(paga);
		conferir();
		assertThat(passos).containsExactly(Passo.COMECOU);
		assertThat(valeAte()).isEqualTo(dia(2, 13));
		passos.clear();

		ate(4, 14);
		assertThat(asaas.pagouEm()).containsExactly(dia(1, 13), dia(2, 13), dia(3, 13), dia(4, 13));
		assertThat(passos).hasSize(3).containsOnly(Passo.RENOVOU);
		assertThat(fechada).isEmpty();
	}

	/** Ele recusou, e o dinheiro voltou antes de este servidor saber: para ele a assinatura está em dia, e aqui ela não começa. */
	@Test
	void aRecusadaNaAnaliseNaoComeca() {
		String pagina = abrir("2027-01-11T15:00:00Z");
		asaas.recusarNaAnalise(asaas.pagarEAnalisar(pagina, VISA), true);
		conferir();

		assertThat(passos).containsExactly(Passo.DEVOLVEU);
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.desfeita).isTrue();
		assertThat(a.abre(agora(), TOLERANCIA)).isFalse();
	}

	/** O cartão novo foi recusado na análise, com o dinheiro de volta: o plano segue com o de antes, sem um dia fechado e sem pagar duas vezes. */
	@Test
	void aTrocaRecusadaNaAnaliseNaoMudaNada() {
		assinar("2027-01-10T15:00:00Z", Duration.ZERO);
		ate(1, 12);
		String troca = asaas.pagarEAnalisar(provedor.paginaDaAssinatura(a.referencias(), MEU_PLANO).orElseThrow(), OUTRO);
		conferir();
		asaas.recusarNaAnalise(troca, false);
		conferir();
		assertThat(passos).isEmpty();
		assertThat(a.pagamento).endsWith("final 4829");

		ate(3, 11);
		assertThat(asaas.pagouEm()).containsExactly(dia(1, 10), dia(2, 10), dia(3, 10));
		assertThat(fechada).isEmpty();
	}

	/** Assinou às 23h50 e pagou à 0h10: o mês é o do pagamento, e é nesse dia que o cartão é cobrado, sem um dia fechado. */
	@Test
	void pagouDepoisDaMeiaNoite() {
		assinar("2027-01-11T02:50:00Z", Duration.ofMinutes(20));
		assertThat(valeAte()).isEqualTo(dia(2, 11));

		ate(5, 12);
		assertThat(asaas.pagouEm()).containsExactly(dia(1, 11), dia(2, 11), dia(3, 11), dia(4, 11), dia(5, 11));
		assertThat(passos).hasSize(4).containsOnly(Passo.RENOVOU);
		assertThat(fechada).isEmpty();
	}

	/** Trocar o cartão é pagar já a próxima: ela ganha o mês que pagou, e as seguintes continuam no mesmo dia, com o cartão novo. */
	@Test
	void trocarOCartaoPagaJaAProxima() {
		ate(2, 10);
		assertThat(provedor.paginaDaAssinatura(a.referencias(), MEU_PLANO)).isPresent();
		conferir();
		assertThat(passos).as("abriu a página e ainda não digitou nada").isEmpty();

		trocarOCartao();
		assertThat(passos).containsExactly(Passo.TROCOU_PAGAMENTO, Passo.RENOVOU);
		assertThat(a.pagamento).isEqualTo("Mastercard final " + OUTRO);
		assertThat(valeAte()).isEqualTo(dia(3, 31));

		asaas.recusados.add(VISA);
		ate(4, 30);
		assertThat(passos).containsExactly(Passo.TROCOU_PAGAMENTO, Passo.RENOVOU, Passo.RENOVOU, Passo.RENOVOU);
		assertThat(asaas.diasPagos()).containsExactly(dia(1, 31), dia(2, 28), dia(3, 31), dia(4, 30));
		assertThat(asaas.pagouEm()).containsExactly(dia(1, 31), dia(2, 10), dia(3, 31), dia(4, 30));
		assertThat(fechada).isEmpty();
	}

	/** O cartão foi recusado: ela tem os dias de tolerância para pagar, e a próxima cobrança continua no dia de sempre. */
	@Test
	void pagouComOutroCartaoDentroDaTolerancia() {
		asaas.recusados.add(VISA);
		ate(3, 5);
		assertThat(passos).containsExactly(Passo.FALHOU);
		assertThat(a.estado).isEqualTo(Estado.ATRASADA);

		trocarOCartao();
		assertThat(a.estado).isEqualTo(Estado.ATIVA);
		assertThat(valeAte()).isEqualTo(dia(3, 31));

		ate(4, 1);
		assertThat(passos).containsExactly(Passo.FALHOU, Passo.TROCOU_PAGAMENTO, Passo.VOLTOU, Passo.RENOVOU);
		assertThat(fechada).isEmpty();
	}

	/** Ninguém pagou: fecha depois da tolerância e acaba semanas depois. O que ficou em aberto sai do Asaas. */
	@Test
	void ninguemPagou() {
		asaas.recusados.add(VISA);
		ate(4, 20);

		assertThat(passos).containsExactly(Passo.FALHOU, Passo.SUSPENDEU, Passo.ENCERROU);
		assertThat(fechada.getFirst()).as("sete dias depois da notícia, que chegou no dia 1º").isEqualTo(dia(3, 8));
		provedor.cancelar(a.referencias());
		assertThat(asaas.cobrando()).isEmpty();
		asaas.recusados.clear();
		asaas.passarAte(dia(6, 30));
		assertThat(asaas.diasPagos()).containsExactly(dia(1, 31));
	}

	/** Cancelou, continuou até o fim do mês pago, e nunca mais foi cobrada. */
	@Test
	void cancelouEUsouAteOFim() {
		ate(2, 10);
		anotar(List.of(a.cancelar(Quem.LIDER, null, agora())));
		provedor.cancelar(a.referencias());
		ate(3, 31);

		assertThat(passos).containsExactly(Passo.CANCELOU, Passo.ENCERROU);
		assertThat(fechada.getFirst()).isEqualTo(dia(2, 28));
		assertThat(asaas.diasPagos()).containsExactly(dia(1, 31));
	}

	/** Voltou atrás em fevereiro: a cobrança de março é no dia 31, que é o que ela lê. */
	@Test
	void voltouAtrasEContinuouNoMesmoDia() {
		ate(2, 10);
		anotar(List.of(a.cancelar(Quem.LIDER, null, agora())));
		provedor.cancelar(a.referencias());
		conferir();
		anotar(List.of(a.desfazerCancelamento(Quem.LIDER)));
		provedor.desfazerCancelamento(a.referencias());
		conferir();
		assertThat(valeAte()).isEqualTo(dia(2, 28));

		ate(4, 30);
		assertThat(passos).containsExactly(Passo.CANCELOU, Passo.DESFEZ_CANCELAMENTO, Passo.RENOVOU, Passo.RENOVOU, Passo.RENOVOU);
		assertThat(asaas.diasPagos()).containsExactly(dia(1, 31), dia(2, 28), dia(3, 31), dia(4, 30));
		assertThat(fechada).isEmpty();
	}

	/** Voltou atrás no último dia, antes da hora em que o mês pago acaba. A cobrança sai no dia seguinte, o acesso não fecha, e março é no dia 31. */
	@Test
	void voltouAtrasNoUltimoDia() {
		ate(2, 10);
		anotar(List.of(a.cancelar(Quem.LIDER, null, agora())));
		provedor.cancelar(a.referencias());
		ate(2, 27);
		asaas.passar(Duration.ofHours(22));
		conferir();
		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
		assertThat(asaas.relogio.hoje()).isEqualTo(valeAte()).isEqualTo(dia(2, 28));

		provedor.desfazerCancelamento(a.referencias());
		anotar(List.of(a.desfazerCancelamento(Quem.LIDER)));
		conferir();
		ate(4, 30);

		assertThat(passos).containsExactly(Passo.CANCELOU, Passo.DESFEZ_CANCELAMENTO, Passo.RENOVOU, Passo.RENOVOU, Passo.RENOVOU);
		assertThat(asaas.diasPagos()).containsExactly(dia(1, 31), dia(3, 1), dia(3, 31), dia(4, 30));
		assertThat(fechada).isEmpty();
	}

	/** Desistiu nos primeiros dias: o dinheiro volta, e nada mais é cobrado. */
	@Test
	void desistiuNosPrimeirosDias() {
		ate(2, 5);
		assertThat(a.desisteAte(agora())).isNotNull();
		anotar(List.of(a.desistir(Quem.LIDER, agora())));
		provedor.cancelar(a.referencias());
		provedor.devolver(a.referencias(), provedor.consultar(a.referencias()).orElseThrow().cobrancas().getFirst().referencia());
		ate(4, 30);

		assertThat(passos).containsExactly(Passo.DESISTIU);
		assertThat(asaas.diasPagos()).isEmpty();
		assertThat(asaas.cobrando()).isEmpty();
	}

	/** Trocou o cartão e desistiu, tudo na primeira semana: voltam os dois meses que ela pagou. */
	@Test
	void desistiuDepoisDeTrocarOCartao() {
		ate(2, 3);
		trocarOCartao();
		passos.clear();
		anotar(List.of(a.desistir(Quem.LIDER, agora())));
		provedor.cancelar(a.referencias());
		provedor.consultar(a.referencias())
			.orElseThrow()
			.cobrancas()
			.stream()
			.filter(c -> a.volta(c.venceEm(), c.pagaEm()))
			.forEach(c -> provedor.devolver(a.referencias(), c.referencia()));
		ate(4, 30);

		assertThat(passos).containsExactly(Passo.DESISTIU);
		assertThat(asaas.diasPagos()).isEmpty();
		assertThat(asaas.cobrando()).isEmpty();
	}

}
