package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.BancoDosPlanos.Plano;

/** Quem teve a conta suspensa não paga por um lugar em que não entra; se ela volta, ninguém é cobrado de novo sem pedir. */
class PlanosAoSuspenderContaTest {

	private static final Instant NOS_PRIMEIROS_DIAS = Instant.parse("2027-01-12T15:00:00Z");

	private static final Instant DEPOIS = Instant.parse("2027-01-28T15:00:00Z");

	private final BancoDasAssinaturas assinaturas = mock(BancoDasAssinaturas.class);

	private final AcompanhamentoDasAssinaturas acompanhamento = mock(AcompanhamentoDasAssinaturas.class);

	private final BancoDosPlanos planos = mock(BancoDosPlanos.class);

	private final PlanosAoSuspenderConta aoSuspender = new PlanosAoSuspenderConta(assinaturas, acompanhamento, planos);

	@BeforeEach
	void montar() {
		when(planos.pago()).thenReturn(new Plano(2, "premium", "Premium", "", List.of(), true, null, null));
	}

	private Assinatura guardada(Assinatura a) {
		when(assinaturas.daConta(7)).thenReturn(List.of(a));
		when(assinaturas.travar(a.id)).thenReturn(Optional.of(a));
		return a;
	}

	@Test
	void paraDeRenovarEOQueFoiPagoContinuaValendoSeAContaVoltar() {
		Assinatura a = guardada(AssinaturaTest.emDia());

		assertThat(aoSuspender.aoSuspender(7, DEPOIS)).startsWith("Sua assinatura do plano Premium foi cancelada: não haverá novas cobranças.")
			.contains("Se a sua conta voltar até")
			.doesNotContain("volta inteiro");

		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
		assertThat(a.canceladaPor).isEqualTo(Quem.EQUIPE);
		assertThat(a.aDevolverDesde).isNull();
		verify(acompanhamento).desfazerDepois(a, false, DEPOIS);

		assertThat(aoSuspender.aoVoltar(7, DEPOIS)).startsWith("Seu plano Premium continua aberto até").contains("não renova sozinho", "Meu plano");
		assertThat(a.estado).isEqualTo(Estado.CANCELADA);
	}

	/** Parou no pagamento, mas o provedor continua tentando o cartão por semanas: a suspensão precisa parar isso também. */
	@Test
	void aQueEstavaSemPagarNaoContinuaSendoTentada() {
		Assinatura a = AssinaturaTest.emDia();
		a.estado = Estado.SUSPENSA;
		a.atrasadaDesde = Instant.parse("2027-01-15T15:00:00Z");
		guardada(a);

		assertThat(aoSuspender.aoSuspender(7, DEPOIS)).contains("não haverá novas cobranças").doesNotContain("Se a sua conta voltar", "volta inteiro");

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		verify(acompanhamento).desfazerDepois(a, false, DEPOIS);
	}

	/** Dentro dos 7 dias a pessoa poderia desistir pela tela, e agora não entra mais: o dinheiro volta sem ela pedir. */
	@Test
	void nosPrimeirosDiasODinheiroVolta() {
		Assinatura a = guardada(AssinaturaTest.emDia());

		assertThat(aoSuspender.aoSuspender(7, NOS_PRIMEIROS_DIAS)).contains("não haverá novas cobranças", "volta inteiro")
			.doesNotContain("Se a sua conta voltar");

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.aDevolverDesde).isEqualTo(NOS_PRIMEIROS_DIAS);
		verify(acompanhamento).desfazerDepois(a, true, NOS_PRIMEIROS_DIAS);

		assertThat(aoSuspender.aoVoltar(7, DEPOIS)).isEqualTo("Sua assinatura do plano Premium terminou com a suspensão. Se quiser, você pode assinar de novo.");
	}

	/** Fevereiro já estava pago, e quem está suspenso não o abriria: o dinheiro volta, mesmo depois dos primeiros dias. */
	@Test
	void oMesPagoAdiantadoTambemVolta() {
		Assinatura a = guardada(AssinaturaTest.comFevereiroPago());

		assertThat(aoSuspender.aoSuspender(7, Instant.parse("2027-01-25T15:00:00Z"))).contains("volta inteiro").doesNotContain("Se a sua conta voltar");

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.aDevolverDesde).isNotNull();
	}

	@Test
	void aDaAppStoreSoAPessoaCancelaEOEmailEnsina() {
		Assinatura a = guardada(AssinaturaTest.emDia());
		when(acompanhamento.soAPessoaDesfaz(a)).thenReturn(true);

		assertThat(aoSuspender.aoSuspender(7, DEPOIS)).contains("só você pode cancelar", "a Apple continua cobrando").doesNotContain("foi cancelada");

		assertThat(a.estado).isEqualTo(Estado.ATIVA);
		verify(acompanhamento, never()).desfazerDepois(any(), anyBoolean(), any());
		assertThat(aoSuspender.aoVoltar(7, DEPOIS)).isNull();

		// Sem pagar, a Apple ainda tenta por semanas: o que ensinar é o mesmo.
		a.estado = Estado.SUSPENSA;
		assertThat(aoSuspender.aoSuspender(7, DEPOIS)).contains("só você pode cancelar");
	}

	/** A página do pagamento pode estar aberta em outro aparelho: se a pessoa pagar depois, o dinheiro volta. */
	@Test
	void aQueAindaNaoFoiPagaAcabaEmSilencio() {
		Assinatura a = guardada(AssinaturaTest.nova());

		assertThat(aoSuspender.aoSuspender(7, Instant.parse("2027-01-10T16:00:00Z"))).isNull();

		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
		assertThat(a.desfeita).isTrue();
		assertThat(aoSuspender.aoVoltar(7, DEPOIS)).isNull();
	}

	/** Quem já tinha cancelado continua com o motivo dela, e não ouve que a assinatura terminou com a suspensão. */
	@Test
	void aQueJaNaoRenovavaFicaComoEstava() {
		Assinatura a = AssinaturaTest.emDia();
		a.cancelar(Quem.LIDER, "Ficou caro.", Instant.parse("2027-01-20T15:00:00Z"));
		guardada(a);

		assertThat(aoSuspender.aoSuspender(7, DEPOIS)).contains("não haverá novas cobranças", "Se a sua conta voltar até");

		assertThat(a.motivo).isEqualTo("Ficou caro.");
		verify(acompanhamento, never()).desfazerDepois(any(), anyBoolean(), any());
		assertThat(aoSuspender.aoVoltar(7, DEPOIS)).isNull();
	}

	@Test
	void quemNuncaAssinouNaoLeNadaSobrePlanos() {
		when(assinaturas.daConta(anyLong())).thenReturn(List.of());
		assertThat(aoSuspender.aoSuspender(7, DEPOIS)).isNull();
		assertThat(aoSuspender.aoVoltar(7, DEPOIS)).isNull();
	}

}
