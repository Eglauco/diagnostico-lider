package br.com.diagnosticolider.arquivos;

import java.util.Collection;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Apaga da S3 os arquivos que o banco deixou de usar (a tabela arquivo_a_apagar). Quem deixa de usar um arquivo só anota
 * o caminho, na mesma transação: uma migração, que não fala com o bucket (a primeira foi a V51, com as imagens do topo
 * da página do RH), ou uma conta que sai com as imagens que mandou. O servidor apaga logo depois. Um que falhar
 * fica anotado e tenta de novo toda noite e na próxima subida; apagar um que já não existe não dá erro na S3.
 */
@Component
public class ArquivosAApagar {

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

	/** Dentro da transação que deixa de usar os arquivos: se ela não confirmar, nada sai do bucket. */
	public void anotar(Collection<String> caminhos, String motivo) {
		if (caminhos.isEmpty()) {
			return;
		}
		caminhos.forEach(caminho -> banco.sql("insert into arquivo_a_apagar (caminho, motivo) values (:caminho, :motivo) on conflict do nothing")
			.param("caminho", caminho)
			.param("motivo", motivo)
			.update());
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				Thread.startVirtualThread(ArquivosAApagar.this::apagarOsAnotados);
			}
		});
	}

	@Scheduled(cron = "0 45 3 * * *", zone = "America/Sao_Paulo")
	void todaNoite() {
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
				log.warn("O arquivo {} não saiu da S3 e tenta de novo na próxima noite: {}", caminho, e.getMessage());
			}
		}
		if (apagados > 0) {
			log.info("Arquivos que o banco deixou de usar apagados da S3: {}", apagados);
		}
		return apagados;
	}

}
