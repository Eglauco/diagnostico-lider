package br.com.diagnosticolider.portal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * As contas que a equipe suspendeu por descumprirem as regras da comunidade (V64). A pessoa sai de todos os aparelhos e não entra mais; os
 * dados dela ficam, e desfazer devolve tudo. Ela ainda pode excluir a conta em /excluir-conta. O que ela publicou é com o pacote
 * comunidade, que chama esta classe na mesma transação.
 */
@Component
public class ContasSuspensas {

	/** motivo: o id da regra descumprida; explicacao: o que a pessoa fez; por: quem da equipe decidiu. */
	public record Suspensa(long id, long contaId, String nome, String email, String motivo, String explicacao, Instant em, String por,
			boolean teste) {
	}

	/** Quem a equipe quer suspender, e o que impede. */
	private record Conta(boolean ativa, boolean equipe, boolean revisor, boolean mentor) {
	}

	private static final String SUSPENSA = """
			select s.id, s.conta_id, c.nome, c.email, s.motivo, s.explicacao, s.suspensa_em, s.suspensa_por, c.teste
			  from conta_suspensa s join portal_conta c on c.id = s.conta_id
			""";

	private final JdbcClient banco;

	ContasSuspensas(JdbcClient banco) {
		this.banco = banco;
	}

	/** Suspende uma conta e encerra os acessos dela. usuarioId e por: quem da equipe decidiu. */
	public Suspensa suspender(long contaId, String motivo, String explicacao, Long usuarioId, String por, Instant agora) {
		Conta conta = banco.sql("""
				select c.ativa,
				       exists (select 1 from usuario u where lower(u.email) = lower(c.email) and u.ativo) as equipe,
				       exists (select 1 from conta_dos_revisores r where r.email = lower(c.email)) as revisor,
				       exists (select 1 from mentor_acesso a where lower(a.email) = lower(c.email) and a.ativo) as mentor
				  from portal_conta c where c.id = :conta for update of c
				""")
			.param("conta", contaId)
			.query((rs, n) -> new Conta(rs.getBoolean("ativa"), rs.getBoolean("equipe"), rs.getBoolean("revisor"), rs.getBoolean("mentor")))
			.optional()
			.orElseThrow(() -> new NaoEncontradoException("Esta conta não existe mais."));
		if (!conta.ativa()) {
			throw RegraNegocioException.conflito("Esta conta já está suspensa. Atualize a lista.");
		}
		if (conta.revisor()) {
			throw new RegraNegocioException("Esta conta é dos revisores das lojas: ela precisa continuar entrando.");
		}
		if (conta.equipe()) {
			throw new RegraNegocioException("Esta pessoa é da equipe. Para tirar o acesso dela, use Usuários.");
		}
		if (conta.mentor()) {
			throw new RegraNegocioException("Esta pessoa é um mentor. Desative o acesso em Conteúdos, Mentores, antes de suspender a conta.");
		}
		OffsetDateTime quando = agora.atOffset(ZoneOffset.UTC);
		banco.sql("update portal_conta set ativa = false where id = :conta").param("conta", contaId).update();
		banco.sql("update portal_acesso set encerrado_em = :agora where conta_id = :conta and encerrado_em is null")
			.param("agora", quando, Types.TIMESTAMP_WITH_TIMEZONE)
			.param("conta", contaId)
			.update();
		long id = banco.sql("""
				insert into conta_suspensa (conta_id, motivo, explicacao, suspensa_em, suspensa_por_id, suspensa_por)
				values (:conta, :motivo, :explicacao, :agora, :usuario, :por)
				returning id
				""")
			.param("conta", contaId)
			.param("motivo", motivo)
			.param("explicacao", explicacao)
			.param("agora", quando, Types.TIMESTAMP_WITH_TIMEZONE)
			.param("usuario", usuarioId, Types.BIGINT)
			.param("por", por)
			.query(Long.class)
			.single();
		return daSuspensao(id);
	}

	/** Desfaz uma suspensão que ainda vale: a pessoa volta a entrar com a mesma senha. */
	public Suspensa desfazer(long id, String por, Instant agora) {
		int desfeitas = banco.sql("update conta_suspensa set desfeita_em = :agora, desfeita_por = :por where id = :id and desfeita_em is null")
			.param("agora", agora.atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("por", por)
			.param("id", id)
			.update();
		if (desfeitas == 0) {
			throw RegraNegocioException.conflito("Esta suspensão já foi desfeita. Atualize a lista.");
		}
		Suspensa s = daSuspensao(id);
		banco.sql("update portal_conta set ativa = true where id = :conta").param("conta", s.contaId()).update();
		return s;
	}

	/** As suspensões que valem hoje, a mais recente primeiro. */
	public List<Suspensa> valendo() {
		return banco.sql(SUSPENSA + " where s.desfeita_em is null order by s.suspensa_em desc, s.id desc").query(ContasSuspensas::ler).list();
	}

	/** Destas contas, as suspensas. */
	public Set<Long> suspensas(Collection<Long> contas) {
		List<Long> ids = contas.stream().filter(Objects::nonNull).distinct().toList();
		return ids.isEmpty() ? Set.of()
				: new HashSet<>(banco.sql("select id from portal_conta where id in (:contas) and not ativa")
					.param("contas", ids)
					.query(Long.class)
					.list());
	}

	private Suspensa daSuspensao(long id) {
		return banco.sql(SUSPENSA + " where s.id = :id").param("id", id).query(ContasSuspensas::ler).single();
	}

	private static Suspensa ler(ResultSet rs, int linha) throws SQLException {
		return new Suspensa(rs.getLong("id"), rs.getLong("conta_id"), rs.getString("nome"), rs.getString("email"), rs.getString("motivo"),
				rs.getString("explicacao"), rs.getObject("suspensa_em", OffsetDateTime.class).toInstant(), rs.getString("suspensa_por"),
				rs.getBoolean("teste"));
	}

}
