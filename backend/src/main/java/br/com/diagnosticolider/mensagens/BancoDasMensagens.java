package br.com.diagnosticolider.mensagens;

import java.sql.Types;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * As mensagens e as reações no banco (V57). O texto entra e sai cifrado: quem abre é a {@link CifraDasMensagens}, nunca uma
 * consulta.
 */
@Repository
class BancoDasMensagens {

	record Reacao(long seq, long contaId, String reacao) {
	}

	/** O que uma pessoa vê de uma conversa: depois da limpeza dela e sem o "Como foi?" que a outra guardou só para si. */
	private static final String QUE_EU_VEJO = " m.conversa_id = :c and m.seq > :limpa and (not m.so_autor or m.autor_id = :eu) ";

	private final JdbcClient banco;

	BancoDasMensagens(JdbcClient banco) {
		this.banco = banco;
	}

	Optional<Guardada> daChave(long autor, UUID chave) {
		return banco.sql("select " + Colunas.MENSAGEM + " from mensagem m where m.autor_id = :autor and m.chave = :chave")
			.param("autor", autor)
			.param("chave", chave)
			.query((rs, n) -> Colunas.mensagem(rs))
			.optional();
	}

	/** Uma mensagem que esta pessoa vê. */
	Optional<Guardada> uma(long conversa, long seq, long eu, long limpaAte) {
		return banco.sql("select " + Colunas.MENSAGEM + " from mensagem m where" + QUE_EU_VEJO + "and m.seq = :seq")
			.param("c", conversa)
			.param("limpa", limpaAte)
			.param("eu", eu)
			.param("seq", seq)
			.query((rs, n) -> Colunas.mensagem(rs))
			.optional();
	}

	/** Algumas mensagens, pelas posições (para as citações e os combinados: também as de antes da limpeza). */
	List<Guardada> varias(long conversa, Collection<Long> seqs, long eu) {
		if (seqs.isEmpty()) {
			return List.of();
		}
		return banco.sql("select " + Colunas.MENSAGEM + " from mensagem m where" + QUE_EU_VEJO + "and m.seq in (:seqs) order by m.seq")
			.param("c", conversa)
			.param("limpa", 0L)
			.param("eu", eu)
			.param("seqs", seqs)
			.query((rs, n) -> Colunas.mensagem(rs))
			.list();
	}

	void inserir(Guardada m) {
		banco.sql("""
				insert into mensagem (conversa_id, seq, chave, autor_id, tipo, texto, responde_seq, conteudo, aula, segundos, ligada_a, criada_em,
				                      so_autor, versao)
				values (:c, :seq, :chave, :autor, :tipo, :texto, :responde, :conteudo, :aula, :segundos, :ligada, :criada, :soAutor, :versao)
				""")
			.param("c", m.conversaId())
			.param("seq", m.seq())
			.param("chave", m.chave())
			.param("autor", m.autorId())
			.param("tipo", m.tipo().name())
			.param("texto", m.texto(), Types.BINARY)
			.param("responde", m.respondeSeq(), Types.BIGINT)
			.param("conteudo", m.conteudo(), Types.VARCHAR)
			.param("aula", m.aula(), Types.VARCHAR)
			.param("segundos", m.segundos(), Types.INTEGER)
			.param("ligada", m.ligadaA(), Types.BIGINT)
			.param("criada", Colunas.data(m.criadaEm()))
			.param("soAutor", m.soAutor())
			.param("versao", m.versao())
			.update();
	}

	/** Uma página, da mais nova para a mais antiga. antes: de onde continuar (0: do fim). desde: até onde voltar. */
	List<Guardada> pagina(long conversa, long eu, long limpaAte, long antes, long desde, int quantas) {
		return banco.sql("select " + Colunas.MENSAGEM + " from mensagem m where" + QUE_EU_VEJO + """
				 and (:antes = 0 or m.seq < :antes) and m.seq >= :desde order by m.seq desc limit :quantas
				""")
			.param("c", conversa)
			.param("limpa", limpaAte)
			.param("eu", eu)
			.param("antes", antes)
			.param("desde", desde)
			.param("quantas", quantas)
			.query((rs, n) -> Colunas.mensagem(rs))
			.list();
	}

