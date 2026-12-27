package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Repository;

import br.com.diagnosticolider.conteudos.MentoresDoCatalogo;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo.MentorPublico;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;

/**
 * As consultas da comunidade em SQL: o mural com os filtros e o cursor, as contagens, as reações, quem segue o quê, a
 * busca e o que vem da conta do portal (o nome e a foto). Consultas nativas: as tabelas da conta são do pacote do
 * portal.
 *
 * <p>
 * O que um leitor vê de um post, de uma resposta ou de um perfil sai de um lugar só ({@link #postVisivel},
 * {@link #respostaVisivel} e {@link #membroVisivel}): nem apagado, nem escondido de todos (por uma denúncia grave ou
 * pela moderação), nem denunciado por ele (comunidade_oculto_para), nem de alguém que ele bloqueou ou que o bloqueou
 * (comunidade_bloqueio, V53). Todas as listas passam por ali.
 */
@Repository
class ConsultasDaComunidade {

	/**
	 * Um líder com o que a comunidade mostra dele (o nome e a foto vêm da conta do portal). mentor: o cadastro dele, se é
	 * um mentor com acesso (o nome já é o do cadastro).
	 */
	record Cartao(Long contaId, String codigo, String nome, String linha, String momento, String foto, MentorPublico mentor) {

		Cartao(Long contaId, String codigo, String nome, String linha, String momento, String foto) {
			this(contaId, codigo, nome, linha, momento, foto, null);
		}

	}

	/** Os filtros do mural: filtro ("minhas", "respostas"...), o conteúdo e a aba "sem resposta". */
	record Filtro(String filtro, String conteudo, boolean semResposta) {

		/** O mural inteiro, sem filtro: o fixado vai para o alto e as conversas em alta aparecem. */
		boolean muralInteiro() {
			return filtro == null && conteudo == null && !semResposta;
		}

	}

	/** O ponto de onde a próxima página do mural continua: o último post da página. */
	record Cursor(Instant criadoEm, long id) {
	}

	@PersistenceContext
	private EntityManager em;

	private final MentoresDoCatalogo mentores;

	ConsultasDaComunidade(MentoresDoCatalogo mentores) {
		this.mentores = mentores;
	}

	// ------------------------------------------------------------------ membros

	/**
	 * Cria o membro, se a conta ainda não tem (dois pedidos ao mesmo tempo no primeiro acesso não criam dois). Falso:
	 * não criou (a conta já tinha ou o código já era de outra pessoa).
	 */
	boolean inserirMembro(Long conta, String codigo, String comunidade, String busca, Instant agora) {
		return em.createNativeQuery("""
				insert into comunidade_membro (conta_id, codigo, comunidade, busca, criado_em, atualizado_em)
				values (:conta, :codigo, :comunidade, :busca, :agora, :agora)
				on conflict do nothing
				""")
			.setParameter("conta", conta)
			.setParameter("codigo", codigo)
			.setParameter("comunidade", comunidade)
			.setParameter("busca", busca)
			.setParameter("agora", agora)
			.executeUpdate() == 1;
	}

	/** Os cartões de algumas contas (as que não estão na comunidade ficam de fora). */
	Map<Long, Cartao> cartoes(Collection<Long> contas) {
		Map<Long, Cartao> mapa = new HashMap<>();
		if (contas.isEmpty()) {
			return mapa;
		}
		lista(new Sql(CARTAO + " where m.conta_id in (:contas)").com("contas", contas)).forEach(r -> {
			Cartao c = cartao(r);
			mapa.put(c.contaId(), c);
		});
		return mapa;
	}

	/**
	 * Destas contas, as que o leitor vê na comunidade: na mesma que ele (a de todos ou a das contas de teste), o perfil à
	 * vista de todos, sem denúncia dele e sem bloqueio entre os dois.
	 */
	Set<Long> quemVe(Collection<Long> contas, Long leitor) {
		if (contas.isEmpty()) {
			return Set.of();
		}
		Sql sql = new Sql("select m.conta_id from comunidade_membro m where m.conta_id in (:contas)").com("contas", contas);
		mesmaComunidade(sql, "m.comunidade", leitor);
		membroVisivel(sql, "m", leitor);
		return ids(sql);
	}

	/** O leitor vê este post no mural. */
	boolean vePost(long post, Long leitor) {
		Sql sql = new Sql("select count(*) from comunidade_post p where p.id = :post").com("post", post);
		mesmaComunidade(sql, "p.comunidade", leitor);
		postVisivel(sql, "p", leitor);
		return numero(sql) > 0;
	}

	/**
	 * Alguns líderes da comunidade ao acaso (os que aceitaram os combinados e que o leitor vê), sem o próprio leitor.
	 */
	List<Cartao> aoAcaso(String comunidade, Long leitor, int quantos) {
		Sql sql = new Sql(CARTAO + " where m.comunidade = :comunidade and m.aceitou_regras_em is not null and c.ativa and m.conta_id <> :sem")
			.com("comunidade", comunidade)
			.com("sem", leitor);
		membroVisivel(sql, "m", leitor);
		sql.mais("order by random() limit :quantos").com("quantos", quantos);
		return lista(sql).stream().map(this::cartao).toList();
	}

