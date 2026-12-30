package br.com.diagnosticolider.pagamentos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * O que todo provedor de pagamentos precisa cumprir. Um provedor novo ganha um teste que herda desta classe e diz só três coisas: qual é ele,
 * como a pessoa paga lá (no ambiente de testes dele, ou com as respostas gravadas) e qual foi o último aviso que ele mandou. Se todos os testes
 * daqui passam, o resto da plataforma funciona com ele.
 */
public abstract class ContratoDoProvedor {

	protected static final int CENTAVOS = 4990;

	protected abstract ProvedorDePagamentos provedor();

	/** A pessoa paga na página do provedor. */
	protected abstract void pagar(Checkout onde);

	/** O último aviso que o provedor mandou. */
	protected abstract AvisoRecebido ultimoAviso();

	/** Onde trocar o cartão é pagar já a próxima cobrança, ela pode demorar a abrir: quem herda faz o tempo passar. */
	protected void esperarAProximaCobranca() {
	}

	private final UUID codigo = UUID.randomUUID();

	private Checkout comecar() {
		return provedor().iniciar(new PedidoDeAssinatura(codigo, "ana@exemplo.test", "Ana Prado", "Premium", Periodo.MENSAL, CENTAVOS, null, null,
				"http://localhost:4200/portal-lider/meu-plano", "http://localhost:4200/portal-lider/planos"));
	}

	/** Como a plataforma a guarda: com o que o provedor devolveu ao abrir e, depois, com o código da assinatura. */
	private Referencias de(Checkout c) {
		Referencias primeiras = new Referencias(codigo, c.referencia(), null, c.cliente());
		Retrato r = provedor().consultar(primeiras).orElseThrow();
		return new Referencias(codigo, c.referencia(), r.assinatura(), r.cliente() == null ? c.cliente() : r.cliente());
	}

	private Retrato agora(Referencias r) {
		return provedor().consultar(r).orElseThrow();
	}

	@Test
	void temUmCodigoQueCabeNoEnderecoDosAvisosEUmNome() {
		assertThat(provedor().codigo()).matches("[a-z0-9-]{2,30}");
		assertThat(provedor().nome()).isNotBlank();
		assertThat(provedor().recursos()).isNotNull();
	}

	@Test
	void abreUmaPaginaDePagamentoEAindaNaoCobrou() {
		Checkout c = comecar();

		assertThat(c.endereco()).startsWith("http");
		Retrato r = agora(de(c));
		assertThat(r.situacao()).isEqualTo(Retrato.Situacao.AGUARDANDO);
		assertThat(r.cobrancas()).noneMatch(x -> x.situacao() == CobrancaNoProvedor.Situacao.PAGA);
	}

