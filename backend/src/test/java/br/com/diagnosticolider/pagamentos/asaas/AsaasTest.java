package br.com.diagnosticolider.pagamentos.asaas;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.InstanceOfAssertFactories.MAP;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.pagamentos.AvisoLido;
import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import br.com.diagnosticolider.pagamentos.Checkout;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.ContratoDoProvedor;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.NaRede.Resposta;
import br.com.diagnosticolider.pagamentos.PedidoDeAssinatura;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;
import tools.jackson.databind.JsonNode;

/** A conversa com o Asaas, com um que responde neste computador. */
class AsaasTest extends ContratoDoProvedor {

	private static final String VOLTA = "https://app.exemplo.test/portal-lider/meu-plano?assinatura=1";

	private static final String EMAIL = "ana@exemplo.test";

	private static final String VISA = "4829";

	private static final String OUTRO = "5510";

	private static final LocalDate DIA_31 = LocalDate.of(2027, 1, 31);

	private final AsaasNaRede asaas = new AsaasNaRede(Instant.now());

	private final ProvedorDePagamentos provedor = asaas.provedor();

	@Override
	protected ProvedorDePagamentos provedor() {
		return provedor;
	}

	@Override
	protected void pagar(Checkout onde) {
		asaas.pagarNaPagina(onde.endereco(), VISA);
	}

	@Override
	protected AvisoRecebido ultimoAviso() {
		return asaas.ultimoAviso();
	}

	@Override
	protected void esperarAProximaCobranca() {
		asaas.passarAte(asaas.relogio.hoje().plusDays(1));
	}

	/** Uma assinatura que começou no dia 31 de janeiro, ao meio-dia, num Asaas só dela. */
	private static final class NoDia31 {

		final AsaasNaRede asaas;

		final ProvedorDePagamentos provedor;

		final UUID codigo = UUID.randomUUID();

		Referencias r;

		NoDia31() {
			this(Periodo.MENSAL);
		}

		NoDia31(Periodo periodo) {
			this(DIA_31.atTime(LocalTime.NOON).atZone(Datas.FUSO).toInstant());
			Checkout c = provedor.iniciar(pedido(codigo, periodo, null));
			asaas.pagarNaPagina(c.endereco(), VISA);
			seguir(c);
		}

		NoDia31(Instant quando) {
			asaas = new AsaasNaRede(quando);
			provedor = asaas.provedor();
		}

		Retrato agora() {
			return provedor.consultar(r).orElseThrow();
		}

		List<CobrancaNoProvedor.Situacao> cobrancas() {
			return agora().cobrancas().stream().map(CobrancaNoProvedor::situacao).toList();
		}

		/** Guarda os códigos dela, como a plataforma faz. */
		void seguir(Checkout c) {
			r = new Referencias(codigo, c.referencia(), null, c.cliente());
			r = new Referencias(codigo, c.referencia(), agora().assinatura(), c.cliente());
		}

		/** O tempo passa, e a plataforma lê todo dia. */
		void ate(LocalDate dia) {
			while (asaas.relogio.hoje().isBefore(dia)) {
				asaas.passarAte(asaas.relogio.hoje().plusDays(1));
				agora();
			}
		}

		String paginaDaTroca() {
			return provedor.paginaDaAssinatura(r, VOLTA).orElseThrow();
		}

	}

	private static PedidoDeAssinatura pedido(UUID codigo, Periodo periodo, String cliente) {
		return pedido(codigo, periodo, cliente, EMAIL, VOLTA);
	}

	private static PedidoDeAssinatura pedido(UUID codigo, Periodo periodo, String cliente, String email, String volta) {
		return new PedidoDeAssinatura(codigo, email, "Ana Prado", "Plano Premium", periodo, CENTAVOS, null, cliente, volta, "https://app.exemplo.test/portal-lider/planos");
	}

	private static LocalDate dia(int mes, int dia) {
		return LocalDate.of(2027, mes, dia);
	}

	// ------------------------------------------------------------------ assinar

	/** Quem escreve para a pessoa somos nós, e o CPF ela digita só na página dele. */
	@Test
	void aAssinaturaNasceNoCartaoComACobrancaDeHoje() {
		NoDia31 a = new NoDia31(Instant.parse("2027-01-10T15:00:00Z"));
		Checkout c = a.provedor.iniciar(pedido(a.codigo, Periodo.MENSAL, null));

		assertThat(a.asaas.pedidos).containsExactly("POST /customers", "POST /subscriptions", "GET /payments");
		assertThat(a.asaas.clientes.get(c.cliente())).containsEntry("name", "Ana Prado").containsEntry("email", EMAIL).containsEntry("notificationDisabled", true)
			.doesNotContainKey("cpfCnpj");
		JsonNode corpo = a.asaas.ultimoCorpo;
		assertThat(corpo.path("customer").asString()).isEqualTo(c.cliente());
		assertThat(corpo.path("billingType").asString()).isEqualTo("CREDIT_CARD");
		assertThat(corpo.path("cycle").asString()).isEqualTo("MONTHLY");
		assertThat(corpo.path("value").asDecimal()).isEqualByComparingTo("49.90");
		assertThat(corpo.path("nextDueDate").asString()).isEqualTo("2027-01-10");
		assertThat(corpo.path("externalReference").asString()).isEqualTo(a.codigo.toString());
		assertThat(corpo.path("description").asString()).startsWith("Plano Premium").contains("renova todo mês", "até você cancelar");
		assertThat(corpo.path("callback").toString()).contains("\"successUrl\":\"" + VOLTA + "\"", "\"autoRedirect\":true");
		assertThat(a.asaas.assinaturas).containsOnlyKeys(c.referencia());
		assertThat(c.endereco()).startsWith("https://asaas.exemplo.test/i/");
	}