	/**
	 * Tira quem é só mentor de uma contagem de líderes (c: a conta). O mentor que também é líder, porque fez o diagnóstico ou se cadastrou
	 * pelo app, conta como os outros.
	 */
	static final String SEM_QUEM_E_SO_MENTOR = """
			 and (c.cadastro_pelo_app
			      or not exists (select 1 from mentor_acesso ma where ma.email = c.email and ma.ativo)
			      or exists (select 1 from diagnostico d where d.status = 'CONCLUIDO' and lower(d.email) = c.email))
			""";

	/** Quantos líderes estão na comunidade (os que aceitaram os combinados, com a conta ativa), sem quem é só mentor. */
	long lideres(String comunidade) {
		return numero(new Sql("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.comunidade = :comunidade and m.aceitou_regras_em is not null and c.ativa
				""" + SEM_QUEM_E_SO_MENTOR).com("comunidade", comunidade));
	}

	/** Quantos líderes da comunidade (sem quem é só mentor) escreveram ou reagiram desde a data. */
	long ativos(String comunidade, Instant desde) {
		return numero(new Sql("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.comunidade = :comunidade and m.aceitou_regras_em is not null and c.ativa
				""" + SEM_QUEM_E_SO_MENTOR + """
				  and (exists (select 1 from comunidade_post p
				               where p.autor_id = m.conta_id and p.comunidade = :comunidade and p.criado_em >= :desde)
				    or exists (select 1 from comunidade_resposta r join comunidade_post p on p.id = r.post_id
				               where r.autor_id = m.conta_id and p.comunidade = :comunidade and r.criado_em >= :desde)
				    or exists (select 1 from comunidade_reacao x where x.conta_id = m.conta_id and x.criado_em >= :desde))
				""").com("comunidade", comunidade).com("desde", desde));
	}

	/** As comunidades que têm membros (para a equipe escolher). */
	@SuppressWarnings("unchecked")
	List<String> comunidadesComMembros() {
		return em.createNativeQuery("select distinct comunidade from comunidade_membro").getResultList();
	}

	/** Das contas dadas, as que estão hoje na comunidade, com a conta ativa (quem recebe os avisos dela). */
	Set<Long> naComunidade(Collection<Long> contas, String comunidade) {
		if (contas.isEmpty()) {
			return Set.of();
		}
		return ids(new Sql("""
				select m.conta_id from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.conta_id in (:contas) and m.comunidade = :comunidade and c.ativa
				""").com("contas", contas).com("comunidade", comunidade));
	}

	// ------------------------------------------------------------------ mural

	/**
	 * Uma página do mural (quantos: o tamanho da página mais um, para saber se há mais), do mais novo ao mais antigo.
	 * semFixados: no mural inteiro o fixado vai para o alto e não entra na sequência.
	 */
	List<PostDaComunidade> mural(String comunidade, Long leitor, Filtro filtro, boolean semFixados, Cursor antes, int quantos) {
		Sql sql = new Sql("select p.* from comunidade_post p where p.comunidade = :comunidade").com("comunidade", comunidade);
		postVisivel(sql, "p", leitor);
		if (filtro.filtro() != null) {
			switch (filtro.filtro()) {
				case "minhas" -> sql.e("p.autor_id = :leitor");
				case "respostas" -> sql.e("p.autor_id is distinct from :leitor").e("""
						exists (select 1 from comunidade_resposta r
						        where r.post_id = p.id and r.autor_id = :leitor and r.apagado_em is null and r.oculto_em is null)""");
				case "conversas-que-sigo" -> sql.e("exists (select 1 from comunidade_seguindo s where s.post_id = p.id and s.conta_id = :leitor)");
				case "conteudos-que-sigo" -> sql.e("p.conteudo in (select cs.conteudo from comunidade_conteudo_seguido cs where cs.conta_id = :leitor)");
				default -> throw new IllegalArgumentException(filtro.filtro());
			}
			sql.com("leitor", leitor);
		}
		if (filtro.conteudo() != null) {
			sql.e("p.conteudo = :conteudo").com("conteudo", filtro.conteudo());
		}
		if (filtro.semResposta()) {
			sql.e("p.tipo = 'CONVERSA'").e("p.respostas = 0");
		}
		if (semFixados) {
			sql.e("not p.fixado");
		}
		if (antes != null) {
			sql.e("(p.criado_em, p.id) < (:antesEm, :antesId)").com("antesEm", antes.criadoEm()).com("antesId", antes.id());
		}
		sql.mais("order by p.criado_em desc, p.id desc limit :quantos").com("quantos", quantos);
		return posts(sql);
	}

	/** Os posts fixados da comunidade (o ritual da semana), do mais novo ao mais antigo. */
	List<PostDaComunidade> fixados(String comunidade, Long leitor) {
		Sql sql = new Sql("select p.* from comunidade_post p where p.comunidade = :comunidade and p.fixado").com("comunidade", comunidade);
		postVisivel(sql, "p", leitor);
		sql.mais("order by p.criado_em desc, p.id desc");
		return posts(sql);
	}

