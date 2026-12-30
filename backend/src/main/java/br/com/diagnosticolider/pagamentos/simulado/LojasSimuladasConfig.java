package br.com.diagnosticolider.pagamentos.simulado;

import java.util.Set;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;

import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Recurso;

/** As duas lojas de aplicativos de mentira, ao lado do provedor de mentira. */
@Configuration
@Conditional(SimuladoLigado.class)
class LojasSimuladasConfig {

	/** Na App Store, só a pessoa cancela e pede o dinheiro de volta. */
	@Bean
	LojaDeAplicativos appStoreSimulada(ProvedorSimulado caixa) {
		return new LojaSimulada(caixa, "apple", "App Store", Set.of(), "https://reportaproblem.apple.com");
	}

	/** No Google Play, dá para cancelar e devolver daqui, mas não para voltar atrás de um cancelamento. */
	@Bean
	LojaDeAplicativos googlePlaySimulado(ProvedorSimulado caixa) {
		return new LojaSimulada(caixa, "google", "Google Play", Set.of(Recurso.CANCELAR, Recurso.DEVOLVER), null);
	}

}