	@Test
	void pagarDeixaEmDiaComOPagamentoEADataDoFim() {
		Instant antes = Instant.now().minusSeconds(120);
		Checkout c = comecar();
		pagar(c);

		Retrato r = agora(de(c));
		assertThat(r.situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		assertThat(r.renova()).isTrue();
		assertThat(r.assinatura()).isNotBlank();
		assertThat(r.valeAte()).satisfiesAnyOf(ate -> assertThat(ate).isNull(), ate -> assertThat(ate).isAfter(antes));
		// Quem não diz até quando vale precisa dizer de que período é cada cobrança: é delas que sai a data.
		assertThat(r.valeAte() != null || r.cobrancas().stream().allMatch(x -> x.venceEm() != null)).isTrue();
		assertThat(r.cobrancas()).filteredOn(x -> x.situacao() == CobrancaNoProvedor.Situacao.PAGA).singleElement().satisfies(x -> {
			assertThat(x.referencia()).isNotBlank();
			assertThat(x.centavos()).isEqualTo(CENTAVOS);
			// Quem só conta o dia diz a meia-noite dele, em Brasília.
			assertThat(x.pagaEm()).isAfterOrEqualTo(antes.atZone(Datas.FUSO).toLocalDate().atStartOfDay(Datas.FUSO).toInstant());
		});
	}

	/** Só a bandeira e o final: um número de cartão nunca chega aqui. */
	@Test
	void oPagamentoNuncaTrazONumeroDoCartao() {
		Checkout c = comecar();
		pagar(c);

		Retrato r = agora(de(c));
		assertThat(r.pagamento() == null ? "" : r.pagamento()).doesNotContainPattern("\\d[ .-]?\\d[ .-]?\\d[ .-]?\\d[ .-]?\\d").hasSizeLessThanOrEqualTo(60);
	}

	@Test
	void oAvisoLevaAAssinatura() throws AvisoRecusado {
		Checkout c = comecar();
		pagar(c);

		AvisoLido lido = provedor().ler(ultimoAviso());
		assertThat(lido.referencia()).isNotBlank();
		assertThat(lido.tipo()).isNotBlank();
		Referencias r = lido.de();
		assertThat(r).isNotNull();
		assertThat(codigo.equals(r.codigo()) || c.referencia().equals(r.checkout()) || de(c).assinatura().equals(r.assinatura())).isTrue();
	}

	@Test
	void recusaUmAvisoQueNaoVeioDele() {
		pagar(comecar());
		AvisoRecebido certo = ultimoAviso();

		assertThatThrownBy(() -> provedor().ler(new AvisoRecebido(Map.of(), null, certo.corpo()))).isInstanceOf(AvisoRecusado.class);
		Map<String, String> trocados = new HashMap<>(certo.cabecalhos());
		trocados.replaceAll((nome, valor) -> valor + "x");
		String outraChave = certo.chave() == null ? null : certo.chave() + "x";
		assertThatThrownBy(() -> provedor().ler(new AvisoRecebido(trocados, outraChave, certo.corpo()))).isInstanceOf(AvisoRecusado.class);
	}

	@Test
	void cancelarParaDeRenovarEPedirDeNovoNaoEErro() {
		assumeTrue(provedor().recursos().contains(Recurso.CANCELAR));
		Checkout c = comecar();
		pagar(c);
		Referencias r = de(c);

		provedor().cancelar(r);
		assertThat(agora(r)).satisfies(x -> assertThat(!x.renova() || x.situacao() == Retrato.Situacao.ENCERRADA).isTrue());
		assertThatCode(() -> provedor().cancelar(r)).doesNotThrowAnyException();
	}

	/** A página ficou aberta, e a pessoa já saiu ou desistiu: ela não pode começar a cobrar depois. */
	@Test
	void cancelarAQueNinguemPagouParaElaDeVez() {
		assumeTrue(provedor().recursos().contains(Recurso.CANCELAR));
		Referencias r = de(comecar());

		provedor().cancelar(r);

		assertThat(provedor().consultar(r)).satisfiesAnyOf(x -> assertThat(x).isEmpty(), x -> assertThat(x.orElseThrow().renova()).isFalse(),
				x -> assertThat(x.orElseThrow().situacao()).isEqualTo(Retrato.Situacao.ENCERRADA));
	}

	/** Ao abrir, a resposta pode se perder: quem manda parar não sabe se ele chegou a criar. */
	@Test
	void cancelarUmaQueEleNaoConheceNaoEErro() {
		assumeTrue(provedor().recursos().contains(Recurso.CANCELAR));
		assertThatCode(() -> provedor().cancelar(new Referencias(UUID.randomUUID(), null, null, null))).doesNotThrowAnyException();
	}

	/** Se ele criou, e a pessoa pagou, ela aparece só com o código daqui: é o que dá para dizer quando a resposta se perde. */
	@Test
	void aPagaApareceSoComOCodigoDaqui() {
		pagar(comecar());
		assertThat(agora(new Referencias(codigo, null, null, null)).situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
	}

	@Test
	void desfazerOCancelamentoVoltaARenovar() {
		assumeTrue(provedor().recursos().contains(Recurso.DESFAZER_CANCELAMENTO));
		Checkout c = comecar();
		pagar(c);
		Referencias r = de(c);

		provedor().cancelar(r);
		provedor().desfazerCancelamento(r);
		assertThat(agora(r).renova()).isTrue();
	}

	@Test
	void devolverMostraOPagamentoDevolvidoEPedirDeNovoNaoEErro() {
		assumeTrue(provedor().recursos().contains(Recurso.DEVOLVER));
		Checkout c = comecar();
		pagar(c);
		Referencias r = de(c);
		String paga = agora(r).cobrancas().getLast().referencia();

		provedor().devolver(r, paga);
		List<CobrancaNoProvedor> depois = agora(r).cobrancas();
		assertThat(depois).filteredOn(x -> x.referencia().equals(paga))
			.singleElement()
			.satisfies(x -> assertThat(x.situacao()).isEqualTo(CobrancaNoProvedor.Situacao.DEVOLVIDA));
		assertThatCode(() -> provedor().devolver(r, paga)).doesNotThrowAnyException();
	}

	@Test
	void aPaginaDaAssinaturaTemEndereco() {
		assumeTrue(provedor().recursos().contains(Recurso.PAGINA_DA_ASSINATURA));
		Checkout c = comecar();
		pagar(c);
		esperarAProximaCobranca();

		assertThat(provedor().paginaDaAssinatura(de(c), "http://localhost:4200/portal-lider/meu-plano?assinatura=x"))
			.hasValueSatisfying(x -> assertThat(x).startsWith("http"));
	}

	@Test
	void umaQueEleNaoConheceNaoEErro() {
		assertThat(provedor().consultar(new Referencias(UUID.randomUUID(), "nao-existe", null, null))).isEmpty();
	}

}