	/**
	 * As conversas que podem estar em alta (as mais quentes primeiro): de colegas, não fixadas, desde a data e com
	 * pontos suficientes. A escolha final é do {@link MuralDaComunidade#escolherEmAlta}.
	 */
	List<PostDaComunidade> candidatosEmAlta(String comunidade, Long leitor, Instant desde, int quantos) {
		Sql sql = new Sql("""
				select p.* from comunidade_post p
				where p.comunidade = :comunidade and p.tipo = 'CONVERSA' and not p.fixado
				  and p.autor_id <> :leitor and p.criado_em >= :desde and p.respostas * :peso + p.ajudou >= :pontos""")
			.com("comunidade", comunidade)
			.com("leitor", leitor)
			.com("desde", desde)
			.com("peso", RegrasDaComunidade.PESO_DA_RESPOSTA)
			.com("pontos", RegrasDaComunidade.PONTOS_EM_ALTA);
		postVisivel(sql, "p", leitor);
		sql.mais("order by p.respostas * :peso + p.ajudou desc, p.criado_em desc, p.id desc limit :quantos").com("quantos", quantos);
		return posts(sql);
	}

	/** As conversas que um líder começou nesta comunidade, das mais novas para as mais antigas. */
	List<PostDaComunidade> doAutor(String comunidade, Long autor, Long leitor, int quantos) {
		Sql sql = new Sql("select p.* from comunidade_post p where p.comunidade = :comunidade and p.autor_id = :autor")
			.com("comunidade", comunidade)
			.com("autor", autor);
		postVisivel(sql, "p", leitor);
		sql.mais("order by p.criado_em desc, p.id desc limit :quantos").com("quantos", quantos);
		return posts(sql);
	}

	/** As respostas que um líder deu nesta comunidade, das mais novas para as mais antigas. */
	List<RespostaDaComunidade> respostasDoAutor(String comunidade, Long autor, Long leitor, int quantos) {
		Sql sql = new Sql("""
				select r.* from comunidade_resposta r join comunidade_post p on p.id = r.post_id
				where p.comunidade = :comunidade and r.autor_id = :autor""").com("comunidade", comunidade).com("autor", autor);
		postVisivel(sql, "p", leitor);
		respostaVisivel(sql, "r", leitor);
		sql.mais("order by r.criado_em desc, r.id desc limit :quantos").com("quantos", quantos);
		return respostas(sql);
	}

	/** As respostas de uma conversa, das mais antigas para as mais novas (sem as de um fio que saiu). */
	List<RespostaDaComunidade> respostasDoPost(Long post, Long leitor) {
		Sql sql = new Sql("select r.* from comunidade_resposta r where r.post_id = :post").com("post", post);
		respostaVisivel(sql, "r", leitor);
		sql.mais("order by r.criado_em, r.id");
		return respostas(sql);
	}

	/** Quantas respostas o leitor vê em cada conversa (as sem nenhuma ficam de fora): para quem tem bloqueios. */
	@SuppressWarnings("unchecked")
	Map<Long, Integer> respostasQueVe(Collection<Long> posts, Long leitor) {
		Map<Long, Integer> mapa = new HashMap<>();
		if (posts.isEmpty()) {
			return mapa;
		}
		Sql sql = new Sql("select r.post_id, count(*) from comunidade_resposta r where r.post_id in (:posts)").com("posts", posts);
		respostaVisivel(sql, "r", leitor);
		sql.mais("group by r.post_id");
		((List<Object[]>) sql.query(em, null).getResultList())
			.forEach(l -> mapa.put(((Number) l[0]).longValue(), ((Number) l[1]).intValue()));
		return mapa;
	}

	/** Reconta as respostas da conversa (as que aparecem). Devolve o total. */
	int recontarRespostas(Long post) {
		Sql sql = new Sql("""
				update comunidade_post p
				set respostas = (select count(*) from comunidade_resposta r where r.post_id = p.id""");
		respostaVisivel(sql, "r", null);
		sql.mais(") where p.id = :post returning p.respostas").com("post", post);
		return (int) numero(sql);
	}

	/** A conversa teve uma resposta agora (a busca ordena pela atividade mais recente). */
	void marcarAtividade(Long post, Instant agora) {
		em.createNativeQuery("update comunidade_post set ultima_atividade_em = greatest(ultima_atividade_em, :agora) where id = :post")
			.setParameter("agora", agora)
			.setParameter("post", post)
			.executeUpdate();
	}

	// ------------------------------------------------------------------ reações

	/** Marca a reação; falso se já estava marcada. alvo: POST ou RESPOSTA; tipo: AJUDOU ou APOIO. */
	boolean reagir(Long conta, String alvo, Long alvoId, String tipo, Instant agora) {
		return em.createNativeQuery("""
				insert into comunidade_reacao (conta_id, alvo, alvo_id, tipo, criado_em) values (:conta, :alvo, :id, :tipo, :agora)
				on conflict do nothing
				""")
			.setParameter("conta", conta)
			.setParameter("alvo", alvo)
			.setParameter("id", alvoId)
			.setParameter("tipo", tipo)
			.setParameter("agora", agora)
			.executeUpdate() == 1;
	}

