package br.com.diagnosticolider.pagamentos.asaas;

import java.time.Clock;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.util.StringUtils;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Rede;
import tools.jackson.databind.json.JsonMapper;

/** Liga o Asaas quando a chave dele está no servidor. Quem vende as assinaturas novas é outra escolha: {@code PAGAMENTOS_PROVEDOR=asaas}. */
@Configuration
class AsaasConfig {

	static final class TemChave implements Condition {

		@Override
		public boolean matches(ConditionContext contexto, AnnotatedTypeMetadata onde) {
			return StringUtils.hasText(contexto.getEnvironment().getProperty("app.pagamentos.asaas.chave"));
		}

	}

	@Bean
	@Conditional(TemChave.class)
	ProvedorDePagamentos asaas(AsaasProperties propriedades, AppProperties app, JsonMapper json, Clock clock) {
		propriedades.conferir();
		// "Liderança Adulta <contato@…>": é para lá que ele escreve se os avisos pararem de chegar.
		String contato = app.email().remetente().replaceAll("^.*<|>.*$", "").strip();
		return new Asaas(propriedades, new ApiDoAsaas(propriedades, Rede.nova(), json), contato, json, clock);
	}

}
