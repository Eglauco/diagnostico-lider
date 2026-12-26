package br.com.diagnosticolider.comunidade;

import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** As consultas de "com quem falar" das Mensagens: quem já conversou no mural, os temas e os certificados dos dois. */
@Repository
class ConsultasDosLideres {

	/** Quem já trocou respostas com a pessoa. texto: o post (ou a resposta) de onde veio a última. */
	record NoMural(long conta, boolean euRespondi, boolean noMeuPost, String texto) {
	}

	/** Quem escolheu um tema. ajudou: quantas respostas dele ajudaram alguém no mural. */
	record ComTema(long conta, int ajudou, String sobre) {
	}

	/** Líderes que entram na conta dos temas (os que aceitaram as regras e estão à vista). */
	private static final int LIDERES_NOS_TEMAS = 5000;

	/** Um post ou uma resposta que está no ar. */
	private static final String POST_NO_AR = " p.apagado_em is null and p.oculto_em is null ";

	private static final String RESPOSTA_NO_AR = " r.apagado_em is null and r.oculto_em is null ";

	private final JdbcClient banco;

	ConsultasDosLideres(JdbcClient banco) {
		this.banco = banco;
	}

	/** A comunidade em que a conta está (sem perfil nela ainda: a de todos). */
	String comunidadeDe(long conta) {
		return banco.sql("select comunidade from comunidade_membro where conta_id = :conta")
			.param("conta", conta)
			.query(String.class)
			.optional()
			.orElse(RegrasDaComunidade.ABERTA);
	}

	boolean ativa(long conta) {
		return banco.sql("select ativa from portal_conta where id = :conta").param("conta", conta).query(Boolean.class).optional().orElse(false);
	}

	boolean bloqueou(long quem, long alvo) {
		return banco.sql("select exists (select 1 from comunidade_bloqueio where conta_id = :quem and bloqueado_id = :alvo)")
			.param("quem", quem)
			.param("alvo", alvo)
			.query(Boolean.class)
			.single();
	}

	/** Destas contas, as que a pessoa bloqueou. */
	Set<Long> bloqueadas(long quem, Collection<Long> alvos) {
		if (alvos.isEmpty()) {
			return Set.of();
		}
		return new HashSet<>(banco.sql("select bloqueado_id from comunidade_bloqueio where conta_id = :quem and bloqueado_id in (:alvos)")
			.param("quem", quem)
			.param("alvos", alvos)
			.query(Long.class)
			.list());
	}

	/**
	 * Quem respondeu às conversas da pessoa, quem teve uma conversa respondida por ela e quem respondeu a uma resposta dela (e o
	 * contrário): cada um uma vez, pela troca mais recente.
	 */
	List<NoMural> jaConversaram(long conta, int quantos) {
		return banco.sql("""
				select * from (
				    select distinct on (quem) quem, quando, eu_respondi, no_meu_post, texto from (
				        select r.autor_id as quem, r.criado_em as quando, false as eu_respondi, true as no_meu_post, p.texto
				          from comunidade_post p join comunidade_resposta r on r.post_id = p.id
				         where p.autor_id = :conta and""" + POST_NO_AR + "and" + RESPOSTA_NO_AR + """
				        union all
				        select p.autor_id, r.criado_em, true, false, p.texto
				          from comunidade_resposta r join comunidade_post p on p.id = r.post_id
				         where r.autor_id = :conta and""" + POST_NO_AR + "and" + RESPOSTA_NO_AR + """
				        union all
				        select f.autor_id, f.criado_em, false, false, r.texto
				          from comunidade_resposta r join comunidade_resposta f on f.pai_id = r.id
				         where r.autor_id = :conta and f.apagado_em is null and f.oculto_em is null and""" + RESPOSTA_NO_AR + """
				        union all
				        select r.autor_id, f.criado_em, true, false, r.texto
				          from comunidade_resposta f join comunidade_resposta r on r.id = f.pai_id
				         where f.autor_id = :conta and f.apagado_em is null and f.oculto_em is null and""" + RESPOSTA_NO_AR + """
				    ) x
				    where quem is not null and quem <> :conta
				    order by quem, quando desc
				) y
				order by quando desc limit :quantos
				""")
			.param("conta", conta)
			.param("quantos", quantos)
			.query((rs, n) -> new NoMural(rs.getLong("quem"), rs.getBoolean("eu_respondi"), rs.getBoolean("no_meu_post"), rs.getString("texto")))
			.list();
	}