	/** O dia é o de Brasília, e quem paga depois da meia-noite é cobrada sempre no dia que leu aqui, o do pagamento. */
	@Test
	void quemPagaDepoisDaMeiaNoiteECobradaNoDiaEmQuePagou() {
		NoDia31 a = new NoDia31(Instant.parse("2027-01-11T02:50:00Z"));
		Checkout c = a.provedor.iniciar(pedido(a.codigo, Periodo.MENSAL, null));
		assertThat(a.asaas.ultimoCorpo.path("nextDueDate").asString()).isEqualTo("2027-01-10");
		a.asaas.passar(Duration.ofMinutes(20));
		a.asaas.pagarNaPagina(c.endereco(), VISA);
		a.seguir(c);

		a.ate(dia(4, 12));
		assertThat(a.asaas.pagouEm()).containsExactly(dia(1, 11), dia(2, 11), dia(3, 11), dia(4, 11));
	}

	@Test
	void oAnualRenovaTodoAno() {
		NoDia31 a = new NoDia31(Periodo.ANUAL);
		assertThat(a.asaas.assinaturas.get(a.r.assinatura())).containsEntry("cycle", "YEARLY").containsEntry("nextDueDate", "2028-01-31");
		assertThat(a.asaas.assinaturas.get(a.r.assinatura()).get("description").toString()).contains("renova todo ano");
	}

	/** Quem já foi cliente continua no mesmo cadastro, com o nome e o e-mail de agora. Se ele foi apagado lá, nasce outro. */
	@Test
	void quemVoltaAAssinarEntraComOMesmoCadastro() {
		NoDia31 a = new NoDia31();
		Checkout outra = a.provedor.iniciar(pedido(UUID.randomUUID(), Periodo.MENSAL, a.r.cliente(), "ana.nova@exemplo.test", VOLTA));
		assertThat(outra.cliente()).isEqualTo(a.r.cliente());
		assertThat(a.asaas.clientes).hasSize(1);
		assertThat(a.asaas.clientes.get(a.r.cliente())).containsEntry("email", "ana.nova@exemplo.test");

		a.asaas.clientes.get(a.r.cliente()).put("deleted", true);
		assertThat(a.provedor.iniciar(pedido(UUID.randomUUID(), Periodo.MENSAL, a.r.cliente())).cliente()).isNotEqualTo(a.r.cliente());
		assertThat(a.provedor.iniciar(pedido(UUID.randomUUID(), Periodo.MENSAL, a.r.cliente(), "ana.nova@exemplo.test", VOLTA)).cliente())
			.as("os mesmos dados")
			.isNotEqualTo(a.r.cliente());
		assertThat(a.provedor.iniciar(pedido(UUID.randomUUID(), Periodo.MENSAL, "cus_de_outra_conta")).endereco()).startsWith("https://");
	}

	/** Existe e recebe e-mail, mas ele recusa: a pessoa assina do mesmo jeito. */
	@Test
	void oEmailQueEleNaoAceitaNaoImpedeDeAssinar() {
		NoDia31 a = new NoDia31(Instant.parse("2027-01-10T15:00:00Z"));
		Checkout c = a.provedor.iniciar(pedido(a.codigo, Periodo.MENSAL, null, "ana.@exemplo.test", VOLTA));

		assertThat(a.asaas.clientes).containsOnlyKeys(c.cliente());
		assertThat(a.asaas.clientes.get(c.cliente())).doesNotContainKey("email").containsEntry("notificationDisabled", true);
	}

	/** O site ainda não foi cadastrado na conta de lá: a página não traz a pessoa de volta, e o resto funciona. */
	@Test
	void semOSiteCadastradoAPaginaAbreSemAVolta() {
		NoDia31 a = new NoDia31(Instant.parse("2027-01-10T15:00:00Z"));
		a.asaas.site = "https://outro.exemplo.test/";
		Checkout c = a.provedor.iniciar(pedido(a.codigo, Periodo.MENSAL, null));
		a.asaas.pagarNaPagina(c.endereco(), VISA);
		a.seguir(c);
		assertThat(a.asaas.assinaturas).hasSize(1);
		assertThat(a.asaas.assinaturas.get(c.referencia())).doesNotContainKey("callback");

		a.ate(dia(1, 11));
		assertThat(a.paginaDaTroca()).startsWith("https://");

		// Num computador de desenvolvimento, nem se tenta.
		a.asaas.pedidos.clear();
		a.provedor.iniciar(pedido(UUID.randomUUID(), Periodo.MENSAL, null, EMAIL, "http://localhost:4200/portal-lider/meu-plano"));
		assertThat(a.asaas.pedidos).containsOnlyOnce("POST /subscriptions");
	}

