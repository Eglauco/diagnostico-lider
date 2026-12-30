package br.com.diagnosticolider.pagamentos.simulado;

import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;

/**
 * Quando o provedor de mentira existe: se é ele quem vende no site ({@code PAGAMENTOS_PROVEDOR=simulado}) ou se fica ao lado de quem vende
 * ({@code PAGAMENTOS_SIMULADO=true}). Ao lado, ele cuida das assinaturas de teste que nasceram nele e da compra de teste do app.
 */
final class SimuladoLigado implements Condition {

	@Override
	public boolean matches(ConditionContext contexto, AnnotatedTypeMetadata onde) {
		var ambiente = contexto.getEnvironment();
		return ProvedorSimulado.CODIGO.equalsIgnoreCase(ambiente.getProperty("app.pagamentos.provedor", "").strip())
				|| ambiente.getProperty("app.pagamentos.simulado", Boolean.class, false);
	}

}
