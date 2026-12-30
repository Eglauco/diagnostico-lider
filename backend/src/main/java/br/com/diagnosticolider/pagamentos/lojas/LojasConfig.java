package br.com.diagnosticolider.pagamentos.lojas;

import java.time.Clock;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.util.StringUtils;

import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Rede;
import tools.jackson.databind.json.JsonMapper;

/** Liga cada loja de aplicativos quando as chaves dela estão no servidor. Com o provedor de mentira, quem entra no lugar são as de mentira. */
@Configuration
class LojasConfig {

	/** Há uma chave, e não é o servidor de quem desenvolve com os pagamentos de mentira. */
	private abstract static class TemChave implements Condition {

		private final String chave;

		TemChave(String chave) {
			this.chave = chave;
		}

		@Override
		public boolean matches(ConditionContext contexto, AnnotatedTypeMetadata onde) {
			var ambiente = contexto.getEnvironment();
			return StringUtils.hasText(ambiente.getProperty(chave)) && !"simulado".equals(ambiente.getProperty("app.pagamentos.provedor"));
		}

	}

	static final class DaApple extends TemChave {

		DaApple() {
			super("app.pagamentos.lojas.apple.chave");
		}

	}

	static final class DoGoogle extends TemChave {

		DoGoogle() {
			super("app.pagamentos.lojas.google.conta");
		}

	}

	@Bean
	@Conditional(DaApple.class)
	LojaDeAplicativos appStore(LojasProperties propriedades, JsonMapper json, Clock clock) {
		return new AppStore(propriedades, Rede.nova(), json, clock);
	}

	@Bean
	@Conditional(DoGoogle.class)
	LojaDeAplicativos googlePlay(LojasProperties propriedades, JsonMapper json, Clock clock) {
		return new GooglePlay(propriedades, Rede.nova(), json, clock);
	}

}