	@Test
	void aPrimeiraCobrancaPodeDemorarAAparecer() {
		NoDia31 a = new NoDia31(Instant.parse("2027-01-10T15:00:00Z"));
		a.asaas.cobrancasDemoram = 1;
		assertThat(a.provedor.iniciar(pedido(a.codigo, Periodo.MENSAL, null)).endereco()).startsWith("https://");
	}

	/** A assinatura existe lá antes de alguém pagar: enquanto isso, não é uma dívida. */
	@Test
	void aPrimeiraQueNinguemPagouNaoEUmaDivida() {
		NoDia31 a = new NoDia31(Instant.parse("2027-01-10T15:00:00Z"));
		a.seguir(a.provedor.iniciar(pedido(a.codigo, Periodo.MENSAL, null)));
		a.asaas.passarAte(dia(1, 14));

		assertThat(a.agora().situacao()).isEqualTo(Retrato.Situacao.AGUARDANDO);
		assertThat(a.cobrancas()).isEmpty();
	}

	/** Quem não pagou não deixa o nome nem o e-mail lá. A página que ela abriu depois, com o mesmo cadastro, continua de pé. */
	@Test
	void desistirAntesDePagarNaoDeixaNadaLa() {
		NoDia31 a = new NoDia31(Instant.parse("2027-01-10T15:00:00Z"));
		Checkout primeira = a.provedor.iniciar(pedido(a.codigo, Periodo.MENSAL, null));
		UUID outra = UUID.randomUUID();
		Checkout segunda = a.provedor.iniciar(pedido(outra, Periodo.MENSAL, primeira.cliente()));

		a.provedor.cancelar(new Referencias(a.codigo, primeira.referencia(), null, primeira.cliente()));
		assertThatThrownBy(() -> a.asaas.pagarNaPagina(primeira.endereco(), VISA)).hasMessageContaining("Fatura cancelada");
		assertThat(a.asaas.cobrando()).containsExactly(segunda.referencia());
		assertThat(a.asaas.clientes.get(primeira.cliente())).containsEntry("deleted", false);

		a.provedor.cancelar(new Referencias(outra, segunda.referencia(), null, segunda.cliente()));
		assertThat(a.asaas.cobrando()).isEmpty();
		assertThat(a.asaas.clientes.get(primeira.cliente())).containsEntry("deleted", true);
	}

	/** Ele caiu depois de criar o cadastro. Do lado de cá, só se sabe o nosso código. */
	@Test
	void oCadastroQueFicouPelaMetadeTambemSai() {
		NoDia31 a = new NoDia31(Instant.parse("2027-01-10T15:00:00Z"));
		a.asaas.cai = "POST /subscriptions";
		assertThatThrownBy(() -> a.provedor.iniciar(pedido(a.codigo, Periodo.MENSAL, null))).isInstanceOfSatisfying(FalhaNoProvedor.class,
				e -> assertThat(e.isPassageira()).isTrue());

		a.provedor.cancelar(new Referencias(a.codigo, null, null, null));
		assertThat(a.asaas.clientes.values()).singleElement().satisfies(c -> assertThat(c).containsEntry("deleted", true));
	}

	// ------------------------------------------------------------------ os meses

	/** Ela nasce 40 dias antes, e ninguém a deve ainda. */
	@Test
	void aCobrancaDoMesQueVemNaoEntraNoRetrato() {
		NoDia31 a = new NoDia31();
		a.asaas.passarAte(dia(2, 1));
		assertThat(a.asaas.cobrancas).hasSize(2);
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA);