	/** O que mudou depois de uma versão, na ordem das mensagens. */
	List<Guardada> mudadas(long conversa, long eu, long limpaAte, long desde, int quantas) {
		return banco.sql("select " + Colunas.MENSAGEM + " from mensagem m where" + QUE_EU_VEJO
				+ "and m.versao > :desde order by m.seq limit :quantas")
			.param("c", conversa)
			.param("limpa", limpaAte)
			.param("eu", eu)
			.param("desde", desde)
			.param("quantas", quantas)
			.query((rs, n) -> Colunas.mensagem(rs))
			.list();
	}

	/**
	 * Troca o texto. O de antes fica guardado até a data (como o de uma mensagem apagada), só para uma denúncia: senão, bastaria
	 * corrigir para não sobrar prova.
	 */
	void editar(long conversa, long seq, byte[] texto, long versao, Instant agora, Instant guardadoAte) {
		banco.sql("""
				insert into mensagem_antes (conversa_id, seq, numero, texto, trocada_em, guardada_ate)
				select m.conversa_id, m.seq,
				       (select coalesce(max(a.numero), 0) + 1 from mensagem_antes a where a.conversa_id = m.conversa_id and a.seq = m.seq),
				       m.texto, :agora, :ate
				  from mensagem m where m.conversa_id = :c and m.seq = :seq and m.texto is not null
				""")
			.param("agora", Colunas.data(agora))
			.param("ate", Colunas.data(guardadoAte))
			.param("c", conversa)
			.param("seq", seq)
			.update();
		banco.sql("update mensagem set texto = :texto, editada_em = :agora, versao = :versao where conversa_id = :c and seq = :seq")
			.param("texto", texto)
			.param("agora", Colunas.data(agora))
			.param("versao", versao)
			.param("c", conversa)
			.param("seq", seq)
			.update();
	}

	/** Os textos de antes de cada edição que ainda estão guardados, do primeiro ao último (cifrados, no contexto da mensagem). */
	List<byte[]> antes(long conversa, long seq) {
		return banco.sql("select texto from mensagem_antes where conversa_id = :c and seq = :seq order by numero")
			.param("c", conversa)
			.param("seq", seq)
			.query((rs, n) -> rs.getBytes("texto"))
			.list();
	}

	/** Quantas vezes esta mensagem já foi corrigida. */
	int edicoes(long conversa, long seq) {
		return banco.sql("select count(*) from mensagem_antes where conversa_id = :c and seq = :seq")
			.param("c", conversa)
			.param("seq", seq)
			.query(Integer.class)
			.single();
	}

	/** Apaga para os dois. O texto fica guardado até a data, só para uma denúncia; as reações saem já. */
	void apagar(long conversa, long seq, long versao, Instant agora, Instant guardadaAte) {
		banco.sql("""
				update mensagem set apagada_em = :agora, guardada_ate = :ate, editada_em = null, versao = :versao
				 where conversa_id = :c and seq = :seq
				""")
			.param("agora", Colunas.data(agora))
			.param("ate", Colunas.data(guardadaAte))
			.param("versao", versao)
			.param("c", conversa)
			.param("seq", seq)
			.update();
		banco.sql("delete from mensagem_reacao where conversa_id = :c and seq = :seq").param("c", conversa).param("seq", seq).update();
	}

	/** Uma mensagem mudou por outro motivo: uma reação, a resposta de um combinado, os olhares que abriram. */
	void tocar(long conversa, long seq, long versao) {
		banco.sql("update mensagem set versao = :versao where conversa_id = :c and seq = :seq")
			.param("versao", versao)
			.param("c", conversa)
			.param("seq", seq)
			.update();
	}

	/** As aulas que os dois trocaram, a mais recente primeiro (uma vez cada). */
	List<Guardada> comAula(long conversa, long eu, long limpaAte, int quantas) {
		return banco.sql("select * from (select distinct on (m.conteudo, m.aula) " + Colunas.MENSAGEM + " from mensagem m where" + QUE_EU_VEJO + """
				 and m.conteudo is not null and m.apagada_em is null order by m.conteudo, m.aula, m.seq desc) m
				 order by m.seq desc limit :quantas
				""")
			.param("c", conversa)
			.param("limpa", limpaAte)
			.param("eu", eu)
			.param("quantas", quantas)
			.query((rs, n) -> Colunas.mensagem(rs))
			.list();
	}

