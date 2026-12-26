package br.com.diagnosticolider.mensagens;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

/** Das linhas do banco para os registros deste pacote (e as datas de volta). As consultas usam estes nomes de colunas. */
final class Colunas {

	static final String CONVERSA = """
			c.id as c_id, c.conta_a, c.conta_b, c.iniciada_por, c.situacao as c_situacao, c.tema, c.post_id, c.ultima_seq, c.versao as c_versao,
			c.recarregar_desde, c.criada_em as c_criada_em, c.respondida_em, c.pedido_apagado_em, c.ultima_em, c.saiu_conta""";

	static final String LADO = """
			p.conversa_id as p_conversa, p.conta_id as p_conta, p.outro_codigo, p.lida_ate, p.limpa_ate, p.nao_lida, p.novidade, p.silenciada,
			p.fixada_em, p.arquivada, p.rascunho""";

	static final String MENSAGEM = """
			m.conversa_id, m.seq, m.chave, m.autor_id, m.tipo, m.texto, m.responde_seq, m.conteudo, m.aula, m.segundos, m.ligada_a, m.criada_em,
			m.editada_em, m.apagada_em, m.guardada_ate, m.so_autor, m.versao""";

	static final String COMBINADO = """
			k.id as k_id, k.conversa_id as k_conversa, k.seq as k_seq, k.autor_id as k_autor, k.dia, k.fuso, k.situacao as k_situacao, k.junto_em,
			k.remarcado, k.respondido_em, k.perguntar_em, k.perguntado_em, k.lembrado_em, k.criado_em as k_criado_em""";

	private Colunas() {
	}

	static Conversa conversa(ResultSet rs) throws SQLException {
		return new Conversa(rs.getLong("c_id"), longo(rs, "conta_a"), longo(rs, "conta_b"), longo(rs, "iniciada_por"),
				Conversa.Situacao.valueOf(rs.getString("c_situacao")), rs.getString("tema"), longo(rs, "post_id"), rs.getLong("ultima_seq"),
				rs.getLong("c_versao"), rs.getLong("recarregar_desde"), instante(rs, "c_criada_em"), instante(rs, "respondida_em"),
				instante(rs, "pedido_apagado_em"), instante(rs, "ultima_em"), longo(rs, "saiu_conta"));
	}

	static Lado lado(ResultSet rs) throws SQLException {
		return new Lado(rs.getLong("p_conversa"), rs.getLong("p_conta"), rs.getString("outro_codigo"), rs.getLong("lida_ate"),
				rs.getLong("limpa_ate"), rs.getBoolean("nao_lida"), rs.getString("novidade"), rs.getBoolean("silenciada"),
				instante(rs, "fixada_em"), rs.getBoolean("arquivada"), rs.getBytes("rascunho"));
	}

	static Guardada mensagem(ResultSet rs) throws SQLException {
		return new Guardada(rs.getLong("conversa_id"), rs.getLong("seq"), rs.getObject("chave", UUID.class), longo(rs, "autor_id"),
				Guardada.Tipo.valueOf(rs.getString("tipo")), rs.getBytes("texto"), longo(rs, "responde_seq"), rs.getString("conteudo"),
				rs.getString("aula"), (Integer) rs.getObject("segundos"), longo(rs, "ligada_a"), instante(rs, "criada_em"),
				instante(rs, "editada_em"), instante(rs, "apagada_em"), instante(rs, "guardada_ate"), rs.getBoolean("so_autor"),
				rs.getLong("versao"));
	}

	static Combinado combinado(ResultSet rs) throws SQLException {
		return new Combinado(rs.getLong("k_id"), rs.getLong("k_conversa"), rs.getLong("k_seq"), rs.getLong("k_autor"),
				rs.getObject("dia", LocalDate.class), rs.getString("fuso"), Combinado.Situacao.valueOf(rs.getString("k_situacao")),
				instante(rs, "junto_em"), rs.getInt("remarcado"), instante(rs, "respondido_em"), instante(rs, "perguntar_em"),
				instante(rs, "perguntado_em"), instante(rs, "lembrado_em"), instante(rs, "k_criado_em"));
	}

	static Ajuste ajuste(ResultSet rs) throws SQLException {
		return new Ajuste((Boolean) rs.getObject("ligadas"), rs.getBoolean("mostrar_leitura"), rs.getBoolean("texto_no_aviso"),
				rs.getBoolean("por_email"), instante(rs, "contida_em"), instante(rs, "suspensa_ate"));
	}

	static OffsetDateTime data(Instant quando) {
		return quando == null ? null : quando.atOffset(ZoneOffset.UTC);
	}

	static Instant instante(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime valor = rs.getObject(coluna, OffsetDateTime.class);
		return valor == null ? null : valor.toInstant();
	}

	static Long longo(ResultSet rs, String coluna) throws SQLException {
		long valor = rs.getLong(coluna);
		return rs.wasNull() ? null : valor;
	}

}
