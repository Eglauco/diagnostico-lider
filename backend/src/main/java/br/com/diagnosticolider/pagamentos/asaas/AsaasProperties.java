package br.com.diagnosticolider.pagamentos.asaas;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Base64;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * O Asaas (app.pagamentos.asaas). Basta a chave: ela diz se é a do ambiente de testes ou a de verdade, e é dela que sai a senha dos avisos.
 *
 * @param chave a chave de API: "$aact_prod_…" ou, no ambiente de testes, "$aact_hmlg_…"
 * @param api outro endereço para a API, só nos testes automáticos (nulo: o do ambiente da chave)
 */
@ConfigurationProperties("app.pagamentos.asaas")
public record AsaasProperties(String chave, String api) {

	private static final String DE_VERDADE = "$aact_prod_";

	private static final String DE_TESTES = "$aact_hmlg_";

	public AsaasProperties {
		chave = chave == null || chave.isBlank() ? null : chave.strip();
	}

	/** Uma chave cortada ao copiar só apareceria no primeiro pagamento: melhor parar já, sem mostrar a chave. */
	void conferir() {
		if (chave == null || !chave.startsWith(DE_VERDADE) && !chave.startsWith(DE_TESTES)) {
			throw new IllegalStateException("A chave do Asaas (ASAAS_CHAVE) não está inteira: ela começa com " + DE_VERDADE + " ou, no ambiente de testes, com "
					+ DE_TESTES);
		}
	}

	/** É a do ambiente de testes (sandbox): nenhum dinheiro muda de mão. */
	boolean deTeste() {
		return chave.startsWith(DE_TESTES);
	}

	String endereco() {
		return api != null ? api : deTeste() ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
	}

	/**
	 * Com o que ele assina os avisos. Sai da chave: assim o servidor guarda um segredo só, e trocar a chave troca os dois. Ele recusa uma senha com
	 * cinco letras iguais seguidas, que entre 64 letras quase nunca aparecem.
	 */
	String senhaDosAvisos() {
		try {
			Mac conta = Mac.getInstance("HmacSHA256");
			conta.init(new SecretKeySpec(chave.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
			return Base64.getUrlEncoder().withoutPadding().encodeToString(conta.doFinal("avisos".getBytes(StandardCharsets.UTF_8)));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	/** A chave nunca vai para um registro. */
	@Override
	public String toString() {
		return "AsaasProperties[chave=" + (chave == null ? "não há" : "guardada") + "]";
	}

}