	/** Desmarca a reação; falso se não estava marcada. */
	boolean desfazerReacao(Long conta, String alvo, Long alvoId) {
		return em.createNativeQuery("delete from comunidade_reacao where conta_id = :conta and alvo = :alvo and alvo_id = :id")
			.setParameter("conta", conta)
			.setParameter("alvo", alvo)
			.setParameter("id", alvoId)
			.executeUpdate() == 1;
	}

	/** Reconta o "Ajudou" e o "Apoio" do post. Devolve [ajudou, apoio]. */
	int[] recontarReacoesDoPost(Long post) {
		Object[] r = (Object[]) em.createNativeQuery("""
				update comunidade_post p
				set ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'AJUDOU'),
				    apoio = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'APOIO')
				where p.id = :post
				returning p.ajudou, p.apoio
				""").setParameter("post", post).getSingleResult();
		return new int[] { ((Number) r[0]).intValue(), ((Number) r[1]).intValue() };
	}

	/** Reconta o "Ajudou" da resposta. Devolve o total. */
	int recontarReacoesDaResposta(Long resposta) {
		return (int) numero(new Sql("""
				update comunidade_resposta r
				set ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'RESPOSTA' and x.alvo_id = r.id and x.tipo = 'AJUDOU')
				where r.id = :resposta
				returning r.ajudou""").com("resposta", resposta));
	}

	/** Onde uma conta participou: as conversas em que respondeu e os posts e as respostas em que reagiu. */
	record Participacao(Set<Long> conversas, Set<Long> posts, Set<Long> respostas) {
	}

	/** Onde a conta participou, para recontar os números dos colegas depois que ela sair ({@link #recontar}). */
	Participacao participacaoDe(Long conta) {
		return new Participacao(
				ids(new Sql("select distinct post_id from comunidade_resposta where autor_id = :conta").com("conta", conta)),
				ids(new Sql("select alvo_id from comunidade_reacao where conta_id = :conta and alvo = 'POST'").com("conta", conta)),
				ids(new Sql("select alvo_id from comunidade_reacao where conta_id = :conta and alvo = 'RESPOSTA'").com("conta", conta)));
	}

	/**
	 * Apaga do sino dos colegas os avisos das conversas que a conta escreveu: eles citam o texto dela (a chave é
	 * "comunidade:post:{id}:{dia}", de AvisosDaComunidade).
	 */
	void apagarAvisosDasConversasDe(Long conta) {
		em.createNativeQuery("""
				delete from portal_aviso a using comunidade_post p
				where p.autor_id = :conta and a.tipo = 'COMUNIDADE' and a.chave like 'comunidade:post:' || p.id || ':%'
				""").setParameter("conta", conta).executeUpdate();
	}

	/** Reconta os números das conversas, dos posts e das respostas dados (os que saíram junto com a conta são pulados). */
	void recontar(Participacao p) {
		if (!p.conversas().isEmpty()) {
			Sql sql = new Sql("""
					update comunidade_post p
					set respostas = (select count(*) from comunidade_resposta r where r.post_id = p.id""");
			respostaVisivel(sql, "r", null);
			sql.mais(") where p.id in (:posts)").com("posts", p.conversas()).query(em, null).executeUpdate();
		}
		if (!p.posts().isEmpty()) {
			new Sql("""
					update comunidade_post p
					set ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'AJUDOU'),
					    apoio = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'APOIO')
					where p.id in (:posts)""").com("posts", p.posts()).query(em, null).executeUpdate();
		}
		if (!p.respostas().isEmpty()) {
			new Sql("""
					update comunidade_resposta r
					set ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'RESPOSTA' and x.alvo_id = r.id and x.tipo = 'AJUDOU')
					where r.id in (:respostas)""").com("respostas", p.respostas()).query(em, null).executeUpdate();
		}
	}

	/** Dos alvos dados, os que a conta marcou. */
	Set<Long> reagidos(Long conta, String alvo, Collection<Long> alvos) {
		if (alvos.isEmpty()) {
			return Set.of();
		}
		return ids(new Sql("select alvo_id from comunidade_reacao where conta_id = :conta and alvo = :alvo and alvo_id in (:alvos)")
			.com("conta", conta)
			.com("alvo", alvo)
			.com("alvos", alvos));
	}

	// ------------------------------------------------------------------ seguir

	void seguir(Long conta, Long post, Instant agora) {
		em.createNativeQuery("insert into comunidade_seguindo (conta_id, post_id, desde) values (:conta, :post, :agora) on conflict do nothing")
			.setParameter("conta", conta)
			.setParameter("post", post)
			.setParameter("agora", agora)
			.executeUpdate();
	}

