package br.com.diagnosticolider.revisores;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** A conta dos revisores no banco (conta_dos_revisores, V64) e o que o painel conta dela. */
@Repository
class BancoDosRevisores {

	/** Uma vez de cada vez: o painel e o agendador não montam a demonstração ao mesmo tempo. */
	private static final long TRAVA = 640_002_026L;

	/** A tabela aceita três papéis; desde 26/12/2026 existe só este, com tudo dentro. */
	private static final String PAPEL = "PRINCIPAL";

	/** A conta guardada. contaId: nulo depois que o revisor a exclui. ultimoAcesso: da conta de agora. */
	record Guardada(String email, String nome, String hash, String codigo, Long contaId, Instant refazerEm, Instant feitaEm,
			Instant ultimoAcesso) {
	}

	/** O que a conta tem. pontos: os do ranking do mês. esperando: as perguntas das aulas no ar que ela pode responder como mentor. */
	record Numeros(int certificados, int pontos, int noMural, int perguntas, int conversas, int esperando) {
	}

	private final JdbcClient banco;

	BancoDosRevisores(JdbcClient banco) {
		this.banco = banco;
	}

	void travar() {
		banco.sql("select pg_advisory_xact_lock(:trava)").param("trava", TRAVA).query((rs, n) -> 0).list();
	}

	/** Vazio: a equipe ainda não a criou. */
	Optional<Guardada> guardada() {
		return banco.sql("""
				select r.email, r.nome, r.senha_hash, r.codigo, r.conta_id, r.refazer_em, r.feita_em, c.ultimo_acesso
				  from conta_dos_revisores r left join portal_conta c on c.id = r.conta_id
				 where r.papel = :papel
				""")
			.param("papel", PAPEL)
			.query((rs, n) -> new Guardada(rs.getString("email"), rs.getString("nome"), rs.getString("senha_hash"), rs.getString("codigo"),
					rs.getObject("conta_id", Long.class), instante(rs, "refazer_em"), instante(rs, "feita_em"), instante(rs, "ultimo_acesso")))
			.optional();
	}

	void inserir(String email, String nome, String hash, String codigo) {
		banco.sql("insert into conta_dos_revisores (papel, email, nome, senha_hash, codigo) values (:papel, :email, :nome, :hash, :codigo)")
			.param("papel", PAPEL)
			.param("email", email)
			.param("nome", nome)
			.param("hash", hash)
			.param("codigo", codigo)
			.update();
	}

	void feita(long conta, Instant agora) {
		banco.sql("update conta_dos_revisores set conta_id = :conta, refazer_em = null, feita_em = :agora where papel = :papel")
			.param("conta", conta)
			.param("agora", data(agora), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("papel", PAPEL)
			.update();
	}

	void trocarSenha(String hash) {
		banco.sql("update conta_dos_revisores set senha_hash = :hash where papel = :papel").param("hash", hash).param("papel", PAPEL).update();
	}

	/** desde: o começo do mês, para os pontos do ranking. */
	Numeros numeros(long conta, Instant desde) {
		return banco.sql("""
				select (select count(*) from portal_certificado where conta_id = :conta) as certificados,
				       (select coalesce(sum(pontos), 0) from portal_ponto where conta_id = :conta and ganho_em >= :desde) as pontos,
				       (select count(*) from comunidade_post where autor_id = :conta and apagado_em is null)
				         + (select count(*) from comunidade_resposta where autor_id = :conta and apagado_em is null) as no_mural,
				       (select count(*) from comunidade_pergunta where conta_id = :conta and apagada_em is null) as perguntas,
				       (select count(*) from conversa_pessoa where conta_id = :conta) as conversas,
				       (select count(*) from comunidade_pergunta where comunidade = 'teste' and destino = 'MENTOR' and resposta_id is null
				           and apagada_em is null and oculta_em is null
				           and conteudo in (select slug from conteudo where estado = 'PUBLICADO')) as esperando
				""")
			.param("conta", conta)
			.param("desde", data(desde), Types.TIMESTAMP_WITH_TIMEZONE)
			.query((rs, n) -> new Numeros(rs.getInt("certificados"), rs.getInt("pontos"), rs.getInt("no_mural"), rs.getInt("perguntas"),
					rs.getInt("conversas"), rs.getInt("esperando")))
			.single();
	}

	private static OffsetDateTime data(Instant quando) {
		return quando.atOffset(ZoneOffset.UTC);
	}

	private static Instant instante(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime valor = rs.getObject(coluna, OffsetDateTime.class);
		return valor == null ? null : valor.toInstant();
	}

}
