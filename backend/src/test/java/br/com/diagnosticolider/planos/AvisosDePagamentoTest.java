package br.com.diagnosticolider.planos;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;

/** Pedir a cada provedor que avise este servidor. */
class AvisosDePagamentoTest {

	private final Provedores provedores = mock(Provedores.class);

	private final ProvedorDePagamentos primeiro = provedor("um");

	private final ProvedorDePagamentos segundo = provedor("dois");

	private static ProvedorDePagamentos provedor(String codigo) {
		ProvedorDePagamentos p = mock(ProvedorDePagamentos.class);
		when(p.codigo()).thenReturn(codigo);
		return p;
	}

	private void ligarEm(String endereco) {
		when(provedores.todos()).thenReturn(List.of(primeiro, segundo));
		new AvisosDePagamento(provedores, mock(BancoDasAssinaturas.class), mock(AcompanhamentoDasAssinaturas.class), mock(ComprasNaLoja.class), mock(JdbcClient.class),
				mock(ApplicationEventPublisher.class), Clock.systemUTC(), new AppProperties(endereco, null, null, null, null))
			.ligar();
	}

	/** Um provedor fora do ar não deixa os outros sem os avisos. */
	@Test
	void cadaProvedorRecebeOEnderecoDele() {
		doThrow(FalhaNoProvedor.passageira("fora do ar", null)).when(primeiro).ligarOsAvisos(anyString());

		ligarEm("https://app.exemplo.test/");

		verify(primeiro).ligarOsAvisos("https://app.exemplo.test/api/public/webhooks/pagamentos/um");
		verify(segundo).ligarOsAvisos("https://app.exemplo.test/api/public/webhooks/pagamentos/dois");
	}

	/** O computador de quem desenvolve não é alcançado pela internet: um endereço de lá só encheria o provedor de avisos que falham. */
	@Test
	void umServidorSemEnderecoDeVerdadeNaoPedeNada() {
		ligarEm("http://localhost:8080");

		verify(primeiro, never()).ligarOsAvisos(anyString());
		verify(segundo, never()).ligarOsAvisos(anyString());
	}

}