	boolean conversaram(long a, long b) {
		return banco.sql("""
				select exists (
				    select 1 from comunidade_resposta r join comunidade_post p on p.id = r.post_id
				     where ((p.autor_id = :a and r.autor_id = :b) or (p.autor_id = :b and r.autor_id = :a)) and""" + POST_NO_AR + "and" + RESPOSTA_NO_AR
				+ """
						) or exists (
						    select 1 from comunidade_resposta f join comunidade_resposta r on r.id = f.pai_id
						     where ((r.autor_id = :a and f.autor_id = :b) or (r.autor_id = :b and f.autor_id = :a))
						       and f.apagado_em is null and f.oculto_em is null and""" + RESPOSTA_NO_AR + ")")
			.param("a", a)
			.param("b", b)
			.query(Boolean.class)
			.single();
	}

	/**
	 * Os que têm este tema (normalizado) no perfil: quem mais ajudou no mural primeiro, depois quem escreveu há menos tempo. A coluna
	 * da busca também leva o nome e a linha: ela só encurta a lista, e quem confere o tema é a comparação de cada um.
	 */
	List<ComTema> doTema(String comunidade, String tema, long leitor, int quantos) {
		if (tema.isEmpty()) {
			return List.of();
		}
		return banco.sql("""
				select m.conta_id, m.sobre, m.temas,
				       (select count(*) from comunidade_resposta r where r.autor_id = m.conta_id and r.ajudou > 0 and""" + RESPOSTA_NO_AR + """
				) as ajudou
				  from comunidade_membro m join portal_conta c on c.id = m.conta_id
				 where m.comunidade = :comunidade and m.aceitou_regras_em is not null and m.oculto_em is null and c.ativa and m.conta_id <> :leitor
				   and m.temas <> '[]' and m.busca like :tema
				 order by ajudou desc, (select max(p.criado_em) from comunidade_post p where p.autor_id = m.conta_id) desc nulls last, m.conta_id
				 limit :quantos
				""")
			.param("comunidade", comunidade)
			.param("leitor", leitor)
			.param("tema", "%" + tema + "%")
			.param("quantos", quantos * 5)
			.query((rs, n) -> JsonDoPerfil.temas(rs.getString("temas")).stream().anyMatch(t -> TermosDaBusca.normalizar(t).equals(tema))
					? new ComTema(rs.getLong("conta_id"), rs.getInt("ajudou"), rs.getString("sobre"))
					: null)
			.list()
			.stream()
			.filter(Objects::nonNull)
			.toList();
	}

	/** Os temas de cada líder da comunidade. */
	List<List<String>> temasDeTodos(String comunidade) {
		return banco.sql("""
				select m.temas from comunidade_membro m join portal_conta c on c.id = m.conta_id
				 where m.comunidade = :comunidade and m.aceitou_regras_em is not null and m.oculto_em is null and c.ativa and m.temas <> '[]'
				 order by m.atualizado_em desc limit :limite
				""").param("comunidade", comunidade).param("limite", LIDERES_NOS_TEMAS).query(String.class).list().stream().map(JsonDoPerfil::temas).toList();
	}

	/** Os conteúdos em que os dois têm certificado (os endereços), os mais recentes primeiro. */
	List<String> certificadosDosDois(long a, long b) {
		return banco.sql("""
				select x.conteudo from portal_certificado x join portal_certificado y on y.conteudo = x.conteudo
				 where x.conta_id = :a and y.conta_id = :b
				 group by x.conteudo order by max(greatest(x.emitido_em, y.emitido_em)) desc limit 6
				""").param("a", a).param("b", b).query(String.class).list();
	}

	/** Quantas respostas da pessoa, no ar, ajudaram alguém. */
	int respostasQueAjudaram(long conta) {
		return banco.sql("""
				select count(*) from comunidade_resposta r join comunidade_post p on p.id = r.post_id
				 where r.autor_id = :conta and r.ajudou > 0 and""" + POST_NO_AR + "and" + RESPOSTA_NO_AR)
			.param("conta", conta)
			.query(Integer.class)
			.single();
	}

	/** O texto de cada post de líder que está no ar. */
	Map<Long, String> comecosDosPosts(Collection<Long> posts) {
		Map<Long, String> mapa = new HashMap<>();
		banco.sql("select p.id, p.texto from comunidade_post p where p.id in (:posts) and p.autor_id is not null and" + POST_NO_AR)
			.param("posts", posts)
			.query(rs -> {
				mapa.put(rs.getLong("id"), rs.getString("texto"));
			});
		return mapa;
	}

}
