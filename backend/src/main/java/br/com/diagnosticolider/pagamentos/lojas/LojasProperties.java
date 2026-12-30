package br.com.diagnosticolider.pagamentos.lojas;

import java.util.Optional;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import br.com.diagnosticolider.pagamentos.Periodo;

/**
 * A venda dentro do app (app.pagamentos.lojas). Sem as chaves de uma loja, o app não vende por ela, e o resto funciona do mesmo jeito.
 *
 * @param pacote o do app, igual nas duas lojas
 * @param produtoMensal o código da assinatura mensal, igual nas duas lojas
 * @param chaveDosAvisos vai no endereço que as lojas chamam ({@code ?chave=}): sem ela, um aviso é recusado
 */
@ConfigurationProperties("app.pagamentos.lojas")
public record LojasProperties(@DefaultValue("br.com.liderancaadulta.app") String pacote, @DefaultValue("premium_mensal") String produtoMensal,
		@DefaultValue("premium_anual") String produtoAnual, String chaveDosAvisos, @DefaultValue Apple apple, @DefaultValue Google google) {

	/**
	 * A chave "Compra no app" do App Store Connect.
	 *
	 * @param emissor o "Issuer ID"
	 * @param chaveId o "Key ID"
	 * @param chave o texto do arquivo .p8
	 * @param testes onde ficam as compras do TestFlight e dos revisores da Apple
	 */
	public record Apple(String emissor, String chaveId, String chave, @DefaultValue("https://api.storekit.apple.com") String producao,
			@DefaultValue("https://api.storekit-sandbox.apple.com") String testes) {
	}

	/** @param conta o texto do arquivo JSON da conta de serviço, com acesso aos pedidos e às assinaturas no Play Console */
	public record Google(String conta, @DefaultValue("https://androidpublisher.googleapis.com") String api,
			@DefaultValue("https://oauth2.googleapis.com/token") String entrada) {
	}

	public String produto(Periodo periodo) {
		return periodo == Periodo.ANUAL ? produtoAnual : produtoMensal;
	}

	/** O período de um produto da loja (vazio: não é uma assinatura daqui). */
	public Optional<Periodo> periodo(String produto) {
		return produtoMensal.equals(produto) ? Optional.of(Periodo.MENSAL) : produtoAnual.equals(produto) ? Optional.of(Periodo.ANUAL) : Optional.empty();
	}

}