	/** O que a pessoa pode procurar: as últimas mensagens com texto das conversas dela (ou de uma só), a mais nova primeiro. */
	List<Guardada> paraBusca(long eu, Long conversa, int quantas) {
		return banco.sql("select " + Colunas.MENSAGEM + """
				  from conversa_pessoa p
				  join conversa c on c.id = p.conversa_id
				  join mensagem m on m.conversa_id = p.conversa_id and m.seq > p.limpa_ate
				 where p.conta_id = :eu and (cast(:conversa as bigint) is null or c.id = :conversa)
				   and m.apagada_em is null and m.texto is not null and (not m.so_autor or m.autor_id = :eu)
				   and (c.situacao = 'ACEITA' or c.iniciada_por = :eu)
				 order by m.criada_em desc limit :quantas
				""")
			.param("eu", eu)
			.param("conversa", conversa)
			.param("quantas", quantas)
			.query((rs, n) -> Colunas.mensagem(rs))
			.list();
	}

	// ------------------------------------------------------------------ as reações

	List<Reacao> reacoes(long conversa, Collection<Long> seqs) {
		if (seqs.isEmpty()) {
			return List.of();
		}
		return banco.sql("select seq, conta_id, reacao from mensagem_reacao where conversa_id = :c and seq in (:seqs) order by criada_em")
			.param("c", conversa)
			.param("seqs", seqs)
			.query((rs, n) -> new Reacao(rs.getLong("seq"), rs.getLong("conta_id"), rs.getString("reacao")))
			.list();
	}

	/** Reage, troca ou tira (nulo). */
	void reagir(long conversa, long seq, long conta, String reacao, Instant agora) {
		if (reacao == null) {
			banco.sql("delete from mensagem_reacao where conversa_id = :c and seq = :seq and conta_id = :conta")
				.param("c", conversa)
				.param("seq", seq)
				.param("conta", conta)
				.update();
			return;
		}
		banco.sql("""
				insert into mensagem_reacao (conversa_id, seq, conta_id, reacao, criada_em) values (:c, :seq, :conta, :reacao, :agora)
				on conflict (conversa_id, seq, conta_id) do update set reacao = excluded.reacao, criada_em = excluded.criada_em
				""")
			.param("c", conversa)
			.param("seq", seq)
			.param("conta", conta)
			.param("reacao", reacao)
			.param("agora", Colunas.data(agora))
			.update();
	}

	// ------------------------------------------------------------------ o que sai

	/**
	 * A conta de quem escreveu foi excluída: as mensagens dela saem para os dois (o texto fica só para uma denúncia). O que ela já
	 * tinha apagado continua com o prazo de antes.
	 */
	void autorSaiu(long conversa, long versao, Instant agora, Instant guardadaAte) {
		banco.sql("""
				update mensagem set versao = :versao, apagada_em = coalesce(apagada_em, :agora), editada_em = null,
				    guardada_ate = case when texto is null and conteudo is null then null else coalesce(guardada_ate, cast(:ate as timestamptz)) end
				 where conversa_id = :c and autor_id is null
				""")
			.param("versao", versao)
			.param("ate", Colunas.data(guardadaAte))
			.param("agora", Colunas.data(agora))
			.param("c", conversa)
			.update();
	}

	/** O que passou do prazo de uma denúncia sai de vez: os textos apagados, os de antes de uma edição e os dois olhares apagados. */
	int limparApagadas(Instant agora) {
		int antes = banco.sql("delete from mensagem_antes where guardada_ate <= :agora").param("agora", Colunas.data(agora)).update();
		banco.sql("""
				delete from dois_olhares o using mensagem m
				 where m.conversa_id = o.conversa_id and m.seq = o.seq and m.apagada_em is not null
				   and (m.guardada_ate is null or m.guardada_ate <= :agora)
				""").param("agora", Colunas.data(agora)).update();
		return antes + banco
			.sql("update mensagem set texto = null, conteudo = null, aula = null, segundos = null, guardada_ate = null where guardada_ate <= :agora")
			.param("agora", Colunas.data(agora))
			.update();
	}

}
