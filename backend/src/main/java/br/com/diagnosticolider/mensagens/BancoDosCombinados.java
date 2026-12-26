package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Os combinados e os dois olhares no banco (V57). O texto de cada um fica na mensagem dele, cifrado. */
@Repository
class BancoDosCombinados {

	private final JdbcClient banco;

	BancoDosCombinados(JdbcClient banco) {
		this.banco = banco;
	}

	// ------------------------------------------------------------------ os combinados

	long criar(long conversa, long seq, long autor, LocalDate dia, String fuso, Instant perguntarEm, Instant agora) {
		return banco.sql("""
				insert into combinado (conversa_id, seq, autor_id, dia, fuso, perguntar_em, criado_em)
				values (:c, :seq, :autor, :dia, :fuso, :perguntar, :agora) returning id
				""")
			.param("c", conversa)
			.param("seq", seq)
			.param("autor", autor)
			.param("dia", dia)
			.param("fuso", fuso)
			.param("perguntar", Colunas.data(perguntarEm))
			.param("agora", Colunas.data(agora))
			.query(Long.class)
			.single();
	}

	Optional<Combinado> daId(long id) {
		return banco.sql("select " + Colunas.COMBINADO + " from combinado k where k.id = :id")
			.param("id", id)
			.query((rs, n) -> Colunas.combinado(rs))
			.optional();
	}

	/** Os combinados destas mensagens, pela posição (seq). */
	Map<Long, Combinado> dasMensagens(long conversa, Collection<Long> seqs) {
		if (seqs.isEmpty()) {
			return Map.of();
		}
		return banco.sql("select " + Colunas.COMBINADO + " from combinado k where k.conversa_id = :c and k.seq in (:seqs)")
			.param("c", conversa)
			.param("seqs", seqs)
			.query((rs, n) -> Colunas.combinado(rs))
			.list()
			.stream()
			.collect(Collectors.toMap(Combinado::seq, Function.identity()));
	}

	/** Os combinados que alguns "Como foi?" responderam, pela identidade. */
	Map<Long, Combinado> daIds(long conversa, Collection<Long> ids) {
		if (ids.isEmpty()) {
			return Map.of();
		}
		return banco.sql("select " + Colunas.COMBINADO + " from combinado k where k.conversa_id = :c and k.id in (:ids)")
			.param("c", conversa)
			.param("ids", ids)
			.query((rs, n) -> Colunas.combinado(rs))
			.list()
			.stream()
			.collect(Collectors.toMap(Combinado::id, Function.identity()));
	}

	/** Os da ficha da conversa: os abertos, o de dia mais perto primeiro, e depois os respondidos há menos tempo. */
	List<Combinado> daConversa(long conversa, int quantos) {
		return banco.sql("select " + Colunas.COMBINADO + """
				 from combinado k where k.conversa_id = :c
				 order by k.situacao = 'ABERTO' desc, case when k.situacao = 'ABERTO' then k.dia end, k.respondido_em desc, k.id limit :quantos
				""").param("c", conversa).param("quantos", quantos).query((rs, n) -> Colunas.combinado(rs)).list();
	}

	/** Quantos combinados abertos a pessoa tem nesta conversa. */
	int abertos(long conversa, long autor) {
		return banco.sql("select count(*) from combinado where conversa_id = :c and autor_id = :autor and situacao = 'ABERTO'")
			.param("c", conversa)
			.param("autor", autor)
			.query(Integer.class)
			.single();
	}

	void junto(long id, Instant quando) {
		banco.sql("update combinado set junto_em = cast(:quando as timestamptz) where id = :id")
			.param("quando", Colunas.data(quando))
			.param("id", id)
			.update();
	}

	void responder(long id, Combinado.Situacao situacao, Instant agora) {
		banco.sql("update combinado set situacao = :situacao, respondido_em = :agora where id = :id")
			.param("situacao", situacao.name())
			.param("agora", Colunas.data(agora))
			.param("id", id)
			.update();
	}

	/** Um dia novo: o combinado volta a ficar aberto e a pergunta vem outra vez. */
	void remarcar(long id, LocalDate dia, String fuso, Instant perguntarEm) {
		banco.sql("""
				update combinado set situacao = 'ABERTO', dia = :dia, fuso = :fuso, perguntar_em = :perguntar, remarcado = remarcado + 1,
				    respondido_em = null, perguntado_em = null, lembrado_em = null
				 where id = :id
				""")
			.param("dia", dia)
			.param("fuso", fuso)
			.param("perguntar", Colunas.data(perguntarEm))
			.param("id", id)
			.update();
	}

	/** A mensagem do combinado foi apagada: ele deixa de existir (o que a pessoa já contou continua na conversa). */
	void apagar(long conversa, long seq) {
		banco.sql("delete from combinado where conversa_id = :c and seq = :seq").param("c", conversa).param("seq", seq).update();
	}

	/** Os combinados abertos das conversas da pessoa com o dia entre estas duas datas (os dela e os dos colegas). */
	List<Combinado> abertosEntre(long eu, LocalDate de, LocalDate ate) {
		return banco.sql("select " + Colunas.COMBINADO + """
				  from combinado k join conversa_pessoa p on p.conversa_id = k.conversa_id
				 where p.conta_id = :eu and k.situacao = 'ABERTO' and k.dia between :de and :ate
				 order by k.dia, k.id
				""").param("eu", eu).param("de", de).param("ate", ate).query((rs, n) -> Colunas.combinado(rs)).list();
	}

