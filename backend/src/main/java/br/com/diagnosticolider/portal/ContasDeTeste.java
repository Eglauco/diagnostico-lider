package br.com.diagnosticolider.portal;

import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.notificacao.QuemNaoRecebe;

/**
 * Quem é conta de teste (V64): a dos revisores das lojas e as dos líderes da demonstração. O que elas fazem fica em separado dos líderes de
 * verdade, na comunidade, no ranking, na Loja e nos números do painel, e nenhum e-mail sai para elas.
 */
@Component
public class ContasDeTeste implements QuemNaoRecebe {

	/** O domínio reservado da demonstração: ninguém de verdade tem, então vale também para quem ainda não criou a conta. */
	static final String DA_DEMONSTRACAO = ".example";

	private final JdbcClient banco;

	ContasDeTeste(JdbcClient banco) {
		this.banco = banco;
	}

	/** Destes e-mails, os de teste, em minúsculas. */
	public Set<String> dosEmails(Collection<String> emails) {
		List<String> todos = emails.stream().filter(Objects::nonNull).map(e -> e.strip().toLowerCase(Locale.ROOT)).distinct().toList();
		if (todos.isEmpty()) {
			return Set.of();
		}
		Set<String> deTeste = new HashSet<>(todos.stream().filter(e -> e.endsWith(DA_DEMONSTRACAO)).toList());
		// O e-mail dos revisores vale mesmo enquanto a conta deles não volta.
		deTeste.addAll(banco.sql("""
				select email from portal_conta where teste and email in (:emails)
				union
				select email from conta_dos_revisores where email in (:emails)
				""")
			.param("emails", todos)
			.query(String.class)
			.list());
		return deTeste;
	}

	@Override
	public boolean naoRecebe(String email) {
		return !dosEmails(List.of(email)).isEmpty();
	}

}
