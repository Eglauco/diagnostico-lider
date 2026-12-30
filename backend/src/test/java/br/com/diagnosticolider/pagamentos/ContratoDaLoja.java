package br.com.diagnosticolider.pagamentos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/**
 * O que toda loja de aplicativos precisa cumprir. O teste de uma loja herda desta classe e diz como a pessoa compra no aparelho, como ela
 * cancela por lá e qual foi o último aviso.
 */
public abstract class ContratoDaLoja {

	protected static final int CENTAVOS = 4990;

	protected abstract LojaDeAplicativos loja();

	/** A pessoa compra a assinatura mensal no aparelho, com o código daqui (nulo: comprou fora do app). Devolve o comprovante. */
	protected abstract String comprar(UUID codigo);

	protected abstract void cancelarNaLoja(String comprovante);

	protected abstract AvisoRecebido ultimoAviso();

	protected final UUID codigo = UUID.randomUUID();

	/** Como a plataforma a guarda depois de o app trazer o comprovante. */
	protected final Referencias de(String comprovante) {
		return new Referencias(codigo, null, loja().comprovar(comprovante).orElseThrow().de().assinatura(), null);
	}

	protected final Retrato agora(String comprovante) {
		return loja().consultar(de(comprovante)).orElseThrow();
	}

	@Test
	void temUmCodigoUmNomeEUmProdutoPorPeriodo() {
		assertThat(loja().codigo()).matches("[a-z0-9-]{2,30}");
		assertThat(Provedores.LOJAS).containsEntry(loja().codigo(), loja().nome());
		assertThat(loja().produto(Periodo.MENSAL)).isNotBlank().isNotEqualTo(loja().produto(Periodo.ANUAL));
	}

	@Test
	void oComprovanteTrazOCodigoDaquiEOPeriodo() {
		Compra compra = loja().comprovar(comprar(codigo)).orElseThrow();

		assertThat(compra.de().codigo()).isEqualTo(codigo);
		assertThat(compra.de().assinatura()).isNotBlank();
		assertThat(compra.periodo()).isEqualTo(Periodo.MENSAL);
	}

	@Test
	void quemCompraForaDoAppNaoTrazOCodigo() {
		assertThat(loja().comprovar(comprar(null)).orElseThrow().de().codigo()).isNull();
	}

	/** O aparelho pode mandar qualquer coisa: só vale o que a loja reconhece. */
	@Test
	void umComprovanteInventadoNaoVale() {
		assertThat(loja().comprovar(null)).isEmpty();
		assertThat(loja().comprovar("")).isEmpty();
		assertThat(loja().comprovar("999999999999")).isEmpty();
		assertThat(loja().comprovar("../../outra-coisa?x=1")).isEmpty();
		assertThat(loja().consultar(new Referencias(codigo, null, null, null))).isEmpty();
	}

	@Test
	void aCompradaFicaEmDiaComOPrecoDaLoja() {
		Retrato r = agora(comprar(codigo));

		assertThat(r.situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		assertThat(r.renova()).isTrue();
		assertThat(r.valeAte()).isAfter(Instant.now());
		assertThat(r.centavos()).isEqualTo(CENTAVOS);
		assertThat(r.cobrancas()).singleElement().satisfies(c -> {
			assertThat(c.situacao()).isEqualTo(CobrancaNoProvedor.Situacao.PAGA);
			assertThat(c.centavos()).isEqualTo(CENTAVOS);
			assertThat(c.pagaEm()).isNotNull();
		});
	}

	@Test
	void entregarUmaVezBastaERepetirNaoEErro() {
		String comprovante = comprar(codigo);

		loja().entregar(de(comprovante));

		assertThat(agora(comprovante).aEntregar()).isFalse();
		assertThatCode(() -> loja().entregar(de(comprovante))).doesNotThrowAnyException();
	}

	@Test
	void quemCancelaNaLojaParaDeRenovarEContinuaAteOFim() {
		String comprovante = comprar(codigo);

		cancelarNaLoja(comprovante);

		assertThat(agora(comprovante)).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
			assertThat(r.renova()).isFalse();
		});
	}

	@Test
	void oAvisoLevaAAssinatura() throws AvisoRecusado {
		Referencias r = de(comprar(codigo));

		AvisoLido lido = loja().ler(ultimoAviso());

		assertThat(lido.referencia()).isNotBlank();
		assertThat(lido.tipo()).isNotBlank();
		assertThat(lido.de().assinatura()).isEqualTo(r.assinatura());
	}

	@Test
	void recusaUmAvisoSemAChaveDoEndereco() {
		comprar(codigo);
		AvisoRecebido certo = ultimoAviso();

		assertThatThrownBy(() -> loja().ler(new AvisoRecebido(Map.of(), null, certo.corpo()))).isInstanceOf(AvisoRecusado.class);
		assertThatThrownBy(() -> loja().ler(new AvisoRecebido(Map.of(), certo.chave() + "x", certo.corpo()))).isInstanceOf(AvisoRecusado.class);
		assertThatThrownBy(() -> loja().ler(new AvisoRecebido(Map.of(), certo.chave(), "oi".getBytes()))).isInstanceOf(AvisoRecusado.class);
	}

	@Test
	void cancelarDaquiParaDeRenovarEPedirDeNovoNaoEErro() {
		assumeTrue(loja().recursos().contains(Recurso.CANCELAR));
		String comprovante = comprar(codigo);

		loja().cancelar(de(comprovante));

		assertThat(agora(comprovante).renova()).isFalse();
		assertThatCode(() -> loja().cancelar(de(comprovante))).doesNotThrowAnyException();
	}

	/** A pessoa abriu a janela da loja e não comprou: não há o que cancelar. */
	@Test
	void cancelarOQueNuncaFoiCompradoNaoEErro() {
		assumeTrue(loja().recursos().contains(Recurso.CANCELAR));
		assertThatCode(() -> loja().cancelar(new Referencias(codigo, null, null, null))).doesNotThrowAnyException();
	}

	@Test
	void devolverDaquiEncerraEPedirDeNovoNaoEErro() {
		assumeTrue(loja().recursos().contains(Recurso.DEVOLVER));
		String comprovante = comprar(codigo);
		String pedido = agora(comprovante).cobrancas().getLast().referencia();

		loja().devolver(de(comprovante), pedido);

		assertThat(agora(comprovante)).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.ENCERRADA);
			assertThat(r.cobrancas()).singleElement().extracting(CobrancaNoProvedor::situacao).isEqualTo(CobrancaNoProvedor.Situacao.DEVOLVIDA);
		});
		assertThatCode(() -> loja().devolver(de(comprovante), pedido)).doesNotThrowAnyException();
	}

	/** Quem não pode desfazer daqui precisa mostrar o caminho de lá. */
	@Test
	void oQueNaoDaParaFazerDaquiTemOnde() {
		assertThat(loja().gerenciar(de(comprar(codigo)), Periodo.MENSAL)).startsWith("http");
		assertThat(loja().recursos().contains(Recurso.DEVOLVER)).isNotEqualTo(loja().pedirDeVolta().isPresent());
	}

	@Test
	void naoTemPaginaDePagamento() {
		assertThatThrownBy(() -> loja().iniciar(null)).isInstanceOf(FalhaNoProvedor.class);
	}

}
