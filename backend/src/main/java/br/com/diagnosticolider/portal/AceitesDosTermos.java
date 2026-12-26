package br.com.diagnosticolider.portal;

import java.sql.Types;
import java.time.Instant;
import java.time.ZoneOffset;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** O histórico de cada aceite dos Termos de uso (V64): quem, qual versão, quando e onde. Só acrescenta, e sai com a conta. */
@Component
class AceitesDosTermos {

	private final JdbcClient banco;

	AceitesDosTermos(JdbcClient banco) {
		this.banco = banco;
	}

	void anotar(long conta, String versao, boolean peloApp, Instant agora) {
		banco.sql("""
				insert into termo_aceite (conta_id, versao, aceito_em, onde) values (:conta, :versao, :agora, :onde)
				on conflict (conta_id, versao) do nothing
				""")
			.param("conta", conta)
			.param("versao", versao)
			.param("agora", agora.atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("onde", peloApp ? "APP" : "SITE")
			.update();
	}

}
