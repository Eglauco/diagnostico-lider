package br.com.diagnosticolider.comunidade;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasPorEmail;

/**
 * Quem da equipe do painel recebe por e-mail as perguntas que esperam a equipe (V56). Cada um liga para si em Comunidade,
 * Perguntas das aulas; começa desligado para todos.
 */
@Component
@Transactional
class PerguntasPorEmailDaEquipe {

	/** emailAte: até quando as perguntas já foram em algum e-mail; emailEm: quando saiu o último (nulo: nenhum). */
	record Destinatario(long id, String nome, String email, Instant emailAte, Instant emailEm) {
	}

	private final JdbcClient banco;

	PerguntasPorEmailDaEquipe(JdbcClient banco) {
		this.banco = banco;
	}

	@Transactional(readOnly = true)
	public PerguntasPorEmail situacao(Long usuario) {
		boolean ligado = usuario != null && banco.sql("select count(*) from usuario where id = :id and perguntas_por_email")
			.param("id", usuario)
			.query(Long.class)
			.single() > 0;
		return new PerguntasPorEmail(ligado, ligado || !destinatarios().isEmpty());
	}

	/** Ligar vale para as perguntas de agora em diante. */
	public void ligar(Long usuario, boolean ligado, Instant agora) {
		banco.sql("""
				update usuario set perguntas_por_email = :ligado, perguntas_email_ate = :agora
				 where id = :id and perguntas_por_email <> :ligado
				""").param("ligado", ligado).param("agora", agora.atOffset(ZoneOffset.UTC)).param("id", usuario).update();
	}

	@Transactional(readOnly = true)
	public List<Destinatario> destinatarios() {
		return banco.sql("""
				select id, nome, email, perguntas_email_ate, perguntas_email_em from usuario
				 where ativo and perguntas_por_email and perguntas_email_ate is not null order by id
				""")
			.query((rs, n) -> new Destinatario(rs.getLong("id"), rs.getString("nome"), rs.getString("email"),
					instante(rs, "perguntas_email_ate"), instante(rs, "perguntas_email_em")))
			.list();
	}

	/** Reserva o e-mail até uma hora. Falso: outra rodada já mandou. */
	public boolean reservar(Destinatario d, Instant ate, Instant agora) {
		return banco.sql("""
				update usuario set perguntas_email_ate = :ate, perguntas_email_em = :agora
				 where id = :id and perguntas_por_email and perguntas_email_ate = :de
				""")
			.param("ate", ate.atOffset(ZoneOffset.UTC))
			.param("agora", agora.atOffset(ZoneOffset.UTC))
			.param("id", d.id())
			.param("de", d.emailAte().atOffset(ZoneOffset.UTC))
			.update() == 1;
	}

	private static Instant instante(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime valor = rs.getObject(coluna, OffsetDateTime.class);
		return valor == null ? null : valor.toInstant();
	}

}