	void deixarDeSeguir(Long conta, Long post) {
		em.createNativeQuery("delete from comunidade_seguindo where conta_id = :conta and post_id = :post")
			.setParameter("conta", conta)
			.setParameter("post", post)
			.executeUpdate();
	}

	/** Das conversas dadas, as que a conta segue. */
	Set<Long> seguidos(Long conta, Collection<Long> posts) {
		if (posts.isEmpty()) {
			return Set.of();
		}
		return ids(new Sql("select post_id from comunidade_seguindo where conta_id = :conta and post_id in (:posts)")
			.com("conta", conta)
			.com("posts", posts));
	}

	/** Quem segue a conversa. */
	List<Long> seguidores(Long post) {
		return new ArrayList<>(ids(new Sql("select conta_id from comunidade_seguindo where post_id = :post").com("post", post)));
	}

	void seguirConteudo(Long conta, String conteudo, Instant agora) {
		em.createNativeQuery("""
				insert into comunidade_conteudo_seguido (conta_id, conteudo, desde) values (:conta, :conteudo, :agora)
				on conflict do nothing
				""").setParameter("conta", conta).setParameter("conteudo", conteudo).setParameter("agora", agora).executeUpdate();
	}

	void deixarDeSeguirConteudo(Long conta, String conteudo) {
		em.createNativeQuery("delete from comunidade_conteudo_seguido where conta_id = :conta and conteudo = :conteudo")
			.setParameter("conta", conta)
			.setParameter("conteudo", conteudo)
			.executeUpdate();
	}

	/** Os conteúdos que a conta segue, o mais recente primeiro. */
	@SuppressWarnings("unchecked")
	List<String> conteudosQueSegue(Long conta) {
		return em.createNativeQuery("select conteudo from comunidade_conteudo_seguido where conta_id = :conta order by desde desc, conteudo")
			.setParameter("conta", conta)
			.getResultList();
	}

	/** Quem segue o conteúdo (de todas as comunidades: quem avisa filtra a comunidade). */
	List<Long> seguidoresDoConteudo(String conteudo) {
		return new ArrayList<>(
				ids(new Sql("select conta_id from comunidade_conteudo_seguido where conteudo = :conteudo").com("conteudo", conteudo)));
	}

	void dispensar(Long conta, String conteudo, Instant agora) {
		em.createNativeQuery("""
				insert into comunidade_sugestao_dispensada (conta_id, conteudo, em) values (:conta, :conteudo, :agora)
				on conflict do nothing
				""").setParameter("conta", conta).setParameter("conteudo", conteudo).setParameter("agora", agora).executeUpdate();
	}

	void desfazerDispensa(Long conta, String conteudo) {
		em.createNativeQuery("delete from comunidade_sugestao_dispensada where conta_id = :conta and conteudo = :conteudo")
			.setParameter("conta", conta)
			.setParameter("conteudo", conteudo)
			.executeUpdate();
	}

	/** As sugestões que a conta dispensou, a mais recente primeiro. */
	@SuppressWarnings("unchecked")
	List<String> dispensadas(Long conta) {
		return em.createNativeQuery("select conteudo from comunidade_sugestao_dispensada where conta_id = :conta order by em desc, conteudo")
			.setParameter("conta", conta)
			.getResultList();
	}

	// ------------------------------------------------------------------ conteúdo

