package br.com.diagnosticolider.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("app")
public record AppProperties(String urlPublica, Pdf pdf, Email email, AcessoInicial acessoInicial,
		Armazenamento armazenamento) {

	/**
	 * Todos os arquivos: o bucket S3 do Railway, dentro da pasta do ambiente ("desenvolvimento" ou "producao").
	 * Obrigatório: sem ele a aplicação não sobe.
	 */
	public record Armazenamento(String prefixo, String endpoint, String bucket, String regiao, String chave,
			String segredo, boolean estiloCaminho) {

		public boolean s3() {
			return preenchido(endpoint) && preenchido(bucket) && preenchido(chave) && preenchido(segredo);
		}

		private static boolean preenchido(String valor) {
			return valor != null && !valor.isBlank();
		}

	}

	public record Pdf(MotorPdf motor, String gotenbergUrl, String chromePath) {
	}

	/** Primeiro usuário do painel, criado na subida só se ainda não houver nenhum. */
	public record AcessoInicial(String nome, String email, String senha) {

		public boolean definido() {
			return email != null && !email.isBlank() && senha != null && !senha.isBlank();
		}

	}

	/** desviarPara: só em desenvolvimento, todo e-mail vai para este endereço (vazio: para quem é). */
	public record Email(ProvedorEmail provedor, String remetente, String responderPara, String resendApiKey,
			String resendWebhookSecret, String desviarPara) {

		/** Só o endereço do remetente, sem o nome: a caixa que a equipe lê. */
		public String contato() {
			return remetente.replaceAll("^.*<|>.*$", "").strip();
		}

	}

	public enum MotorPdf {
		CHROME, GOTENBERG
	}

	public enum ProvedorEmail {
		LOG, RESEND
	}

}
