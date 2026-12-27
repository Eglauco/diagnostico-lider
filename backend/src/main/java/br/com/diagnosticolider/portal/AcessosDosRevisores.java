package br.com.diagnosticolider.portal;

import java.sql.Types;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * O acesso da conta de demonstração com que os revisores da App Store e do Google Play entram (V64). Ele fica fora da conta porque a
 * exclusão é de verdade: a conta sai com tudo, e minutos depois o pacote revisores a refaz, com o mesmo e-mail e a mesma senha. O endereço
 * não tem caixa, então o código que confirma a exclusão é um combinado com eles, e nenhum e-mail sai para lá.
 */
@Component
public class AcessosDosRevisores {

	/**
	 * Quanto a conta excluída demora para voltar. Dá tempo de o revisor tentar entrar e ver que ela saiu mesmo, e não deixa esperando quem
	 * revisa na outra loja, com o mesmo login.
	 */
	static final Duration VOLTA_EM = Duration.ofMinutes(5);

	/** O código combinado (6 números). */
	record Acesso(String email, String codigo) {
	}

	private final JdbcClient banco;

	AcessosDosRevisores(JdbcClient banco) {
		this.banco = banco;
	}

	/** O e-mail já vem normalizado. */
	Optional<Acesso> doEmail(String email) {
		return banco.sql("select email, codigo from conta_dos_revisores where email = :email")
			.param("email", email)
			.query((rs, n) -> new Acesso(rs.getString("email"), rs.getString("codigo")))
			.optional();
	}

	/** O revisor excluiu a conta: ela volta daqui a pouco. */
	void excluiu(String email, Instant agora) {
		banco.sql("update conta_dos_revisores set conta_id = null, refazer_em = :volta where email = :email")
			.param("volta", agora.plus(VOLTA_EM).atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("email", email)
			.update();
	}

}