	/** Quantos líderes da comunidade têm tempo assistido no conteúdo. */
	long lideresNoConteudo(String comunidade, String conteudo) {
		return numero(new Sql("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.comunidade = :comunidade and c.ativa
				  and exists (select 1 from portal_uso u where u.conta_id = m.conta_id and u.conteudo = :conteudo and u.segundos > 0)
				""").com("comunidade", comunidade).com("conteudo", conteudo));
	}

	/** As conversas sobre o conteúdo nesta comunidade e quantas estão sem resposta: [conversas, semResposta]. */
	long[] conversasDoConteudo(String comunidade, String conteudo, Long leitor) {
		Sql sql = new Sql("""
				select count(*), count(*) filter (where p.respostas = 0) from comunidade_post p
				where p.comunidade = :comunidade and p.conteudo = :conteudo and p.tipo = 'CONVERSA'""")
			.com("comunidade", comunidade)
			.com("conteudo", conteudo);
		postVisivel(sql, "p", leitor);
		Object[] r = (Object[]) sql.query(em, null).getSingleResult();
		return new long[] { ((Number) r[0]).longValue(), ((Number) r[1]).longValue() };
	}

	/** Quem escreveu sobre o conteúdo nesta comunidade (e ainda está nela), o mais recente primeiro. */
	@SuppressWarnings("unchecked")
	List<Long> rostos(String comunidade, String conteudo, Long leitor, int quantos) {
		Sql sql = new Sql("""
				select p.autor_id from comunidade_post p
				join comunidade_membro m on m.conta_id = p.autor_id
				join portal_conta c on c.id = p.autor_id
				where p.comunidade = :comunidade and p.conteudo = :conteudo and m.comunidade = :comunidade and c.ativa""")
			.com("comunidade", comunidade)
			.com("conteudo", conteudo);
		postVisivel(sql, "p", leitor);
		membroVisivel(sql, "m", leitor);
		sql.mais("group by p.autor_id order by max(p.criado_em) desc limit :quantos").com("quantos", quantos);
		List<Object> linhas = sql.query(em, null).getResultList();
		return linhas.stream().map(r -> ((Number) r).longValue()).toList();
	}

	// ------------------------------------------------------------------ busca

	/** Os líderes da comunidade (que o leitor vê) com todas as palavras no nome, na linha ou nos temas, por nome. */
	List<Cartao> buscarMembros(String comunidade, Long leitor, List<String> termos, int quantos) {
		return buscarMembros(comunidade, leitor, termos, null, quantos);
	}

	/** O mesmo, só entre estas contas (nulo: entre todas). */
	List<Cartao> buscarMembros(String comunidade, Long leitor, List<String> termos, Collection<Long> entre, int quantos) {
		if (entre != null && entre.isEmpty()) {
			return List.of();
		}
		Sql sql = new Sql(CARTAO + " where m.comunidade = :comunidade and m.aceitou_regras_em is not null and c.ativa").com("comunidade",
				comunidade);
		if (entre != null) {
			sql.e("m.conta_id in (:entre)").com("entre", entre);
		}
		membroVisivel(sql, "m", leitor);
		comTodas(sql, "m.busca", termos);
		sql.mais("order by c.nome, m.conta_id limit :quantos").com("quantos", quantos);
		return lista(sql).stream().map(this::cartao).toList();
	}

	long contarMembros(String comunidade, Long leitor, List<String> termos) {
		Sql sql = new Sql("""
				select count(*) from comunidade_membro m join portal_conta c on c.id = m.conta_id
				where m.comunidade = :comunidade and m.aceitou_regras_em is not null and c.ativa""").com("comunidade", comunidade);
		membroVisivel(sql, "m", leitor);
		comTodas(sql, "m.busca", termos);
		return numero(sql);
	}

	/**
	 * As conversas com todas as palavras no post (o texto e o nome de quem escreveu) ou numa resposta, a de atividade
	 * mais recente primeiro.
	 */
	List<PostDaComunidade> buscarConversas(String comunidade, Long leitor, List<String> termos, int quantos) {
		Sql sql = conversasQueCasam("select p.*", comunidade, leitor, termos);
		sql.mais("order by p.ultima_atividade_em desc, p.id desc limit :quantos").com("quantos", quantos);
		return posts(sql);
	}

	long contarConversas(String comunidade, Long leitor, List<String> termos) {
		return numero(conversasQueCasam("select count(*)", comunidade, leitor, termos));
	}

	/** As respostas das conversas dadas com alguma das palavras, das mais antigas para as mais novas. */
	List<RespostaDaComunidade> respostasQueCasam(Collection<Long> posts, Long leitor, List<String> termos) {
		if (posts.isEmpty() || termos.isEmpty()) {
			return List.of();
		}
		Sql sql = new Sql("select r.* from comunidade_resposta r where r.post_id in (:posts)").com("posts", posts);
		respostaVisivel(sql, "r", leitor);
		List<String> alguma = new java.util.ArrayList<>();
		for (int i = 0; i < termos.size(); i++) {
			alguma.add("r.busca like :termo" + i);
			sql.com("termo" + i, "%" + termos.get(i) + "%");
		}
		sql.e("(" + String.join(" or ", alguma) + ")");
		sql.mais("order by r.criado_em, r.id");
		return respostas(sql);
	}

	/**
	 * Cada palavra no post (o texto e o nome de quem escreveu) ou numa resposta que o leitor vê: as palavras podem estar
	 * espalhadas pela conversa ("silêncio reunião" acha o post que fala da reunião com a resposta que fala do silêncio).
	 */
	private Sql conversasQueCasam(String select, String comunidade, Long leitor, List<String> termos) {
		Sql sql = new Sql(select + " from comunidade_post p where p.comunidade = :comunidade").com("comunidade", comunidade);
		postVisivel(sql, "p", leitor);
		for (int i = 0; i < termos.size(); i++) {
			Sql naResposta = new Sql("select 1 from comunidade_resposta r where r.post_id = p.id");
			respostaVisivel(naResposta, "r", leitor);
			naResposta.e("r.busca like :termo" + i);
			sql.e("(p.busca like :termo" + i + " or exists (" + naResposta.texto + "))");
			sql.parametros.putAll(naResposta.parametros);
			sql.com("termo" + i, "%" + termos.get(i) + "%");
		}
		return sql;
	}

	/** Todas as palavras na coluna (as palavras já vêm normalizadas: só letras e números). */
	private static void comTodas(Sql sql, String coluna, List<String> termos) {
		for (int i = 0; i < termos.size(); i++) {
			sql.e(coluna + " like :termo" + i).com("termo" + i, "%" + termos.get(i) + "%");
		}
	}

	// ------------------------------------------------------------------ o que cada leitor vê

	/** O leitor denunciou o alvo (POST, RESPOSTA, PERFIL ou PERGUNTA) e não o vê mais. */
	boolean ocultoPara(Long leitor, String alvo, Long alvoId) {
		if (leitor == null) {
			return false;
		}
		return numero(new Sql("select count(*) from comunidade_oculto_para where conta_id = :conta and alvo = :alvo and alvo_id = :id")
			.com("conta", leitor)
			.com("alvo", alvo)
			.com("id", alvoId)) > 0;
	}

	/** Tudo de um tipo que o leitor denunciou e não vê mais. */
	Set<Long> ocultosPara(Long leitor, String alvo) {
		return ids(new Sql("select alvo_id from comunidade_oculto_para where conta_id = :conta and alvo = :alvo").com("conta", leitor)
			.com("alvo", alvo));
	}

	/** Quem denunciou o alvo e não o vê mais (os avisos dele não vão para essas pessoas). */
	Set<Long> quemOcultou(String alvo, Long alvoId) {
		return ids(new Sql("select conta_id from comunidade_oculto_para where alvo = :alvo and alvo_id = :id").com("alvo", alvo)
			.com("id", alvoId));
	}

	/**
	 * O que o leitor vê de um post (o alias p): nem apagado pelo autor, nem escondido de todos (por uma denúncia grave
	 * ou pela moderação), nem denunciado por ele. leitor nulo: o que todos veem.
	 */
	private static void postVisivel(Sql sql, String p, Long leitor) {
		sql.e(p + ".apagado_em is null").e(p + ".oculto_em is null");
		naoOcultoPara(sql, "POST", p + ".id", leitor);
		semBloqueio(sql, p + ".autor_id", leitor);
	}

	/**
	 * O que o leitor vê de uma resposta (o alias r): nem apagada, nem escondida de todos, nem denunciada por ele, nem
	 * ela nem a de cima (a resposta de cima que sai tira o fio inteiro). leitor nulo: o que todos veem.
	 */
	private static void respostaVisivel(Sql sql, String r, Long leitor) {
		sql.e(r + ".apagado_em is null").e(r + ".oculto_em is null");
		naoOcultoPara(sql, "RESPOSTA", r + ".id", leitor);
		semBloqueio(sql, r + ".autor_id", leitor);
		Sql pai = new Sql("select 1 from comunidade_resposta pai where pai.id = " + r + ".pai_id and pai.apagado_em is null and pai.oculto_em is null");
		naoOcultoPara(pai, "RESPOSTA", "pai.id", leitor);
		semBloqueio(pai, "pai.autor_id", leitor);
		sql.e("(" + r + ".pai_id is null or exists (" + pai.texto + "))");
		sql.parametros.putAll(pai.parametros);
	}

	/**
	 * Os líderes que o leitor vê (o alias m): o perfil nem escondido de todos (denúncia grave ou moderação) nem
	 * denunciado por ele.
	 */
	private static void membroVisivel(Sql sql, String m, Long leitor) {
		sql.e(m + ".oculto_em is null");
		naoOcultoPara(sql, "PERFIL", m + ".conta_id", leitor);
		semBloqueio(sql, m + ".conta_id", leitor);
	}

	/** E está na comunidade do leitor (a equipe, que só lê, está na de todos). */
	private static void mesmaComunidade(Sql sql, String coluna, Long leitor) {
		if (leitor == null) {
			return;
		}
		sql.e(coluna + " = coalesce((select eu.comunidade from comunidade_membro eu where eu.conta_id = :comunidadeDe), '"
				+ RegrasDaComunidade.ABERTA + "')").com("comunidadeDe", leitor);
	}

	/** E o leitor não denunciou o alvo (a coluna do id dele). */
	private static void naoOcultoPara(Sql sql, String alvo, String coluna, Long leitor) {
		if (leitor == null) {
			return;
		}
		sql.e("not exists (select 1 from comunidade_oculto_para op where op.conta_id = :ocultoPara and op.alvo = '" + alvo
				+ "' and op.alvo_id = " + coluna + ")").com("ocultoPara", leitor);
	}

	/**
	 * E nenhum dos dois bloqueou o outro (a coluna da conta do autor ou do líder): o bloqueio vale nos dois sentidos.
	 * O autor nulo (a Pergunta de segunda) nunca está bloqueado.
	 */
	private static void semBloqueio(Sql sql, String coluna, Long leitor) {
		if (leitor == null) {
			return;
		}
		sql.e("not exists (select 1 from comunidade_bloqueio bl where (bl.conta_id = :bloqueioDe and bl.bloqueado_id = " + coluna
				+ ") or (bl.bloqueado_id = :bloqueioDe and bl.conta_id = " + coluna + "))").com("bloqueioDe", leitor);
	}

	// ------------------------------------------------------------------ o bloqueio entre líderes

	/** Um dos dois bloqueou o outro (nos dois sentidos). */
	boolean bloqueio(Long a, Long b) {
		if (a == null || b == null || a.equals(b)) {
			return false;
		}
		return numero(new Sql("""
				select count(*) from comunidade_bloqueio
				where (conta_id = :a and bloqueado_id = :b) or (conta_id = :b and bloqueado_id = :a)""").com("a", a).com("b", b)) > 0;
	}

	/** Quem a conta bloqueou e quem a bloqueou: os avisos de um não chegam ao outro. */
	Set<Long> bloqueiosDe(Long conta) {
		return ids(new Sql("""
				select bloqueado_id from comunidade_bloqueio where conta_id = :conta
				union select conta_id from comunidade_bloqueio where bloqueado_id = :conta""").com("conta", conta));
	}

	void bloquear(Long conta, Long alvo, Instant agora) {
		em.createNativeQuery("""
				insert into comunidade_bloqueio (conta_id, bloqueado_id, criado_em) values (:conta, :alvo, :agora)
				on conflict do nothing
				""").setParameter("conta", conta).setParameter("alvo", alvo).setParameter("agora", agora).executeUpdate();
	}

	void desbloquear(Long conta, Long alvo) {
		em.createNativeQuery("delete from comunidade_bloqueio where conta_id = :conta and bloqueado_id = :alvo")
			.setParameter("conta", conta)
			.setParameter("alvo", alvo)
			.executeUpdate();
	}

	/** Um líder que a pessoa bloqueou, para a lista de desbloquear (o nome e a foto vêm da conta do portal). */
	record Bloqueado(Cartao cartao, Instant desde) {
	}

	/** Quem a conta bloqueou nesta comunidade, o mais recente primeiro. */
	List<Bloqueado> bloqueadosPor(String comunidade, Long conta) {
		Sql sql = new Sql("""
				select m.conta_id, m.codigo, c.nome, m.linha, m.momento, c.foto, ma.mentor_id, bl.criado_em
				from comunidade_bloqueio bl
				join comunidade_membro m on m.conta_id = bl.bloqueado_id and m.comunidade = :comunidade
				join portal_conta c on c.id = m.conta_id
				left join mentor_acesso ma on ma.email = c.email and ma.ativo
				where bl.conta_id = :conta
				order by bl.criado_em desc""").com("conta", conta).com("comunidade", comunidade);
		List<Bloqueado> lista = new ArrayList<>();
		for (Object[] r : lista(sql)) {
			Instant desde = switch (r[7]) {
				case Instant i -> i;
				case java.time.OffsetDateTime o -> o.toInstant();
				case java.sql.Timestamp t -> t.toInstant();
				default -> throw new IllegalStateException("Data inesperada: " + r[7]);
			};
			lista.add(new Bloqueado(cartao(r), desde));
		}
		return lista;
	}

	// ------------------------------------------------------------------ apoio

	private static final String CARTAO = """
			select m.conta_id, m.codigo, c.nome, m.linha, m.momento, c.foto, ma.mentor_id
			from comunidade_membro m join portal_conta c on c.id = m.conta_id
			left join mentor_acesso ma on ma.email = c.email and ma.ativo""";

	/** r[6]: o cadastro do mentor (nulo para os outros). São poucos: cada um é lido uma vez por transação. */
	private Cartao cartao(Object[] r) {
		MentorPublico mentor = r[6] == null ? null : mentores.porId(((Number) r[6]).longValue()).orElse(null);
		return new Cartao(((Number) r[0]).longValue(), (String) r[1], mentor == null ? (String) r[2] : mentor.nome(), (String) r[3],
				(String) r[4], (String) r[5], mentor);
	}

	@SuppressWarnings("unchecked")
	private List<PostDaComunidade> posts(Sql sql) {
		return sql.query(em, PostDaComunidade.class).getResultList();
	}

	@SuppressWarnings("unchecked")
	private List<RespostaDaComunidade> respostas(Sql sql) {
		return sql.query(em, RespostaDaComunidade.class).getResultList();
	}

	@SuppressWarnings("unchecked")
	private List<Object[]> lista(Sql sql) {
		return sql.query(em, null).getResultList();
	}

	@SuppressWarnings("unchecked")
	private Set<Long> ids(Sql sql) {
		List<Object> linhas = sql.query(em, null).getResultList();
		Set<Long> ids = new HashSet<>();
		linhas.forEach(r -> ids.add(((Number) r).longValue()));
		return ids;
	}

	private long numero(Sql sql) {
		return ((Number) sql.query(em, null).getSingleResult()).longValue();
	}

	/** Um SQL montado aos pedaços, com os parâmetros. */
	private static final class Sql {

		private final StringBuilder texto = new StringBuilder();

		private final Map<String, Object> parametros = new LinkedHashMap<>();

		Sql(String inicio) {
			texto.append(inicio);
		}

		Sql e(String condicao) {
			texto.append("\n  and ").append(condicao);
			return this;
		}

		Sql mais(String trecho) {
			texto.append('\n').append(trecho);
			return this;
		}

		Sql com(String nome, Object valor) {
			parametros.put(nome, valor);
			return this;
		}

		Query query(EntityManager em, Class<?> classe) {
			Query q = classe == null ? em.createNativeQuery(texto.toString()) : em.createNativeQuery(texto.toString(), classe);
			parametros.forEach(q::setParameter);
			return q;
		}

	}

}
