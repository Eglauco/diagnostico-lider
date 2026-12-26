package br.com.diagnosticolider.portal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Quem é mentor no portal (V56): o papel sai do e-mail da conta a cada chamada, como o da equipe. Também diz para quem vão
 * os avisos das perguntas e guarda até onde o e-mail já avisou.
 */
@Component
@Transactional
public class MentoresDoPortal {

	/** O papel de mentor de quem está conectado: o cadastro dele no catálogo e o nome público. */
	public record ComoMentor(long id, String nome) {
	}

	/**
	 * Um mentor com o acesso ativo. contaId: a conta dele no portal (nula: ainda não entrou); emailAte: até quando as
	 * perguntas já foram em algum e-mail; emailEm: quando saiu o último. teste: é o mentor de demonstração (V64), que responde só
	 * as contas de teste.
	 */
	public record ComAcesso(long acessoId, long mentorId, String nome, String email, Long contaId, AvisoPorEmail avisoPorEmail,
			Instant emailAte, Instant emailEm, boolean teste) {
	}

	private final JdbcClient banco;

	MentoresDoPortal(JdbcClient banco) {
		this.banco = banco;
	}

	/** O mentor deste e-mail (já em minúsculas), se o acesso está ativo. */
	@Transactional(readOnly = true)
	public Optional<ComoMentor> doEmail(String email) {
		return banco.sql("""
				select m.id, m.nome from mentor_acesso a join conteudo_mentor m on m.id = a.mentor_id
				 where a.email = :email and a.ativo
				""").param("email", email).query((rs, n) -> new ComoMentor(rs.getLong("id"), rs.getString("nome"))).optional();
	}

	/** Todos os mentores com o acesso ativo, com ou sem conta ainda. */
	@Transactional(readOnly = true)
	public List<ComAcesso> comAcesso() {
		return banco.sql("""
				select a.id, a.mentor_id, m.nome, a.email, c.id as conta_id, a.aviso_por_email, a.email_ate, a.email_em, m.teste
				  from mentor_acesso a
				  join conteudo_mentor m on m.id = a.mentor_id
				  left join portal_conta c on c.email = a.email and c.ativa
				 where a.ativo
				 order by a.id
				""")
			.query((rs, n) -> new ComAcesso(rs.getLong("id"), rs.getLong("mentor_id"), rs.getString("nome"), rs.getString("email"),
					rs.getObject("conta_id", Long.class), AvisoPorEmail.valueOf(rs.getString("aviso_por_email")),
					instante(rs, "email_ate"), instante(rs, "email_em"), rs.getBoolean("teste")))
			.list();
	}

	@Transactional(readOnly = true)
	public AvisoPorEmail avisoPorEmail(long mentorId) {
		return banco.sql("select aviso_por_email from mentor_acesso where mentor_id = :mentor")
			.param("mentor", mentorId)
			.query(String.class)
			.optional()
			.map(AvisoPorEmail::valueOf)
			.orElse(AvisoPorEmail.DESLIGADO);
	}

	/** O mentor escolheu como quer os e-mails. Religar não manda as perguntas de quando estava desligado. */
	public void avisarPorEmail(long mentorId, AvisoPorEmail como, Instant agora) {
		banco.sql("""
				update mentor_acesso
				   set email_ate = case when aviso_por_email = 'DESLIGADO' and :como <> 'DESLIGADO' then :agora else email_ate end,
				       aviso_por_email = :como
				 where mentor_id = :mentor
				""").param("como", como.name()).param("agora", data(agora)).param("mentor", mentorId).update();
	}

	/**
	 * Reserva o e-mail das perguntas até uma hora. Falso: outra rodada já mandou (duas instâncias do servidor ao mesmo
	 * tempo não mandam dois).
	 */
	public boolean reservarEmail(ComAcesso a, Instant ate, Instant agora) {
		return banco.sql("""
				update mentor_acesso set email_ate = :ate, email_em = :agora
				 where id = :id and ativo and email_ate = :de
				""")
			.param("ate", data(ate))
			.param("agora", data(agora))
			.param("id", a.acessoId())
			.param("de", data(a.emailAte()))
			.update() == 1;
	}

	private static OffsetDateTime data(Instant quando) {
		return quando.atOffset(ZoneOffset.UTC);
	}

	private static Instant instante(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime valor = rs.getObject(coluna, OffsetDateTime.class);
		return valor == null ? null : valor.toInstant();
	}

}
