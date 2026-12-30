package br.com.diagnosticolider.pagamentos.simulado;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.env.MockEnvironment;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import br.com.diagnosticolider.pagamentos.Checkout;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor.Situacao;
import br.com.diagnosticolider.pagamentos.Compra;
import br.com.diagnosticolider.pagamentos.ContratoDoProvedor;
import br.com.diagnosticolider.pagamentos.PedidoDeAssinatura;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;
import tools.jackson.databind.json.JsonMapper;

/** O provedor de mentira cumpre o mesmo contrato de um de verdade, e só existe no computador de quem desenvolve. */
class ProvedorSimuladoTest extends ContratoDoProvedor {

	/** Guarda na memória, no lugar do banco, e fica com os avisos no lugar de mandar. */
	private static final class NaMemoria extends ProvedorSimulado {

		private final Map<String, Guardada> guardadas = new HashMap<>();

		private final List<byte[]> avisos = new ArrayList<>();

		NaMemoria(String url) {
			super(mock(JdbcClient.class, RETURNS_DEEP_STUBS), JsonMapper.builder().build(), mock(Environment.class), new AppProperties(url, null, null, null, null),
					Clock.systemUTC());
		}

		@Override
		Optional<Guardada> achar(String ref) {
			return Optional.ofNullable(guardadas.get(ref));
		}

		@Override
		void guardar(Guardada g) {
			guardadas.put(g.ref(), g);
		}

		@Override
		void mandar(String provedor, byte[] corpo) {
			avisos.add(corpo);
		}

	}

	private final NaMemoria provedor = new NaMemoria("http://localhost:4200");

	@Override
	protected ProvedorDePagamentos provedor() {
		return provedor;
	}

	@Override
	protected void pagar(Checkout onde) {
		provedor.pagar(onde.referencia(), PaginasDoSimulado.CARTAO);
	}

	@Override
	protected AvisoRecebido ultimoAviso() {
		return assinado(provedor.avisos.getLast());
	}

	private static AvisoRecebido assinado(byte[] corpo) {
		return new AvisoRecebido(Map.of(ProvedorSimulado.CABECALHO, ProvedorSimulado.assinar(corpo)), null, corpo);
	}

