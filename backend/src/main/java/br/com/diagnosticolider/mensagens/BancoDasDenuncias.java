package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * A cópia das mensagens denunciadas (V57): só o que a pessoa marcou ao denunciar, cifrado e congelado (editar ou apagar a original
 * não muda a prova), e quem da equipe abriu.
 */
@Repository
class BancoDasDenuncias {

	/** autorId nulo: quem escreveu excluiu a conta. */
	record Copia(long id, long denunciaId, Long denunciadaPor, long conversaId, long seq, boolean doDenunciado, byte[] texto,
			Instant escritaEm) {
	}

	private final JdbcClient banco;

	BancoDasDenuncias(JdbcClient banco) {
		this.banco = banco;
	}

	/** Uma mensagem entra uma vez só em cada denúncia. */
	void copiar(long denuncia, long denunciadaPor, long conversa, long seq, boolean doDenunciado, byte[] texto, Instant escritaEm) {
		banco.sql("""
				insert into mensagem_denunciada (denuncia_id, denunciada_por, conversa_id, seq, do_denunciado, texto, escrita_em)
				values (:d, :por, :c, :seq, :dele, :texto, :escrita) on conflict (denuncia_id, conversa_id, seq) do nothing
				""")
			.param("d", denuncia)
			.param("por", denunciadaPor)
			.param("c", conversa)
			.param("seq", seq)
			.param("dele", doDenunciado)
			.param("texto", texto)
			.param("escrita", Colunas.data(escritaEm))
			.update();
	}

	/** As cópias de uma denúncia, por conversa e na ordem em que foram escritas. */
	List<Copia> copias(long denuncia) {
		return banco.sql("select * from mensagem_denunciada where denuncia_id = :d order by conversa_id, seq")
			.param("d", denuncia)
			.query((rs, n) -> new Copia(rs.getLong("id"), rs.getLong("denuncia_id"), Colunas.longo(rs, "denunciada_por"),
					rs.getLong("conversa_id"), rs.getLong("seq"), rs.getBoolean("do_denunciado"), rs.getBytes("texto"),
					Colunas.instante(rs, "escrita_em")))
			.list();
	}

	/** Alguém da equipe abriu as mensagens: fica registrado, sempre. */
	void leu(long denuncia, Long usuarioId, String usuario, Instant agora) {
		banco.sql("insert into mensagem_denuncia_leitura (denuncia_id, usuario_id, usuario, lida_em) values (:d, cast(:id as bigint), :nome, :agora)")
			.param("d", denuncia)
			.param("id", usuarioId)
			.param("nome", usuario)
			.param("agora", Colunas.data(agora))
			.update();
	}

	/** As cópias saem depois de um tempo da decisão: a denúncia fica, sem o texto. As de um motivo grave confirmado esperam mais. */
	int limparCopias(Instant decididasAte, Instant gravesDecididasAte, List<String> graves) {
		return banco.sql("""
				delete from mensagem_denunciada m using comunidade_denuncia d
				 where d.id = m.denuncia_id and d.situacao <> 'ABERTA'
				   and d.decidida_em <= case when d.situacao = 'REMOVIDO' and d.motivo in (:graves)
				                             then cast(:gravesAte as timestamptz) else cast(:ate as timestamptz) end
				""")
			.param("graves", graves)
			.param("gravesAte", Colunas.data(gravesDecididasAte))
			.param("ate", Colunas.data(decididasAte))
			.update();
	}

}
