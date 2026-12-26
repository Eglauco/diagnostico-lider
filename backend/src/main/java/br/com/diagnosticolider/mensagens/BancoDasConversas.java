package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * As conversas no banco (V57): as escolhas de cada pessoa, a conversa, o lado de cada um, a lista e o contador. A ordem (seq) e a
 * versão são dadas com a linha da conversa travada ({@link #travar}): duas mensagens ao mesmo tempo saem uma depois da outra, sem
 * buraco.
 */
@Repository
class BancoDasConversas {

	/** Uma linha da lista: a conversa, o meu lado, a última mensagem que eu vejo (nula: só há uma novidade) e quantas não li. */
	record NaLista(Conversa conversa, Lado lado, Guardada ultima, int naoLidas, int combinadosAbertos) {
	}

	/** O número do ícone: conversas com algo não lido (sem as silenciadas) e os pedidos recentes que a pessoa ainda não viu. */
	record Contador(int conversas, int pedidos) {
	}

	/** O lugar da próxima mensagem. */
	record Proxima(long seq, long versao) {
	}

	/** Um bloqueio entre as duas pessoas da conversa, em qualquer sentido. */
	private static final String BLOQUEADAS = """
			exists (select 1 from comunidade_bloqueio b
			         where (b.conta_id = c.conta_a and b.bloqueado_id = c.conta_b) or (b.conta_id = c.conta_b and b.bloqueado_id = c.conta_a))""";

	/** O que a pessoa ainda não leu nesta conversa. */
	private static final String NAO_LIDAS = """
			from mensagem x where x.conversa_id = c.id and x.seq > greatest(p.lida_ate, p.limpa_ate) and x.autor_id is distinct from p.conta_id
			 and x.apagada_em is null and not x.so_autor""";

	private final JdbcClient banco;

	BancoDasConversas(JdbcClient banco) {
		this.banco = banco;
	}

	// ------------------------------------------------------------------ as escolhas

	Ajuste ajuste(long conta) {
		return banco.sql("select * from mensagem_ajuste where conta_id = :conta")
			.param("conta", conta)
			.query((rs, n) -> Colunas.ajuste(rs))
			.optional()
			.orElse(Ajuste.SEM_ESCOLHA);
	}

	Map<Long, Ajuste> ajustes(Collection<Long> contas) {
		Map<Long, Ajuste> mapa = new HashMap<>();
		if (!contas.isEmpty()) {
			banco.sql("select * from mensagem_ajuste where conta_id in (:contas)").param("contas", contas).query(rs -> {
				mapa.put(rs.getLong("conta_id"), Colunas.ajuste(rs));
			});
		}
		return mapa;
	}

	/** Grava só o que veio (nulo: fica como está). */
	void salvarAjuste(long conta, Boolean ligadas, Boolean mostrarLeitura, Boolean textoNoAviso, Boolean porEmail, Instant agora) {
		banco.sql("""
				insert into mensagem_ajuste (conta_id, ligadas, escolheu_em, mostrar_leitura, texto_no_aviso, por_email, atualizado_em)
				values (:conta, cast(:ligadas as boolean),
				        case when cast(:ligadas as boolean) is null then null else cast(:agora as timestamptz) end,
				        coalesce(cast(:leitura as boolean), false), coalesce(cast(:texto as boolean), false),
				        coalesce(cast(:email as boolean), true), :agora)
				on conflict (conta_id) do update set
				    ligadas = coalesce(cast(:ligadas as boolean), mensagem_ajuste.ligadas),
				    escolheu_em = case when cast(:ligadas as boolean) is null then mensagem_ajuste.escolheu_em
				                       else cast(:agora as timestamptz) end,
				    mostrar_leitura = coalesce(cast(:leitura as boolean), mensagem_ajuste.mostrar_leitura),
				    texto_no_aviso = coalesce(cast(:texto as boolean), mensagem_ajuste.texto_no_aviso),
				    por_email = coalesce(cast(:email as boolean), mensagem_ajuste.por_email),
				    atualizado_em = :agora
				""")
			.param("conta", conta)
			.param("ligadas", ligadas)
			.param("leitura", mostrarLeitura)
			.param("texto", textoNoAviso)
			.param("email", porEmail)
			.param("agora", Colunas.data(agora))
			.update();
	}

	/** Uma denúncia grave ou de várias pessoas: não começa conversa nova até a revisão (nulo: solta). */
	void conter(long conta, Instant quando, Instant agora) {
		banco.sql("""
				insert into mensagem_ajuste (conta_id, contida_em, atualizado_em) values (:conta, cast(:quando as timestamptz), :agora)
				on conflict (conta_id) do update set contida_em = excluded.contida_em, atualizado_em = excluded.atualizado_em
				""")
			.param("conta", conta)
			.param("quando", Colunas.data(quando))
			.param("agora", Colunas.data(agora))
			.update();
	}

	/** A conta ainda existe (a denunciada pode ter saído do portal). */
	boolean contaExiste(long conta) {
		return banco.sql("select exists (select 1 from portal_conta where id = :id)").param("id", conta).query(Boolean.class).single();
	}

	/** A equipe pausou as mensagens da pessoa até esta data. A denúncia dela foi decidida: não está mais contida. */
	void suspender(long conta, Instant ate, Instant agora) {
		banco.sql("""
				insert into mensagem_ajuste (conta_id, suspensa_ate, atualizado_em) values (:conta, cast(:ate as timestamptz), :agora)
				on conflict (conta_id) do update set suspensa_ate = excluded.suspensa_ate, contida_em = null,
				    atualizado_em = excluded.atualizado_em
				""")
			.param("conta", conta)
			.param("ate", Colunas.data(ate))
			.param("agora", Colunas.data(agora))
			.update();
	}

	/**
	 * A pausa acabou (nulo), ou ficou a de outra decisão (até esta data). Se outra denúncia da pessoa espera a revisão, ela continua
	 * sem começar conversa nova.
	 */
	void liberar(long conta, Instant ate, Instant agora) {
		banco.sql("""
				update mensagem_ajuste a set suspensa_ate = cast(:ate as timestamptz), atualizado_em = :agora,
				    contida_em = case when exists (select 1 from comunidade_denuncia d
				                                    where d.alvo = 'MENSAGENS' and d.alvo_id = a.conta_id and d.situacao = 'ABERTA')
				                      then a.contida_em end
				 where a.conta_id = :conta
				""")
			.param("ate", Colunas.data(ate))
			.param("agora", Colunas.data(agora))
			.param("conta", conta)
			.update();
	}

	// ------------------------------------------------------------------ a conversa

	/** A conversa de uma pessoa com o dono deste código (o de antes, se a conta dele foi excluída). */
	Optional<Conversa> doCodigo(long eu, String codigo) {
		return banco.sql("select " + Colunas.CONVERSA + " from conversa_pessoa p join conversa c on c.id = p.conversa_id"
				+ " where p.conta_id = :eu and p.outro_codigo = :codigo")
			.param("eu", eu)
			.param("codigo", codigo)
			.query((rs, n) -> Colunas.conversa(rs))
			.optional();
	}

	Optional<Conversa> entre(long uma, long outra) {
		return banco.sql("select " + Colunas.CONVERSA + " from conversa c where c.conta_a = :a and c.conta_b = :b")
			.param("a", Math.min(uma, outra))
			.param("b", Math.max(uma, outra))
			.query((rs, n) -> Colunas.conversa(rs))
			.optional();
	}

	/** As conversas da pessoa com cada uma destas contas. */
	Map<Long, Conversa> comCadaUm(long eu, Collection<Long> outras) {
		Map<Long, Conversa> mapa = new HashMap<>();
		if (!outras.isEmpty()) {
			banco.sql("select " + Colunas.CONVERSA + " from conversa c where (c.conta_a = :eu and c.conta_b in (:outras))"
					+ " or (c.conta_b = :eu and c.conta_a in (:outras))").param("eu", eu).param("outras", outras).query(rs -> {
						Conversa c = Colunas.conversa(rs);
						mapa.put(c.outra(eu), c);
					});
		}
		return mapa;
	}

	Conversa daId(long id) {
		return banco.sql("select " + Colunas.CONVERSA + " from conversa c where c.id = :id")
			.param("id", id)
			.query((rs, n) -> Colunas.conversa(rs))
			.single();
	}

	/** Algumas conversas da pessoa, com o lado dela. */
	Map<Long, NaLista> dasIds(long eu, Collection<Long> ids) {
		Map<Long, NaLista> mapa = new HashMap<>();
		if (!ids.isEmpty()) {
			banco.sql("select " + Colunas.CONVERSA + ", " + Colunas.LADO
					+ " from conversa_pessoa p join conversa c on c.id = p.conversa_id where p.conta_id = :eu and c.id in (:ids)")
				.param("eu", eu)
				.param("ids", ids)
				.query(rs -> {
					Conversa c = Colunas.conversa(rs);
					mapa.put(c.id(), new NaLista(c, Colunas.lado(rs), null, 0, 0));
				});
		}
		return mapa;
	}

	/**
	 * Trava a conversa até o fim da transação: quem escreve depois espera quem escreveu antes. "No key": o push que grava uma linha
	 * ligada a esta conversa não precisa esperar (com a trava inteira, um esperava o outro para sempre).
	 */
	Conversa travar(long id) {
		return banco.sql("select " + Colunas.CONVERSA + " from conversa c where c.id = :id for no key update")
			.param("id", id)
			.query((rs, n) -> Colunas.conversa(rs))
			.single();
	}

	/** Trava a conversa, se ela ainda existe (as duas contas podem ter saído). */
	Optional<Conversa> travarSeExiste(long id) {
		return banco.sql("select " + Colunas.CONVERSA + " from conversa c where c.id = :id for no key update")
			.param("id", id)
			.query((rs, n) -> Colunas.conversa(rs))
			.optional();
	}

	/**
	 * Um pedido de cada vez por pessoa, até o fim da transação: em dois aparelhos ao mesmo tempo, o segundo já conta o primeiro na
	 * cota. Vem antes da trava da conversa.
	 */
	void umPedidoPorVez(long conta) {
		banco.sql("select 1 from pg_advisory_xact_lock(hashtextextended('mensagens:pedidos:' || cast(:conta as text), 0))")
			.param("conta", conta)
			.query(Integer.class)
			.single();
	}

	/** Os endereços das conversas em que uma das duas bloqueou a outra. */
	Set<String> codigosBloqueados(long eu) {
		return Set.copyOf(banco.sql("select p.outro_codigo from conversa_pessoa p join conversa c on c.id = p.conversa_id where p.conta_id = :eu and "
				+ BLOQUEADAS).param("eu", eu).query(String.class).list());
	}

	/** Uma das duas bloqueou a outra. */
	boolean bloqueadas(long id) {
		return banco.sql("select " + BLOQUEADAS + " from conversa c where c.id = :id").param("id", id).query(Boolean.class).single();
	}

	/** Cria a conversa entre duas pessoas, com o lado de cada uma. Falso: outra chamada criou primeiro. */
	boolean criar(long eu, String meuCodigo, long outra, String codigoDaOutra, String tema, Long post, Instant agora) {
		Optional<Long> id = banco.sql("""
				insert into conversa (conta_a, conta_b, iniciada_por, situacao, tema, post_id, criada_em, ultima_em)
				values (:a, :b, :eu, 'PEDIDO', :tema, cast(:post as bigint), :agora, :agora)
				on conflict (conta_a, conta_b) do nothing returning id
				""")
			.param("a", Math.min(eu, outra))
			.param("b", Math.max(eu, outra))
			.param("eu", eu)
			.param("tema", tema)
			.param("post", post)
			.param("agora", Colunas.data(agora))
			.query(Long.class)
			.optional();
		id.ifPresent(c -> banco.sql("insert into conversa_pessoa (conversa_id, conta_id, outro_codigo) values (:c, :eu, :dela), (:c, :outra, :meu)")
			.param("c", c)
			.param("eu", eu)
			.param("dela", codigoDaOutra)
			.param("outra", outra)
			.param("meu", meuCodigo)
			.update());
		return id.isPresent();
	}

	void mudarSituacao(long id, Conversa.Situacao nova, Instant agora) {
		banco.sql("update conversa set situacao = :nova, respondida_em = :agora where id = :id")
			.param("nova", nova.name())
			.param("agora", Colunas.data(agora))
			.param("id", id)
			.update();
	}

	/** Um pedido novo onde o anterior foi apagado: conta de novo na cota do dia. */
	void recomecar(long id, long quemPede, Conversa.Situacao situacao, String tema, Long post, Instant agora) {
		banco.sql("""
				update conversa set iniciada_por = :quem, situacao = :situacao, tema = :tema, post_id = cast(:post as bigint), criada_em = :agora,
				    respondida_em = null, pedido_apagado_em = null
				 where id = :id
				""")
			.param("quem", quemPede)
			.param("situacao", situacao.name())
			.param("tema", tema)
			.param("post", post)
			.param("agora", Colunas.data(agora))
			.param("id", id)
			.update();
	}

	void apagouOPedido(long id, Instant agora) {
		banco.sql("update conversa set pedido_apagado_em = :agora where id = :id").param("agora", Colunas.data(agora)).param("id", id).update();
	}

	/** O lugar da próxima mensagem (com a conversa já travada). noAlto: ela leva a conversa para o alto das listas. */
	Proxima proxima(long id, boolean noAlto, Instant agora) {
		return banco.sql("""
				update conversa set ultima_seq = ultima_seq + 1, versao = versao + 1,
				    ultima_em = case when :alto then cast(:agora as timestamptz) else ultima_em end
				 where id = :id returning ultima_seq, versao
				""")
			.param("alto", noAlto)
			.param("agora", Colunas.data(agora))
			.param("id", id)
			.query((rs, n) -> new Proxima(rs.getLong("ultima_seq"), rs.getLong("versao")))
			.single();
	}

	/** Algo mudou numa mensagem que já existia. noAlto (nulo: não): leva a conversa para o alto das listas. */
	long subirVersao(long id, Instant noAlto) {
		return banco.sql("""
				update conversa set versao = versao + 1, ultima_em = coalesce(cast(:alto as timestamptz), ultima_em) where id = :id returning versao
				""").param("alto", Colunas.data(noAlto)).param("id", id).query(Long.class).single();
	}

	// ------------------------------------------------------------------ o lado de cada um

	Lado lado(long conversa, long conta) {
		return banco.sql("select " + Colunas.LADO + " from conversa_pessoa p where p.conversa_id = :c and p.conta_id = :conta")
			.param("c", conversa)
			.param("conta", conta)
			.query((rs, n) -> Colunas.lado(rs))
			.single();
	}

	/** Até onde a outra pessoa leu em cada conversa. */
	Map<Long, Long> lidasPelaOutra(long eu, Collection<Long> ids) {
		Map<Long, Long> mapa = new HashMap<>();
		if (!ids.isEmpty()) {
			banco.sql("select conversa_id, lida_ate from conversa_pessoa where conversa_id in (:ids) and conta_id <> :eu")
				.param("ids", ids)
				.param("eu", eu)
				.query(rs -> {
					mapa.put(rs.getLong("conversa_id"), rs.getLong("lida_ate"));
				});
		}
		return mapa;
	}

	/** Leu até aqui (nunca volta para trás). Devolve se mudou alguma coisa. */
	boolean leu(long conversa, long conta, long ate) {
		return banco.sql("""
				update conversa_pessoa p set lida_ate = greatest(p.lida_ate, least(:ate, c.ultima_seq)), nao_lida = false, novidade = null
				  from conversa c
				 where c.id = p.conversa_id and p.conversa_id = :c and p.conta_id = :conta
				   and (p.lida_ate < least(:ate, c.ultima_seq) or p.nao_lida or p.novidade is not null)
				""").param("ate", ate).param("c", conversa).param("conta", conta).update() > 0;
	}

	/**
	 * Escreveu: o lado de quem escreveu fica em dia e sem rascunho, a novidade do outro lado sai (a mensagem já conta tudo) e a
	 * conversa volta do arquivo, menos para quem a silenciou.
	 */
	void escreveu(long conversa, long autor, long seq) {
		banco.sql("""
				update conversa_pessoa set
				    lida_ate = case when conta_id = :autor then greatest(lida_ate, :seq) else lida_ate end,
				    nao_lida = nao_lida and conta_id <> :autor and novidade is null,
				    novidade = null,
				    rascunho = case when conta_id = :autor then null else rascunho end,
				    arquivada = arquivada and conta_id <> :autor and silenciada
				 where conversa_id = :c
				""").param("autor", autor).param("seq", seq).param("c", conversa).update();
	}

	/** Escreveu algo que só ela vê: o lado da outra não muda em nada. */
	void escreveuSoParaSi(long conversa, long autor, long seq) {
		banco.sql("update conversa_pessoa set lida_ate = greatest(lida_ate, :seq), nao_lida = false, novidade = null"
				+ " where conversa_id = :c and conta_id = :autor")
			.param("seq", seq)
			.param("c", conversa)
			.param("autor", autor)
			.update();
	}

	/** Conta à pessoa algo que não é uma mensagem: o pedido foi aceito, ou as duas respostas abriram. */
	void novidade(long conversa, long conta, String novidade) {
		banco.sql("update conversa_pessoa set novidade = :novidade, nao_lida = true, arquivada = arquivada and silenciada"
				+ " where conversa_id = :c and conta_id = :conta")
			.param("novidade", novidade)
			.param("c", conversa)
			.param("conta", conta)
			.update();
	}

	/** Grava só o que veio (nulo: fica como está). */
	void opcoes(long conversa, long conta, Boolean silenciada, Boolean fixada, Boolean arquivada, Boolean naoLida, Instant agora) {
		banco.sql("""
				update conversa_pessoa set
				    silenciada = coalesce(cast(:silenciada as boolean), silenciada),
				    fixada_em = case when cast(:fixada as boolean) is null then fixada_em
				                     when cast(:fixada as boolean) then coalesce(fixada_em, cast(:agora as timestamptz)) end,
				    arquivada = coalesce(cast(:arquivada as boolean), arquivada),
				    nao_lida = coalesce(cast(:naoLida as boolean), nao_lida)
				 where conversa_id = :c and conta_id = :conta
				""")
			.param("silenciada", silenciada)
			.param("fixada", fixada)
			.param("arquivada", arquivada)
			.param("naoLida", naoLida)
			.param("agora", Colunas.data(agora))
			.param("c", conversa)
			.param("conta", conta)
			.update();
	}

	/** "Limpar para mim": o que veio até agora some só para esta pessoa. */
	void limpar(long conversa, long conta) {
		banco.sql("""
				update conversa_pessoa p set limpa_ate = c.ultima_seq, lida_ate = c.ultima_seq, nao_lida = false, novidade = null,
				    rascunho = null, fixada_em = null
				  from conversa c where c.id = p.conversa_id and p.conversa_id = :c and p.conta_id = :conta
				""").param("c", conversa).param("conta", conta).update();
	}

	void rascunho(long conversa, long conta, byte[] texto) {
		banco.sql("update conversa_pessoa set rascunho = cast(:texto as bytea) where conversa_id = :c and conta_id = :conta")
			.param("texto", texto)
			.param("c", conversa)
			.param("conta", conta)
			.update();
	}

	// ------------------------------------------------------------------ a lista

	/**
	 * As conversas que a pessoa vê, as fixadas e as mais recentes primeiro. Ficam de fora: o pedido que ela recusou, o que foi
	 * apagado, o de quem ela bloqueou (ou a bloqueou) e a conversa que ela limpou e ainda não teve nada novo. O pedido que quem
	 * escreveu apagou (ou que saiu com a conta dele) depois de ser lido fica enquanto o texto está guardado: senão, bastaria apagar
	 * para ninguém denunciar.
	 */
	List<NaLista> lista(long eu, int limite) {
		return lista(eu, null, limite);
	}

	/** Só esta conversa, como ela aparece na lista da pessoa (vazio: não aparece). */
	Optional<NaLista> naLista(long eu, long conversa) {
		return lista(eu, conversa, 1).stream().findFirst();
	}

	private List<NaLista> lista(long eu, Long conversa, int limite) {
		return banco.sql("select " + Colunas.CONVERSA + ", " + Colunas.LADO + ", " + Colunas.MENSAGEM + ",\n       (select count(*) " + NAO_LIDAS
				+ ") as nao_lidas,\n       (select count(*) from combinado k where k.conversa_id = c.id and k.situacao = 'ABERTO') as abertos\n" + """
						  from conversa_pessoa p
						  join conversa c on c.id = p.conversa_id
						  left join lateral (select * from mensagem u
						                      where u.conversa_id = c.id and u.seq > p.limpa_ate and (not u.so_autor or u.autor_id = p.conta_id)
						                      order by u.seq desc limit 1) m on true
						 where p.conta_id = :eu and (cast(:conversa as bigint) is null or c.id = :conversa)
						   and (m.seq is not null or p.novidade is not null)
						   and (c.situacao = 'ACEITA'
						        or (c.pedido_apagado_em is null and c.saiu_conta is null
						            and (c.iniciada_por = :eu or (c.situacao = 'PEDIDO' and not\s""" + BLOQUEADAS + """
						)))
						        or (c.situacao = 'PEDIDO' and c.iniciada_por is distinct from :eu and m.autor_id is distinct from :eu
						            and m.guardada_ate > now() and p.lida_ate >= m.seq and not\s""" + BLOQUEADAS + """
						))
						 order by p.fixada_em is not null desc, c.ultima_em desc, c.id desc limit :limite
						""")
			.param("eu", eu)
			.param("conversa", conversa)
			.param("limite", limite)
			.query((rs, n) -> new NaLista(Colunas.conversa(rs), Colunas.lado(rs), rs.getObject("seq") == null ? null : Colunas.mensagem(rs),
					rs.getInt("nao_lidas"), rs.getInt("abertos")))
			.list();
	}

	Contador contador(long eu, Instant pedidosDesde) {
		return banco.sql("""
				select count(*) filter (where c.situacao = 'ACEITA' and not p.silenciada) as conversas,
				       count(*) filter (where c.situacao = 'PEDIDO' and c.iniciada_por <> :eu and c.criada_em > :desde
				           and c.pedido_apagado_em is null and c.saiu_conta is null and not\s""" + BLOQUEADAS + """
				) as pedidos
				  from conversa_pessoa p join conversa c on c.id = p.conversa_id
				 where p.conta_id = :eu and c.situacao <> 'RECUSADA' and (p.nao_lida or exists (select 1\s""" + NAO_LIDAS + "))")
			.param("eu", eu)
			.param("desde", Colunas.data(pedidosDesde))
			.query((rs, n) -> new Contador(rs.getInt("conversas"), rs.getInt("pedidos")))
			.single();
	}

	// ------------------------------------------------------------------ as cotas de quem pede

	/** Os pedidos sem resposta de quem começou (os recusados contam: quem pediu não sabe da recusa). */
	int pedidosAbertos(long eu, Instant desde) {
		return banco.sql("""
				select count(*) from conversa
				 where iniciada_por = :eu and situacao <> 'ACEITA' and pedido_apagado_em is null and saiu_conta is null and ultima_seq > 0
				   and criada_em > :desde
				""").param("eu", eu).param("desde", Colunas.data(desde)).query(Integer.class).single();
	}

	/** As conversas que a pessoa começou desde esta hora, aceitas ou não. */
	int comecadas(long eu, Instant desde) {
		return banco.sql("select count(*) from conversa where iniciada_por = :eu and ultima_seq > 0 and criada_em > :desde")
			.param("eu", eu)
			.param("desde", Colunas.data(desde))
			.query(Integer.class)
			.single();
	}

	Instant contaCriadaEm(long conta) {
		return banco.sql("select criada_em from portal_conta where id = :id")
			.param("id", conta)
			.query((rs, n) -> Colunas.instante(rs, "criada_em"))
			.single();
	}

	// ------------------------------------------------------------------ o e-mail do que espera

	record ParaEmail(long contaId, String email) {
	}

	/**
	 * Quem tem mensagem parada sem abrir há algumas horas (paradasAte) e não há dias demais (desde), quer o e-mail e não recebeu
	 * outro há pouco. As conversas silenciadas, arquivadas e as de quem bloqueou (ou foi bloqueado) não contam.
	 */
	List<ParaEmail> paraEmail(Instant paradasAte, Instant desde, Instant ultimoAte, Instant agora, int quantos) {
		return banco.sql("""
				select a.conta_id, t.email from mensagem_ajuste a join portal_conta t on t.id = a.conta_id
				 where a.ligadas and a.por_email and t.ativa and (a.email_em is null or a.email_em < :ultimo)
				   and (a.suspensa_ate is null or a.suspensa_ate <= :agora)
				   and exists (select 1 from conversa_pessoa p join conversa c on c.id = p.conversa_id
				                 join mensagem m on m.conversa_id = c.id and m.seq > greatest(p.lida_ate, p.limpa_ate)
				                where p.conta_id = a.conta_id and not p.silenciada and not p.arquivada and c.situacao <> 'RECUSADA'
				                  and m.autor_id is distinct from p.conta_id and m.apagada_em is null and not m.so_autor
				                  and m.criada_em <= :paradas and m.criada_em > :desde and not\s""" + BLOQUEADAS + """
				)
				 order by a.email_em nulls first, a.conta_id limit :quantos
				""")
			.param("ultimo", Colunas.data(ultimoAte))
			.param("agora", Colunas.data(agora))
			.param("paradas", Colunas.data(paradasAte))
			.param("desde", Colunas.data(desde))
			.param("quantos", quantos)
			.query((rs, n) -> new ParaEmail(rs.getLong("conta_id"), rs.getString("email")))
			.list();
	}

	/** Marca o e-mail antes de mandar: duas rodadas ao mesmo tempo não mandam dois. */
	boolean mandouEmail(long conta, Instant ultimoAte, Instant agora) {
		return banco.sql("update mensagem_ajuste set email_em = :agora where conta_id = :conta and (email_em is null or email_em < :ultimo)")
			.param("agora", Colunas.data(agora))
			.param("conta", conta)
			.param("ultimo", Colunas.data(ultimoAte))
			.update() > 0;
	}

	// ------------------------------------------------------------------ quando uma conta sai

	/** Uma conversa da conta que vai sair e quem fica nela (nulo: a outra já saiu). */
	record AoSair(long conversa, Long fica) {
	}

	List<AoSair> daConta(long conta) {
		return banco.sql("select c.id, case when c.conta_a = :conta then c.conta_b else c.conta_a end as fica"
				+ " from conversa_pessoa p join conversa c on c.id = p.conversa_id where p.conta_id = :conta order by c.id")
			.param("conta", conta)
			.query((rs, n) -> new AoSair(rs.getLong("id"), Colunas.longo(rs, "fica")))
			.list();
	}

	/** As duas saíram: não sobrou ninguém para ler. */
	void apagar(Collection<Long> conversas) {
		if (!conversas.isEmpty()) {
			banco.sql("delete from conversa where id in (:ids)").param("ids", conversas).update();
		}
	}

	/** Quem fica continua com a conversa, num endereço novo e sem nada de quem saiu: os aparelhos recarregam tudo. */
	void contaSaiu(long conversa, long saiu, long fica, String codigoNovo) {
		banco.sql("update conversa set saiu_conta = :saiu, versao = versao + 1, recarregar_desde = versao + 1 where id = :c")
			.param("saiu", saiu)
			.param("c", conversa)
			.update();
		banco.sql("update conversa_pessoa set outro_codigo = :codigo, nao_lida = nao_lida and novidade is null, novidade = null where conversa_id = :c and conta_id = :fica")
			.param("codigo", codigoNovo)
			.param("c", conversa)
			.param("fica", fica)
			.update();
	}

}
