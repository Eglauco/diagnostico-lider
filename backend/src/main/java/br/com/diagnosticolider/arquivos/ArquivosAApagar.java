package br.com.diagnosticolider.arquivos;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

/**
 * Apaga da S3 os arquivos que uma migração deixou de usar (a tabela arquivo_a_apagar; a primeira foi a V51, com as
 * imagens do topo da página do RH). A migração não fala com o bucket, então ela só anota o caminho e o servidor apaga
 * na subida, sem segurar a subida. Um arquivo que falhar fica anotado e tenta de novo na próxima subida; apagar um
 * que já não existe não dá erro na S3.
 */
@Component
class ArquivosAApagar {

	private static final Logger log = LoggerFactory.getLogger(ArquivosAApagar.class);

	private final JdbcClient banco;

	private final Armazenamento armazenamento;

	ArquivosAApagar(JdbcClient banco, Armazenamento armazenamento) {
		this.banco = banco;
		this.armazenamento = armazenamento;
	}

	@Async
	@EventListener(ApplicationReadyEvent.class)
	public void aoSubir() {
		apagarOsAnotados();
	}

	/** Devolve quantos saíram do bucket. */
	synchronized int apagarOsAnotados() {
		List<String> caminhos = banco.sql("select caminho from arquivo_a_apagar order by criado_em, caminho")
			.query(String.class)
			.list();
		int apagados = 0;
		for (String caminho : caminhos) {
			try {
				armazenamento.apagar(caminho);
				banco.sql("delete from arquivo_a_apagar where caminho = :caminho").param("caminho", caminho).update();
				apagados++;
			}
			catch (RuntimeException e) {
				log.warn("O arquivo {} não saiu da S3 e tenta de novo na próxima subida: {}", caminho, e.getMessage());
			}
		}
		if (apagados > 0) {
			log.info("Arquivos que o banco deixou de usar apagados da S3: {}", apagados);
		}
		return apagados;
	}

}