	/**
	 * Os combinados que chegaram na hora de perguntar "Como foi?": os que ainda não foram perguntados e, dois dias depois, os que
	 * ficaram sem resposta (uma vez só). Quem desligou as mensagens não é perguntado, nem depois de muitos dias (desde).
	 */
	List<Combinado> paraPerguntar(Instant agora, Instant perguntadosAte, Instant desde, int quantos) {
		return banco.sql("select " + Colunas.COMBINADO + """
				  from combinado k left join mensagem_ajuste a on a.conta_id = k.autor_id
				 where k.situacao = 'ABERTO' and a.ligadas and k.perguntar_em > :desde
				   and ((k.perguntado_em is null and k.perguntar_em <= :agora)
				        or (k.lembrado_em is null and k.perguntado_em <= :ate))
				 order by k.perguntar_em limit :quantos
				""")
			.param("agora", Colunas.data(agora))
			.param("ate", Colunas.data(perguntadosAte))
			.param("desde", Colunas.data(desde))
			.param("quantos", quantos)
			.query((rs, n) -> Colunas.combinado(rs))
			.list();
	}

	/** Marca que perguntou (ou lembrou). Falso: outra rodada já marcou. */
	boolean perguntou(long id, boolean lembrete, Instant agora) {
		String coluna = lembrete ? "lembrado_em" : "perguntado_em";
		return banco.sql("update combinado set " + coluna + " = :agora where id = :id and situacao = 'ABERTO' and " + coluna + " is null")
			.param("agora", Colunas.data(agora))
			.param("id", id)
			.update() > 0;
	}

	// ------------------------------------------------------------------ mesma aula, dois olhares

	long criarOlhares(long conversa, long seq, long autor, Instant agora) {
		return banco.sql("insert into dois_olhares (conversa_id, seq, criado_por, criado_em) values (:c, :seq, :autor, :agora) returning id")
			.param("c", conversa)
			.param("seq", seq)
			.param("autor", autor)
			.param("agora", Colunas.data(agora))
			.query(Long.class)
			.single();
	}

	Optional<Olhares> olhares(long id) {
		return olhares("where o.id in (:valores)", 0, List.of(id)).stream().findFirst();
	}

	/** Os olhares destas mensagens, pela posição (seq). */
	Map<Long, Olhares> olharesDasMensagens(long conversa, Collection<Long> seqs) {
		return seqs.isEmpty() ? Map.of()
				: olhares("where o.conversa_id = :c and o.seq in (:valores)", conversa, seqs).stream()
					.collect(Collectors.toMap(Olhares::seq, Function.identity()));
	}

	/** Uma resposta por pessoa. Falso: ela já tinha respondido. */
	boolean responderOlhares(long id, long conta, byte[] texto, Instant agora) {
		return banco.sql("""
				insert into dois_olhares_resposta (olhares_id, conta_id, texto, criada_em) values (:id, :conta, :texto, :agora)
				on conflict (olhares_id, conta_id) do nothing
				""")
			.param("id", id)
			.param("conta", conta)
			.param("texto", texto)
			.param("agora", Colunas.data(agora))
			.update() > 0;
	}

	/** As duas respostas existem: abrem juntas. */
	void abrirOlhares(long id, Instant agora) {
		banco.sql("update dois_olhares set aberto_em = :agora where id = :id").param("agora", Colunas.data(agora)).param("id", id).update();
	}

	/** A equipe tirou a resposta de uma pessoa: ela sai, e a pergunta volta a esperar. */
	void tirarResposta(long id, long conta) {
		banco.sql("delete from dois_olhares_resposta where olhares_id = :id and conta_id = :conta").param("id", id).param("conta", conta).update();
		banco.sql("update dois_olhares set aberto_em = null where id = :id").param("id", id).update();
	}

	private List<Olhares> olhares(String onde, long conversa, Collection<Long> valores) {
		record Linha(long id, long conversa, long seq, long criadoPor, Instant criadoEm, Instant abertoEm) {
		}
		var consulta = banco.sql("select o.* from dois_olhares o " + onde).param("valores", valores);
		if (onde.contains(":c ")) {
			consulta = consulta.param("c", conversa);
		}
		List<Linha> linhas = consulta
			.query((rs, n) -> new Linha(rs.getLong("id"), rs.getLong("conversa_id"), rs.getLong("seq"), rs.getLong("criado_por"),
					Colunas.instante(rs, "criado_em"), Colunas.instante(rs, "aberto_em")))
			.list();
		if (linhas.isEmpty()) {
			return List.of();
		}
		Map<Long, List<Olhares.Resposta>> respostas = banco.sql("select * from dois_olhares_resposta where olhares_id in (:ids) order by criada_em")
			.param("ids", linhas.stream().map(Linha::id).toList())
			.query((rs, n) -> new Olhares.Resposta(rs.getLong("olhares_id"), rs.getLong("conta_id"), rs.getBytes("texto"),
					Colunas.instante(rs, "criada_em")))
			.list()
			.stream()
			.collect(Collectors.groupingBy(Olhares.Resposta::olharesId));
		return linhas.stream()
			.map(l -> new Olhares(l.id(), l.conversa(), l.seq(), l.criadoPor(), l.criadoEm(), l.abertoEm(), respostas.getOrDefault(l.id(), List.of())))
			.toList();
	}

}
