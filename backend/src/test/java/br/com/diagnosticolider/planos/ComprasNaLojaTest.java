package br.com.diagnosticolider.planos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.pagamentos.Compra;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.BancoDosPlanos.Plano;
import br.com.diagnosticolider.planos.BancoDosPlanos.Preco;

/** A compra que o app não chegou a trazer: ele fechou, ou a internet caiu logo depois do pagamento. Quem conta dela é o aviso da loja. */
class ComprasNaLojaTest {

	private static final Instant AGORA = Instant.parse("2027-01-12T15:00:00Z");

	private final Provedores provedores = mock(Provedores.class);

	private final LojaDeAplicativos google = mock(LojaDeAplicativos.class);

	private final BancoDosPlanos planos = mock(BancoDosPlanos.class);

	private final BancoDasAssinaturas assinaturas = mock(BancoDasAssinaturas.class);

	private final AcompanhamentoDasAssinaturas acompanhamento = mock(AcompanhamentoDasAssinaturas.class);

	private final ComprasNaLoja compras = new ComprasNaLoja(mock(AssinaturasDoLider.class), mock(VendaDosPlanos.class), provedores, planos, assinaturas,
			acompanhamento, new TransactionTemplate(mock(PlatformTransactionManager.class)), Clock.fixed(AGORA, ZoneOffset.UTC));

	@BeforeEach
	void montar() {
		when(google.codigo()).thenReturn("google");
		when(google.nome()).thenReturn("Google Play");
		when(provedores.loja("google")).thenReturn(Optional.of(google));
		when(assinaturas.travarConta(anyLong())).thenReturn(Optional.of("2026-12-27"));
	}

	private Assinatura guardada(Assinatura a) {
		a.provedor = "google";
		a.codigo = UUID.randomUUID();
		when(assinaturas.doCodigo(a.codigo)).thenReturn(Optional.of(a));
		when(assinaturas.travar(a.id)).thenReturn(Optional.of(a));
		return a;
	}

	private void aLojaDiz(UUID codigo, String anterior) {
		when(google.comprovar("compra_nova")).thenReturn(Optional.of(new Compra(new Referencias(codigo, null, "compra_nova", null), anterior, Periodo.MENSAL)));
	}

	@Test
	void aCompraChegaNaAssinaturaQueOAppAbriu() {
		Assinatura a = guardada(AssinaturaTest.nova());
		aLojaDiz(a.codigo, null);

		assertThat(compras.doAviso("google", "compra_nova")).containsSame(a);

		assertThat(a.assinaturaRef).isEqualTo("compra_nova");
		verify(acompanhamento).soltar(a, AGORA);
		verify(assinaturas).salvar(a);
	}

	/** A conta foi excluída com a janela da loja aberta: a compra fica ligada à que sobrou sem dono, e é por ela que o dinheiro volta. */
	@Test
	void aDeUmaContaExcluidaSeLigaParaODinheiroVoltar() {
		Assinatura a = AssinaturaTest.nova();
		a.desfazer(Quem.LIDER, "Excluiu a conta.", AGORA);
		a.contaId = null;
		guardada(a);
		aLojaDiz(a.codigo, null);

		assertThat(compras.doAviso("google", "compra_nova")).containsSame(a);

		assertThat(a.assinaturaRef).isEqualTo("compra_nova");
		assertThat(a.desfeita).isTrue();
		assertThat(a.estado).isEqualTo(Estado.ENCERRADA);
	}

	/** Voltou a assinar pela página da loja, sem abrir o app: a compra só diz qual ela continua. */
	@Test
	void quemVoltaAAssinarPelaPaginaDaLojaGanhaUmaNova() {
		Assinatura antes = guardada(AssinaturaTest.emDia());
		when(assinaturas.doProvedor("google", "compra_velha")).thenReturn(Optional.of(antes));
		when(planos.pago()).thenReturn(new Plano(2, "premium", "Premium", "", List.of(), true, null, null));
		when(planos.precos(2)).thenReturn(List.of(new Preco(5, 2, Periodo.MENSAL, 4990, AGORA, null)));
		aLojaDiz(null, "compra_velha");

		Assinatura nova = compras.doAviso("google", "compra_nova").orElseThrow();

		assertThat(nova).isNotSameAs(antes);
		assertThat(nova.contaId).isEqualTo(7L);
		assertThat(nova.assinaturaRef).isEqualTo("compra_nova");
		assertThat(nova.aceite.frase()).isEqualTo("Assinou direto no Google Play.");
		verify(assinaturas).abrir(nova);
	}

	/** De quem saiu, uma compra nova não abre uma assinatura sem dono: se a pessoa voltar com outra conta, "Restaurar compras" a traz. */
	@Test
	void semDonoNaoSeAbreOutra() {
		Assinatura antes = AssinaturaTest.emDia();
		antes.contaId = null;
		guardada(antes);
		when(assinaturas.doProvedor("google", "compra_velha")).thenReturn(Optional.of(antes));
		aLojaDiz(null, "compra_velha");

		assertThat(compras.doAviso("google", "compra_nova")).isEmpty();
		verify(assinaturas, never()).abrir(any());
	}

	@Test
	void aQueNaoEDeNinguemDaquiNaoMudaNada() {
		aLojaDiz(UUID.randomUUID(), null);

		assertThat(compras.doAviso("google", "compra_nova")).isEmpty();
		assertThat(compras.doAviso("google", null)).isEmpty();
		assertThat(compras.doAviso("asaas", "compra_nova")).isEmpty();
		verify(assinaturas, never()).salvar(any());
		verify(acompanhamento, never()).desfazerDepois(any(), anyBoolean(), any());
	}

}
