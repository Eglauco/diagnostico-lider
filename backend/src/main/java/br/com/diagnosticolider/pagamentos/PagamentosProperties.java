package br.com.diagnosticolider.pagamentos;

import java.util.Locale;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Quem cobra (app.pagamentos). provedor: o {@link ProvedorDePagamentos#codigo} de quem vende as assinaturas novas; vazio, ninguém vende, e o
 * resto (os exclusivos, as cortesias, o painel) funciona do mesmo jeito.
 */
@ConfigurationProperties("app.pagamentos")
public record PagamentosProperties(String provedor) {

	public PagamentosProperties {
		provedor = provedor == null || provedor.isBlank() ? null : provedor.strip().toLowerCase(Locale.ROOT);
	}

}