		a.asaas.passarAte(dia(3, 31));
		assertThat(a.agora().cobrancas()).extracting(c -> c.venceEm().atZone(Datas.FUSO).toLocalDate()).containsExactly(DIA_31, dia(2, 28), dia(3, 31));
	}

	/** A notícia de que não passou espera as 8h do dia seguinte, e leva à página em que ela digita outro cartão. */
	@Test
	void oCartaoRecusadoViraAtrasoNoDiaSeguinteDeManha() {
		NoDia31 a = new NoDia31();
		a.asaas.recusados.add(VISA);
		a.asaas.passarAte(dia(2, 28));
		assertThat(a.agora().situacao()).isEqualTo(Retrato.Situacao.EM_DIA);

		a.asaas.passar(Duration.ofHours(16));
		assertThat(a.agora().situacao()).as("às 4h").isEqualTo(Retrato.Situacao.EM_DIA);
		a.asaas.passar(Duration.ofHours(4));

		Retrato atrasada = a.agora();
		assertThat(atrasada.situacao()).isEqualTo(Retrato.Situacao.ATRASADA);
		assertThat(atrasada.renova()).isTrue();
		assertThat(atrasada.cobrancas().getLast()).satisfies(c -> {
			assertThat(c.situacao()).isEqualTo(CobrancaNoProvedor.Situacao.FALHOU);
			assertThat(c.recibo()).startsWith("https://asaas.exemplo.test/i/");
		});

		a.asaas.pagarNaPagina(atrasada.cobrancas().getLast().recibo(), OUTRO);
		assertThat(a.agora().situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		assertThat(a.agora().pagamento()).isEqualTo("Mastercard final " + OUTRO);
	}

	/** Pagou março sem ter pagado fevereiro: fevereiro não é mais devido, e a cobrança dele sai de lá. */
	@Test
	void aCobrancaQueFicouParaTrasEApagada() {
		NoDia31 a = new NoDia31();
		a.asaas.recusados.add(VISA);
		a.asaas.passarAte(dia(4, 1));
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA, CobrancaNoProvedor.Situacao.FALHOU, CobrancaNoProvedor.Situacao.FALHOU);

		a.asaas.pagarNaPagina(a.agora().cobrancas().getLast().recibo(), OUTRO);

		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA, CobrancaNoProvedor.Situacao.PAGA);
		assertThat(a.asaas.cobrancas.values()).filteredOn(c -> "2027-02-28".equals(c.get("dueDate"))).allMatch(c -> (boolean) c.get("deleted"));
	}

	// ------------------------------------------------------------------ cancelar e voltar atrás

	/** A do mês que vem já tinha nascido: ela some, e ninguém paga depois de cancelar. */
	@Test
	void quemCancelaNaoPagaMaisNada() {
		NoDia31 a = new NoDia31();
		a.asaas.passarAte(dia(2, 10));
		String proxima = a.paginaDaTroca();
		a.provedor.cancelar(a.r);
		assertThatThrownBy(() -> a.asaas.pagarNaPagina(proxima, OUTRO)).hasMessageContaining("Fatura cancelada");
		a.asaas.passarAte(dia(6, 30));

		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31);
		assertThat(a.agora().renova()).isFalse();
		assertThat(a.agora().situacao()).as("o mês pago continua valendo: quem conta até quando somos nós").isEqualTo(Retrato.Situacao.EM_DIA);
	}

	/** Voltou atrás no mesmo mês: a próxima cobrança continua no dia certo, uma vez só. */
	@Test
	void quemVoltaAtrasContinuaNoMesmoDia() {
		NoDia31 a = new NoDia31();
		a.asaas.passarAte(dia(2, 28));
		a.provedor.cancelar(a.r);
		a.provedor.desfazerCancelamento(a.r);
		a.provedor.desfazerCancelamento(a.r);
		a.asaas.passarAte(dia(4, 30));

		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31, dia(2, 28), dia(3, 31), dia(4, 30));
	}

	/** Voltou atrás com a próxima cobrança em fevereiro: em março, ela volta ao dia 31, que é o que a pessoa lê aqui. */
	@Test
	void fevereiroNaoMudaODiaDaCobranca() {
		NoDia31 a = new NoDia31();
		a.provedor.cancelar(a.r);
		a.provedor.desfazerCancelamento(a.r);
		a.ate(dia(5, 31));
		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31, dia(2, 28), dia(3, 31), dia(4, 30), dia(5, 31));
	}

	/** Voltou atrás no próprio dia da cobrança: o Asaas só aceita de amanhã em diante. Ela sai um dia depois, e as seguintes, no dia 31. */
	@Test
	void quemVoltaAtrasNoDiaDaCobrancaPagaNoSeguinte() {
		NoDia31 a = new NoDia31();
		a.provedor.cancelar(a.r);
		a.asaas.passarAte(dia(2, 28));
		a.provedor.desfazerCancelamento(a.r);
		assertThat(a.agora().renova()).isTrue();
		a.ate(dia(5, 31));

		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31, dia(3, 1), dia(3, 31), dia(4, 30), dia(5, 31));
	}

	/** O segundo pedido, o que devolve os meses seguintes ao dia dela, não chegou: ela já voltou, e a pessoa não vê erro. */
	@Test
	void aVoltaValeMesmoSemAcertarODia() {
		NoDia31 a = new NoDia31();
		a.provedor.cancelar(a.r);
		a.asaas.passarAte(dia(2, 28));
		a.asaas.cai = "PUT /subscriptions/" + a.r.assinatura();
		a.asaas.passam = 1;
		a.provedor.desfazerCancelamento(a.r);
		a.asaas.cai = null;
		a.asaas.passarAte(dia(3, 1));

		assertThat(a.agora().renova()).isTrue();
		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31, dia(3, 1));
	}

	/** Não há mês pago a esperar: ela sai de vez, com a cobrança que estava em aberto. */
	@Test
	void cancelarAAtrasadaApagaTudoLa() {
		NoDia31 a = new NoDia31();
		a.asaas.recusados.add(VISA);
		a.asaas.passarAte(dia(3, 2));
		a.provedor.cancelar(a.r);

		assertThat(a.agora().situacao()).isEqualTo(Retrato.Situacao.ENCERRADA);
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA);
		assertThatThrownBy(() -> a.provedor.desfazerCancelamento(a.r)).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isFalse());
	}

	/** Pagou no instante em que cancelava: o Asaas não apaga mais a cobrança, e isso não é um erro. */
	@Test
	void aCobrancaPagaEnquantoCancelavaNaoEUmErro() {
		NoDia31 a = new NoDia31();
		a.asaas.recusados.add(VISA);
		a.asaas.passarAte(dia(2, 28));
		Map<String, Object> deFevereiro = a.asaas.cobrancas.values().stream().filter(c -> "2027-02-28".equals(c.get("dueDate"))).findFirst().orElseThrow();
		a.asaas.antesDeApagar = () -> a.asaas.pagarNaPagina((String) deFevereiro.get("invoiceUrl"), OUTRO);

		a.provedor.cancelar(a.r);

		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA, CobrancaNoProvedor.Situacao.PAGA);
		assertThat(a.agora().renova()).isFalse();
	}

	// ------------------------------------------------------------------ trocar o cartão

	/** Ela paga já a próxima, com o cartão novo. As seguintes vão para ele, no dia de sempre, e nenhum mês se paga duas vezes. */
	@Test
	void trocarOCartaoPagaJaAProximaENaoMudaODia() {
		NoDia31 a = new NoDia31();
		a.ate(dia(3, 5));
		assertThat(a.provedor.trocaPagandoAProxima()).hasValue(40);

		a.asaas.pagarNaPagina(a.paginaDaTroca(), OUTRO);

		Retrato trocou = a.agora();
		assertThat(trocou.situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		assertThat(trocou.pagamento()).isEqualTo("Mastercard final " + OUTRO);
		assertThat(trocou.cobrancas()).extracting(c -> c.venceEm().atZone(Datas.FUSO).toLocalDate()).containsExactly(DIA_31, dia(2, 28), dia(3, 31));

		a.asaas.recusados.add(VISA);
		a.ate(dia(5, 31));
		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31, dia(2, 28), dia(3, 31), dia(4, 30), dia(5, 31));
		assertThat(a.asaas.pagouEm()).containsExactly(DIA_31, dia(2, 28), dia(3, 5), dia(4, 30), dia(5, 31));
	}

	/** Se ele não guardar sozinho o cartão novo, vai o pedido: as próximas saem dele, e nunca do que a pessoa deixou para trás. */
	@Test
	void oCartaoNovoFicaParaAsProximasMesmoQueOAsaasNaoOGuarde() {
		NoDia31 a = new NoDia31();
		a.asaas.ficaComOPrimeiroCartao = true;
		a.ate(dia(3, 5));
		a.asaas.pagarNaPagina(a.paginaDaTroca(), OUTRO);
		assertThat(a.agora().pagamento()).as("já na primeira leitura").isEqualTo("Mastercard final " + OUTRO);

		a.asaas.recusados.add(VISA);
		a.ate(dia(5, 31));
		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31, dia(2, 28), dia(3, 31), dia(4, 30), dia(5, 31));
		assertThat(a.agora().pagamento()).isEqualTo("Mastercard final " + OUTRO);
		assertThat(trocasDeCartao(a)).as("um pedido só").isEqualTo(1);
	}

	/** Sem resposta, a leitura segue igual, e a seguinte pede de novo. */
	@Test
	void oPedidoDoCartaoQueNaoChegaNaoParaALeitura() {
		NoDia31 a = new NoDia31();
		a.asaas.ficaComOPrimeiroCartao = true;
		a.ate(dia(2, 1));
		a.asaas.pagarNaPagina(a.paginaDaTroca(), OUTRO);
		a.asaas.cai = "PUT /subscriptions/" + a.r.assinatura() + "/creditCard";
		assertThat(a.agora().situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA, CobrancaNoProvedor.Situacao.PAGA);

		a.asaas.cai = null;
		a.agora();
		assertThat(a.asaas.assinaturas.get(a.r.assinatura())).extractingByKey("creditCard").asInstanceOf(MAP).containsEntry("creditCardNumber", OUTRO);
	}

	/** Dias depois do pagamento, um cartão diferente é o que a equipe mudou no painel dele, a pedido da pessoa: ele fica. */
	@Test
	void oCartaoMudadoNoPainelDoAsaasFica() {
		NoDia31 a = new NoDia31();
		a.ate(dia(2, 3));
		a.asaas.mudarOCartao(a.r.assinatura(), OUTRO);
		a.ate(dia(3, 31));
		assertThat(a.agora().pagamento()).isEqualTo("Mastercard final " + OUTRO);
		assertThat(trocasDeCartao(a)).isZero();
	}

	private static long trocasDeCartao(NoDia31 a) {
		return a.asaas.pedidos.stream().filter(p -> p.endsWith("/creditCard")).count();
	}

	/** Depois de pagar, a página traz a pessoa de volta para o Meu plano. */
	@Test
	void aPaginaDaTrocaTrazAPessoaDeVolta() {
		NoDia31 a = new NoDia31();
		a.ate(dia(2, 1));
		String pagina = a.paginaDaTroca();
		assertThat(a.asaas.ultimoCorpo.path("callback").path("successUrl").asString()).isEqualTo(VOLTA);

		// Abriu e voltou sem digitar nada: tudo continua como estava, e a página é a mesma.
		assertThat(a.paginaDaTroca()).isEqualTo(pagina);
		assertThat(a.agora().pagamento()).isEqualTo("Visa final " + VISA);
		a.ate(dia(2, 28));
		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31, dia(2, 28));
	}

	/** Ela nasce de madrugada, uns 40 dias antes de vencer: no dia em que a pessoa paga, a próxima ainda não existe. */
	@Test
	void antesDeAProximaNascerNaoHaPaginaDeTroca() {
		NoDia31 a = new NoDia31();
		assertThat(a.provedor.paginaDaAssinatura(a.r, VOLTA)).isEmpty();
		a.ate(dia(2, 1));
		a.asaas.pagarNaPagina(a.paginaDaTroca(), OUTRO);

		a.ate(dia(2, 18));
		assertThat(a.provedor.paginaDaAssinatura(a.r, VOLTA)).as("a de 31 de março").isEmpty();
		a.ate(dia(2, 19));
		assertThat(a.provedor.paginaDaAssinatura(a.r, VOLTA)).isPresent();
	}

	/** Trocou, pagando fevereiro, e depois cancelou: fevereiro continua dela, e nada mais sai. Voltar atrás segue em março, com o cartão novo. */
	@Test
	void cancelarEVoltarAtrasDepoisDaTroca() {
		NoDia31 a = new NoDia31();
		a.ate(dia(2, 1));
		a.asaas.pagarNaPagina(a.paginaDaTroca(), OUTRO);
		a.ate(dia(2, 20));
		a.provedor.cancelar(a.r);
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA, CobrancaNoProvedor.Situacao.PAGA);

		a.provedor.desfazerCancelamento(a.r);
		assertThat(a.agora().pagamento()).isEqualTo("Mastercard final " + OUTRO);
		a.ate(dia(4, 30));
		assertThat(a.asaas.diasPagos()).containsExactly(DIA_31, dia(2, 28), dia(3, 31), dia(4, 30));
	}

	/** Com um mês por pagar, a página é a daquela cobrança. A que ficou para trás não se oferece mais, mesmo antes de sair de lá. */
	@Test
	void quemEstaAtrasadoTrocaOCartaoNaPaginaDaCobranca() {
		NoDia31 a = new NoDia31();
		a.asaas.recusados.add(VISA);
		a.asaas.passarAte(dia(3, 2));
		assertThat(a.paginaDaTroca()).isEqualTo(a.agora().cobrancas().getLast().recibo());

		a.asaas.passarAte(dia(4, 1));
		String deMarco = a.agora().cobrancas().getLast().recibo();
		a.asaas.pagarNaPagina(deMarco, OUTRO);
		assertThat(a.asaas.cobrancas.values()).filteredOn(c -> a.paginaDaTroca().equals(c.get("invoiceUrl")))
			.singleElement()
			.satisfies(c -> assertThat(c).containsEntry("dueDate", "2027-04-30"));
		assertThat(a.agora().situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
	}

	@Test
	void quemCancelouNaoTemPaginaDeTroca() {
		NoDia31 a = new NoDia31();
		a.ate(dia(2, 1));
		a.provedor.cancelar(a.r);
		assertThat(a.provedor.paginaDaAssinatura(a.r, VOLTA)).isEmpty();
	}

	// ------------------------------------------------------------------ devolver

	/** A equipe já tinha devolvido uma parte no painel do Asaas: falta o resto. */
	@Test
	void devolverMandaSoOQueFalta() {
		NoDia31 a = new NoDia31();
		String paga = a.agora().cobrancas().getFirst().referencia();
		a.asaas.devolver(paga, "10.00");
		assertThat(a.cobrancas()).as("uma parte não encerra nada").containsExactly(CobrancaNoProvedor.Situacao.PAGA);

		a.provedor.devolver(a.r, paga);
		assertThat(a.asaas.ultimoCorpo.path("value").asDecimal()).isEqualByComparingTo("39.90");
		assertThat(a.agora().cobrancas().getFirst()).satisfies(c -> {
			assertThat(c.situacao()).isEqualTo(CobrancaNoProvedor.Situacao.DEVOLVIDA);
			assertThat(c.devolvidaEm()).isEqualTo(a.asaas.relogio.instant());
		});
	}

	/** Nos primeiros instantes depois do pagamento, ele ainda não devolve: o pedido se repete, e não vira uma tarefa da equipe. */
	@Test
	void devolverCedoDemaisEUmaFalhaQuePassa() {
		NoDia31 a = new NoDia31();
		String paga = a.agora().cobrancas().getFirst().referencia();
		a.asaas.cedoParaDevolver = true;
		assertThatThrownBy(() -> a.provedor.devolver(a.r, paga)).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isTrue());

		a.asaas.cedoParaDevolver = false;
		a.provedor.devolver(a.r, paga);
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.DEVOLVIDA);
	}

	@Test
	void aContestacaoNoBancoApareceComoContestada() {
		NoDia31 a = new NoDia31();
		a.asaas.cobrancas.get(a.agora().cobrancas().getFirst().referencia()).put("status", "CHARGEBACK_REQUESTED");
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.CONTESTADA);
	}

	/** A empresa responde no painel dele, até as 17h do último dia. Depois da resposta, não há mais o que fazer: o prazo continua escrito lá, e aqui não. */
	@Test
	void aContestacaoDizAteQuandoAEmpresaResponde() {
		NoDia31 a = new NoDia31();
		String paga = a.agora().cobrancas().getFirst().referencia();
		assertThat(a.agora().cobrancas().getFirst().responderAte()).isNull();

		a.asaas.contestar(paga, "2027-02-08");
		assertThat(a.agora().cobrancas()).singleElement().satisfies(c -> {
			assertThat(c.situacao()).isEqualTo(CobrancaNoProvedor.Situacao.CONTESTADA);
			assertThat(c.responderAte()).isEqualTo("2027-02-08T20:00:00Z");
		});

		a.asaas.responderAContestacao(paga);
		assertThat(a.agora().cobrancas()).singleElement().satisfies(c -> {
			assertThat(c.situacao()).isEqualTo(CobrancaNoProvedor.Situacao.CONTESTADA);
			assertThat(c.responderAte()).isNull();
		});
	}

	// ------------------------------------------------------------------ o pagamento que ele segura para análise

	/** Ela já pagou, e o plano só abre quando ele aprovar: a cobrança aparece, para ninguém achar que nada aconteceu. */
	@Test
	void oPagamentoEmAnaliseAindaNaoVale() {
		Checkout c = provedor.iniciar(pedido(UUID.randomUUID(), Periodo.MENSAL, null));
		Referencias r = new Referencias(null, c.referencia(), null, c.cliente());
		String paga = asaas.pagarEAnalisar(c.endereco(), VISA);

		Retrato emAnalise = provedor.consultar(r).orElseThrow();
		assertThat(emAnalise.situacao()).isEqualTo(Retrato.Situacao.AGUARDANDO);
		assertThat(emAnalise.pagamento()).isNull();
		assertThat(emAnalise.cobrancas()).singleElement().satisfies(x -> {
			assertThat(x.situacao()).isEqualTo(CobrancaNoProvedor.Situacao.EM_ANALISE);
			assertThat(x.pagaEm()).isNull();
			assertThat(x.recibo()).isNull();
		});

		asaas.aprovarNaAnalise(paga);
		Retrato aprovado = provedor.consultar(r).orElseThrow();
		assertThat(aprovado.situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		assertThat(aprovado.pagamento()).endsWith("final 4829");
	}

	/** A documentação dele não diz como a cobrança fica depois da recusa. Dos dois jeitos, a página não serve de prova de pagamento. */
	@Test
	void oPagamentoRecusadoNaAnaliseVoltaAEsperarOuEDevolvido() {
		Checkout espera = provedor.iniciar(pedido(UUID.randomUUID(), Periodo.MENSAL, null));
		asaas.recusarNaAnalise(asaas.pagarEAnalisar(espera.endereco(), VISA), false);
		Retrato voltou = provedor.consultar(new Referencias(null, espera.referencia(), null, espera.cliente())).orElseThrow();
		assertThat(voltou.situacao()).isEqualTo(Retrato.Situacao.AGUARDANDO);
		assertThat(voltou.cobrancas()).isEmpty();

		Checkout devolve = provedor.iniciar(pedido(UUID.randomUUID(), Periodo.MENSAL, null));
		asaas.recusarNaAnalise(asaas.pagarEAnalisar(devolve.endereco(), VISA), true);
		Retrato devolvido = provedor.consultar(new Referencias(null, devolve.referencia(), null, devolve.cliente())).orElseThrow();
		assertThat(devolvido.cobrancas()).extracting(CobrancaNoProvedor::situacao).containsExactly(CobrancaNoProvedor.Situacao.DEVOLVIDA);
	}

	/** Ela trocou o cartão, e o pagamento do mês que vem ficou em análise: até a resposta, e se for recusado, quem paga o plano é o de antes. */
	@Test
	void oCartaoEmAnaliseAindaNaoEODoPlano() {
		NoDia31 a = new NoDia31();
		a.ate(LocalDate.of(2027, 2, 1));
		String troca = a.asaas.pagarEAnalisar(a.paginaDaTroca(), OUTRO);
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA, CobrancaNoProvedor.Situacao.EM_ANALISE);
		assertThat(a.agora().situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		assertThat(a.agora().pagamento()).endsWith("final 4829");
		assertThat(a.provedor.paginaDaAssinatura(a.r, VOLTA)).as("não há outra página para pagar").isEmpty();

		a.asaas.recusarNaAnalise(troca, true);
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA, CobrancaNoProvedor.Situacao.DEVOLVIDA);
		assertThat(a.agora().pagamento()).endsWith("final 4829");

		NoDia31 b = new NoDia31();
		b.ate(LocalDate.of(2027, 2, 1));
		b.asaas.aprovarNaAnalise(b.asaas.pagarEAnalisar(b.paginaDaTroca(), OUTRO));
		assertThat(b.agora().pagamento()).endsWith("final 5510");
	}

	/** Ele não deixa apagar uma cobrança em análise: o pedido de parar continua na lista e vale quando a resposta sai. */
	@Test
	void quemCancelaComUmPagamentoEmAnaliseEsperaAResposta() {
		NoDia31 a = new NoDia31();
		a.ate(LocalDate.of(2027, 2, 1));
		String troca = a.asaas.pagarEAnalisar(a.paginaDaTroca(), OUTRO);
		assertThatThrownBy(() -> a.provedor.cancelar(a.r)).isInstanceOf(FalhaNoProvedor.class);

		a.asaas.recusarNaAnalise(troca, false);
		a.provedor.cancelar(a.r);
		assertThat(a.agora().renova()).isFalse();
		assertThat(a.cobrancas()).containsExactly(CobrancaNoProvedor.Situacao.PAGA);
		assertThat(a.provedor.paginaDaAssinatura(a.r, VOLTA)).isEmpty();
	}

	// ------------------------------------------------------------------ os avisos

	/** A mesma conta do Asaas pode cobrar outras coisas da empresa. */
	@Test
	void oAvisoDeOutraCobrancaDaEmpresaNaoFalaDeNinguem() throws AvisoRecusado {
		AvisoLido lido = provedor.ler(aviso("""
				{"id":"evt_1","event":"PAYMENT_RECEIVED","payment":{"id":"pay_1","customer":"cus_1","value":1200,"externalReference":"Pedido 056984"}}"""));
		assertThat(lido.de()).isNull();
	}

	@Test
	void oAvisoDaAssinaturaEODaCobrancaLevamAMesma() throws AvisoRecusado {
		UUID codigo = UUID.randomUUID();
		Referencias daCobranca = provedor.ler(aviso("""
				{"id":"evt_1","event":"PAYMENT_OVERDUE","payment":{"id":"pay_1","subscription":"sub_9","customer":"cus_1","externalReference":"%s"}}""".formatted(codigo))).de();
		Referencias daAssinatura = provedor.ler(aviso("""
				{"id":"evt_2","event":"SUBSCRIPTION_UPDATED","subscription":{"id":"sub_9","customer":"cus_1","externalReference":"%s"}}""".formatted(codigo))).de();
		assertThat(daCobranca).isEqualTo(daAssinatura).isEqualTo(new Referencias(codigo, null, "sub_9", "cus_1"));
	}

	@Test
	void umCorpoQueNaoEDoAsaasERecusado() {
		for (String corpo : List.of("", "não é json", "[]", "{\"id\":\"evt_1\"}")) {
			assertThatThrownBy(() -> provedor.ler(aviso(corpo))).isInstanceOf(AvisoRecusado.class);
		}
	}

	@Test
	void osAvisosSeLigamUmaVezSo() {
		String endereco = "https://app.exemplo.test/api/public/webhooks/pagamentos/asaas";
		provedor.ligarOsAvisos(endereco);
		provedor.ligarOsAvisos(endereco);

		assertThat(asaas.webhooks.values()).singleElement().satisfies(w -> {
			assertThat(w).containsEntry("url", endereco).containsEntry("enabled", true).containsEntry("interrupted", false).containsEntry("email", "contato@exemplo.test");
			assertThat(w.get("events").toString()).contains("PAYMENT_CONFIRMED", "PAYMENT_AWAITING_RISK_ANALYSIS", "PAYMENT_CHARGEBACK_REQUESTED", "SUBSCRIPTION_DELETED");
			assertThat(w.get("authToken").toString()).hasSizeBetween(32, 255).doesNotContain(AsaasNaRede.CHAVE);
		});
	}

	private static AvisoRecebido aviso(String corpo) {
		return AsaasNaRede.assinado(corpo.getBytes(StandardCharsets.UTF_8));
	}

	// ------------------------------------------------------------------ quando algo dá errado

	@Test
	void oQuePassaEOQueNaoPassaSozinho() {
		Referencias r = new Referencias(UUID.randomUUID(), null, null, null);
		for (int estado : new int[] { 403, 429, 500, 503 }) {
			asaas.aProxima = new Resposta(estado, null);
			assertThatThrownBy(() -> provedor.consultar(r)).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isTrue());
		}
		for (int estado : new int[] { 400, 401 }) {
			asaas.aProxima = new Resposta(estado, Map.of("errors", List.of(Map.of("description", "O valor é inválido."))));
			assertThatThrownBy(() -> provedor.consultar(r)).hasMessageContaining("O valor é inválido.").hasMessageNotContaining("aact")
				.isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isFalse());
		}
		asaas.foraDoAr = true;
		assertThatThrownBy(() -> provedor.consultar(r)).isInstanceOfSatisfying(FalhaNoProvedor.class, e -> assertThat(e.isPassageira()).isTrue());
	}

	/** Uma chave cortada ao colar só apareceria no primeiro pagamento: o servidor para ao subir, sem mostrar a chave. */
	@Test
	void umaChavePelaMetadeParaOServidor() {
		assertThatThrownBy(() -> new AsaasProperties("aact_hmlg_semOComeco", null).conferir()).isInstanceOf(IllegalStateException.class).hasMessageNotContaining("semOComeco");
		assertThatThrownBy(() -> new AsaasProperties("  ", null).conferir()).isInstanceOf(IllegalStateException.class);

		var deVerdade = new AsaasProperties("$aact_prod_umaChave", null);
		deVerdade.conferir();
		assertThat(deVerdade.deTeste()).isFalse();
		assertThat(deVerdade.endereco()).isEqualTo("https://api.asaas.com/v3");
		assertThat(deVerdade.toString()).doesNotContain("umaChave");
		assertThat(new AsaasProperties(AsaasNaRede.CHAVE, null).endereco()).isEqualTo("https://api-sandbox.asaas.com/v3");
		assertThat(provedor.deMentira()).isTrue();
	}

}