	/** A compra na loja de mentira passa pelo mesmo caixa: o comprovante repetido não vende duas vezes, e o aviso diz de qual loja é. */
	@Test
	void aLojaDeMentiraVendeUmaVezSo() throws AvisoRecusado {
		var loja = new LojaSimulada(provedor, "apple", "App Store", Set.of(), "https://exemplo.test");
		UUID codigo = UUID.randomUUID();
		String comprovante = "simulada:" + codigo + ":MENSAL:4990";

		Compra compra = loja.comprovar(comprovante).orElseThrow();
		loja.comprovar(comprovante);

		assertThat(compra.de().codigo()).isEqualTo(codigo);
		assertThat(loja.consultar(compra.de()).orElseThrow()).satisfies(r -> {
			assertThat(r.situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
			assertThat(r.cobrancas()).hasSize(1);
		});
		assertThat(loja.ler(ultimoAviso()).de().codigo()).isEqualTo(codigo);
		assertThat(loja.comprovar("simulada:nada")).isEmpty();
	}

	private Checkout abrir() {
		return provedor.iniciar(new PedidoDeAssinatura(UUID.randomUUID(), "ana@exemplo.test", "Ana Prado", "Plano Premium", Periodo.MENSAL, 4990, null, null,
				"http://localhost:4200/volta", "http://localhost:4200/desiste"));
	}

	private Retrato agora(Checkout c) {
		return provedor.consultar(new Referencias(null, c.referencia(), c.referencia(), null)).orElseThrow();
	}

	private List<Situacao> cobrancas(Checkout c) {
		return agora(c).cobrancas().stream().map(CobrancaNoProvedor::situacao).toList();
	}

	/** Os botões que mostram a análise e a contestação sem esperar que um provedor de verdade faça uma. */
	@Test
	void aAnaliseEAContestacaoAcontecemNaMesmaCobranca() {
		Checkout c = abrir();
		provedor.segurar(c.referencia(), PaginasDoSimulado.CARTAO);
		assertThat(agora(c).situacao()).isEqualTo(Retrato.Situacao.AGUARDANDO);
		assertThat(cobrancas(c)).containsExactly(Situacao.EM_ANALISE);
		provedor.reprovar(c.referencia());
		assertThat(cobrancas(c)).containsExactly(Situacao.ABERTA);

		provedor.segurar(c.referencia(), PaginasDoSimulado.CARTAO);
		provedor.aprovar(c.referencia());
		assertThat(agora(c).situacao()).isEqualTo(Retrato.Situacao.EM_DIA);
		assertThat(cobrancas(c)).containsExactly(Situacao.PAGA);

		// Trocar o cartão é pagar o mês que vem com outro: em análise, o plano continua com o de antes.
		provedor.segurar(c.referencia(), "Mastercard final 5454");
		assertThat(agora(c).pagamento()).isEqualTo(PaginasDoSimulado.CARTAO);
		assertThat(agora(c).cobrancas().getLast().venceEm()).isEqualTo(agora(c).valeAte());
		provedor.aprovar(c.referencia());
		assertThat(agora(c).pagamento()).isEqualTo("Mastercard final 5454");

		provedor.contestar(c.referencia());
		assertThat(cobrancas(c)).containsExactly(Situacao.PAGA, Situacao.CONTESTADA);
		assertThat(agora(c).cobrancas().getLast().responderAte()).isAfter(Instant.now().plus(Duration.ofDays(7)));
	}

	@Test
	void oAtrasadoEmAnaliseContinuaEmAtrasoSeForRecusado() {
		Checkout c = abrir();
		provedor.pagar(c.referencia(), PaginasDoSimulado.CARTAO);
		provedor.recusarARenovacao(c.referencia());
		provedor.segurar(c.referencia(), "Mastercard final 5454");
		assertThat(cobrancas(c)).containsExactly(Situacao.PAGA, Situacao.EM_ANALISE);
		assertThat(agora(c).situacao()).isEqualTo(Retrato.Situacao.ATRASADA);
		provedor.reprovar(c.referencia());
		assertThat(cobrancas(c)).containsExactly(Situacao.PAGA, Situacao.FALHOU);
	}

	/** As assinaturas de teste guardadas antes de a contestação ter prazo continuam abrindo. */
	@Test
	void oQueFoiGuardadoAntesContinuaAbrindo() {
		JsonMapper json = JsonMapper.builder().build();
		Checkout c = abrir();
		provedor.pagar(c.referencia(), PaginasDoSimulado.CARTAO);
		String hoje = json.writeValueAsString(provedor.achar(c.referencia()).orElseThrow());
		assertThat(json.readValue(hoje, ProvedorSimulado.Guardada.class)).isEqualTo(provedor.achar(c.referencia()).orElseThrow());

		String deAntes = hoje.replace(",\"responderAte\":null", "");
		assertThat(deAntes).isNotEqualTo(hoje);
		assertThat(json.readValue(deAntes, ProvedorSimulado.Guardada.class)).isEqualTo(provedor.achar(c.referencia()).orElseThrow());
	}

	/** Num endereço público, qualquer pessoa "pagaria" sem pagar. */
	@Test
	void naoSobeForaDoComputadorDeQuemDesenvolve() {
		assertThatThrownBy(() -> new NaMemoria("https://app.exemplo.com.br")).isInstanceOf(IllegalStateException.class);
		assertThatThrownBy(() -> new NaMemoria("https://localhost.exemplo.com.br")).isInstanceOf(IllegalStateException.class);
		assertThat(new NaMemoria("http://127.0.0.1:8080").deMentira()).isTrue();
	}

	/** Outro vende no site, e o de mentira continua cuidando do que nasceu nele. Sem ninguém pedir, ele não existe. */
	@Test
	void ficaAoLadoDeQuemVende() {
		assertThat(ligado("simulado", null)).isTrue();
		assertThat(ligado("asaas", "true")).isTrue();
		assertThat(ligado("asaas", null)).isFalse();
		assertThat(ligado("", null)).isFalse();
	}

	private static boolean ligado(String provedor, String simulado) {
		MockEnvironment ambiente = new MockEnvironment().withProperty("app.pagamentos.provedor", provedor);
		if (simulado != null) {
			ambiente.setProperty("app.pagamentos.simulado", simulado);
		}
		ConditionContext contexto = mock(ConditionContext.class);
		when(contexto.getEnvironment()).thenReturn(ambiente);
		return new SimuladoLigado().matches(contexto, null);
	}

}
