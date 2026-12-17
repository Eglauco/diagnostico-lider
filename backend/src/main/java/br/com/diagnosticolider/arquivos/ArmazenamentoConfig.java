package br.com.diagnosticolider.arquivos;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import br.com.diagnosticolider.config.AppProperties;

@Configuration
class ArmazenamentoConfig {

	private static final Logger log = LoggerFactory.getLogger(ArmazenamentoConfig.class);

	/**
	 * Todo arquivo fica no bucket S3 (regra do projeto): sem as credenciais, a aplicação não sobe, em vez de
	 * gravar no disco do servidor, que some a cada deploy.
	 */
	@Bean
	Armazenamento armazenamento(AppProperties props) {
		var config = props.armazenamento();
		if (!config.s3()) {
			throw new IllegalStateException("Faltam as variáveis da S3 (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID e "
					+ "S3_SECRET_ACCESS_KEY): todo arquivo da plataforma fica no bucket, nunca no disco nem no banco.");
		}
		return new S3Armazenamento(config);
	}

	/** Prepara o armazenamento na subida. Se o bucket não responder, avisa e segue no ar. */
	@Bean
	ApplicationRunner prepararArmazenamento(Armazenamento armazenamento) {
		return args -> {
			try {
				armazenamento.preparar();
				log.info("Arquivos em: {}", armazenamento.descricao());
			}
			catch (RuntimeException e) {
				log.warn("Não foi possível preparar o armazenamento ({}): {}", armazenamento.descricao(), e.getMessage());
			}
		};
	}

}
