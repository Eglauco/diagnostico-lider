package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;

import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.BancoDosPlanos.Plano;

/** Quem exclui a conta não é cobrado de novo e, nos primeiros 7 dias, recebe o dinheiro de volta. */
class PlanosAoExcluirContaTest {

	private final BancoDasAssinaturas assinaturas = mock(BancoDasAssinaturas.class);

	private final AcompanhamentoDasAssinaturas acompanhamento = mock(AcompanhamentoDasAssinaturas.class);

	private final BancoDosPlanos planos = mock(BancoDosPlanos.class);

	private PlanosAoExcluirConta em(String quando) {
		when(planos.pago()).thenReturn(new Plano(2, "premium", "Premium", "", List.of(), true, null, null));
		return new PlanosAoExcluirConta(assinaturas, acompanhamento, planos, mock(JdbcClient.class, RETURNS_DEEP_STUBS),
				Clock.fixed(Instant.parse(quando), ZoneOffset.UTC));
	}

	private Assinatura guardada(Assinatura a) {
		when(assinaturas.daConta(7)).thenReturn(List.of(a));
		when(assinaturas.travar(a.id)).thenReturn(Optional.of(a));
		return a;
	}

	@Test
	void nosPrimeirosDiasCancelaEDevolve() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		PlanosAoExcluirConta planosAoExcluir = em("2027-01-12T15:00:00Z");

		assertThat(planosAoExcluir.avisar(7)).startsWith("Sua assinatura do plano Premium foi cancelada: não haverá novas cobranças.")
			.contains("volta inteiro", "a lei manda guardar");
		planosAoExcluir.preparar(7).run();

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.aDevolverDesde).isNotNull();
		verify(acompanhamento).desfazerDepois(a, true, Instant.parse("2027-01-12T15:00:00Z"));
	}

	@Test
	void depoisDosPrimeirosDiasSoCancela() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		PlanosAoExcluirConta planosAoExcluir = em("2027-01-28T15:00:00Z");

		assertThat(planosAoExcluir.avisar(7)).contains("não haverá novas cobranças").doesNotContain("volta inteiro");
		planosAoExcluir.preparar(7).run();

		assertThat(a.aDevolverDesde).isNull();
		verify(acompanhamento).desfazerDepois(a, false, Instant.parse("2027-01-28T15:00:00Z"));
	}

	/** Trocou o cartão pagando já fevereiro, e excluiu a conta em janeiro: um mês que ela não vai abrir não fica pago. */
	@Test
	void oMesPagoAdiantadoVoltaMesmoDepoisDosPrimeirosDias() {
		Assinatura a = guardada(AssinaturaTest.comFevereiroPago());
		when(assinaturas.cobrancas(a.id)).thenReturn(List.of(paga(2, "2027-02-10T15:00:00Z", "2027-01-21T15:00:00Z"), paga(1, "2027-01-10T15:00:00Z", "2027-01-10T15:00:00Z")));
		PlanosAoExcluirConta planosAoExcluir = em("2027-01-28T15:00:00Z");

		assertThat(planosAoExcluir.avisar(7)).contains("não haverá novas cobranças", "99,80 volta inteiro");
		planosAoExcluir.preparar(7).run();

		assertThat(a.aDevolverDesde).isNotNull();
		verify(acompanhamento).desfazerDepois(a, true, Instant.parse("2027-01-28T15:00:00Z"));
	}

	private static BancoDasAssinaturas.Cobranca paga(long id, String vence, String pagou) {
		return new BancoDasAssinaturas.Cobranca(id, 1, "c" + id, 4990, CobrancaNoProvedor.Situacao.PAGA, null, Instant.parse(vence), Instant.parse(pagou), null, null,
				Instant.parse(pagou));
	}

	/** A Apple só ouve a própria pessoa: o e-mail diz como cancelar, e não promete o que não dá para fazer daqui. */
	@Test
	void aDaAppStoreDizQueSoElaCancela() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		when(acompanhamento.soAPessoaDesfaz(a)).thenReturn(true);
		PlanosAoExcluirConta planosAoExcluir = em("2027-01-12T15:00:00Z");

		assertThat(planosAoExcluir.avisar(7)).contains("só você pode cancelar", "a Apple continua cobrando").doesNotContain("volta inteiro", "foi cancelada");
		// Parada no pagamento, ela já não abre nada, e a Apple ainda tenta cobrar por semanas.
		a.estado = Estado.SUSPENSA;
		assertThat(planosAoExcluir.avisar(7)).contains("só você pode cancelar");
		planosAoExcluir.preparar(7).run();

		assertThat(a.aDevolverDesde).isNull();
		verify(acompanhamento).desfazerDepois(a, false, Instant.parse("2027-01-12T15:00:00Z"));
	}

	/** A página do pagamento pode estar aberta em outro aparelho: se ela pagar depois, ninguém renova uma conta que não existe. */
	@Test
	void aQueAindaNaoFoiPagaTambemAcabaEmSilencio() {
		Assinatura a = guardada(AssinaturaTest.nova());
		PlanosAoExcluirConta planosAoExcluir = em("2027-01-10T16:00:00Z");

		assertThat(planosAoExcluir.avisar(7)).isNull();
		planosAoExcluir.preparar(7).run();

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.desfeita).isTrue();
		verify(acompanhamento).desfazerDepois(a, false, Instant.parse("2027-01-10T16:00:00Z"));
	}

	@Test
	void aQueJaAcabouSoPerdeOEnderecoDoPagamento() {
		Assinatura a = AssinaturaTest.emDia();
		a.desfazer(Quem.LIDER, "Desistiu.", Instant.parse("2027-01-11T15:00:00Z"));
		guardada(a);
		PlanosAoExcluirConta planosAoExcluir = em("2027-01-28T15:00:00Z");

		assertThat(planosAoExcluir.avisar(7)).startsWith("Ficam os registros");
		planosAoExcluir.preparar(7).run();

		verify(acompanhamento, never()).desfazerDepois(any(), anyBoolean(), any());
		verify(assinaturas, never()).anotar(any(), any(), any());
	}

	@Test
	void quemNuncaAssinouNaoLeNadaSobrePlanos() {
		when(assinaturas.daConta(anyLong())).thenReturn(List.of());
		assertThat(em("2027-01-28T15:00:00Z").avisar(7)).isNull();
	}

}
