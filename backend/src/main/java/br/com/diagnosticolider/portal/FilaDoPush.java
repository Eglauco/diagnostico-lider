package br.com.diagnosticolider.portal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * O push no banco (V54): os aparelhos de cada conta e o que foi decidido para cada aviso. Um aparelho só recebe enquanto o
 * acesso dele valer, pela mesma regra de {@link PortalService#pessoa}: não saiu, não venceu e a senha não foi trocada.
 */
@Repository
@Transactional
class FilaDoPush {

	/** O acesso do aparelho (d) ainda vale. */
	static final String ACESSO_VALE = """
			exists (select 1 from portal_acesso s join portal_conta c on c.id = s.conta_id
			         where s.id = d.acesso_id and s.conta_id = d.conta_id and s.encerrado_em is null and s.expira_em > :agora
			           and c.ativa and c.credenciais_em <= s.criado_em
			           and not exists (select 1 from usuario u
			                            where lower(u.email) = lower(c.email) and u.credenciais_em > s.criado_em))
			""";

	/**
	 * O aparelho (d) tem o app 1.1.0 ou mais novo, o primeiro com os canais das Mensagens: num app anterior, o Android não
	 * mostraria nada.
	 */
	static final String APP_COM_MENSAGENS = """
			case when d.versao ~ '^[0-9]{1,6}(\\.[0-9]{1,6}){0,3}$' then string_to_array(d.versao, '.')::int[] >= array[1, 1, 0] else false end
			""";

	/** Uma mensagem reservada para sair. vale: o aparelho ainda é desta pessoa e está ligado; lido: ela já viu no sino. */
	record Pendente(long id, long avisoId, long aparelhoId, long contaId, String token, String fuso, RegrasDoPush.Mensagem mensagem,
			int tentativas, Instant criadoEm, boolean vale, boolean lido) {
	}

	/** Uma mensagem que saiu e espera o recibo. */
	record SemRecibo(long id, long aparelhoId, String ticket, int tentativas, Instant enviadoEm) {
	}

	private final JdbcClient banco;

	FilaDoPush(JdbcClient banco) {
		this.banco = banco;
	}

	// ------------------------------------------------------------------ os aparelhos

	/**
	 * Liga o aparelho nesta conta (ou renova). O mesmo token em outra conta muda de dono: é o mesmo celular com outra
	 * pessoa. Um acesso tem um aparelho só: o token anterior dele, que o sistema trocou, sai.
	 */
	void ligar(long contaId, long acessoId, String token, String plataforma, String fuso, String versao, Instant agora) {
		banco.sql("""
				insert into portal_push_aparelho (conta_id, acesso_id, token, plataforma, fuso, versao, ativado_em, visto_em)
				values (:conta, :acesso, :token, :plataforma, :fuso, :versao, :agora, :agora)
				on conflict (token) do update
				   set conta_id = excluded.conta_id, acesso_id = excluded.acesso_id, plataforma = excluded.plataforma,
				       fuso = excluded.fuso, versao = excluded.versao, visto_em = excluded.visto_em,
				       ativado_em = case when portal_push_aparelho.conta_id <> excluded.conta_id
				                           or portal_push_aparelho.desligado_em is not null
				                         then excluded.ativado_em else portal_push_aparelho.ativado_em end,
				       desligado_em = null, motivo = null
				""")
			.param("conta", contaId)
			.param("acesso", acessoId)
			.param("token", token)
			.param("plataforma", plataforma)
			.param("fuso", fuso)
			.param("versao", versao)
			.param("agora", data(agora))
			.update();
		banco.sql("""
				update portal_push_aparelho set desligado_em = :agora, motivo = 'token trocado'
				 where acesso_id = :acesso and token <> :token and desligado_em is null
				""").param("agora", data(agora)).param("acesso", acessoId).param("token", token).update();
	}

	/** A pessoa desligou os avisos neste aparelho. */
	void desligar(long contaId, String token, Instant agora) {
		banco.sql("""
				update portal_push_aparelho set desligado_em = :agora, motivo = 'desligado no app'
				 where conta_id = :conta and token = :token and desligado_em is null
				""").param("agora", data(agora)).param("conta", contaId).param("token", token).update();
	}

	/** O app saiu do aparelho. Se ele voltou a se registrar depois do envio, o token está vivo e fica. */
	void saiu(long aparelhoId, Instant enviadoEm, Instant agora) {
		banco.sql("""
				update portal_push_aparelho set desligado_em = :agora, motivo = 'app fora do aparelho'
				 where id = :id and visto_em <= :enviado and desligado_em is null
				""").param("agora", data(agora)).param("id", aparelhoId).param("enviado", data(enviadoEm)).update();
	}

	/** Os fusos dos aparelhos ligados (o servidor decide em quais deles já é dia). */
	List<String> fusos() {
		return banco.sql("select distinct fuso from portal_push_aparelho where desligado_em is null").query(String.class).list();
	}

	// ------------------------------------------------------------------ do sino para a fila

	/**
	 * Os avisos que ainda não têm decisão, dos aparelhos nestes fusos: chegaram há pouco, depois de o aparelho ser ligado,
	 * e a pessoa não leu, não removeu nem viu no sino.
	 */
	List<RegrasDoPush.Candidato> candidatos(Collection<String> fusos, Instant agora, int limite) {
		return banco.sql("""
				select a.id, d.id as aparelho_id, a.tipo, a.chave, a.titulo, a.texto, a.link, a.conteudo, a.quando,
				       a.adiado_em is not null as adiado, coalesce(p.sino_sem, '') as sino_sem, coalesce(p.push_sem, '') as push_sem
				  from portal_push_aparelho d
				  join portal_aviso a on a.conta_id = d.conta_id
				  left join portal_preferencia p on p.conta_id = d.conta_id
				 where d.desligado_em is null and d.fuso in (:fusos)
				   and a.quando <= :agora and a.quando > :desde and a.quando > d.ativado_em
				   and (a.tipo <> 'CERTIFICADO' or a.quando <= :certificados)
				   and (a.tipo in (:tipos) or a.adiado_em is not null)
				   and a.lido_em is null and a.oculto_em is null and (a.expira_em is null or a.expira_em > :agora)
				   and (p.vistos_em is null or p.vistos_em < greatest(a.quando, a.criado_em))
				   and not exists (select 1 from portal_push e
				                    where e.aparelho_id = d.id and e.aviso_id = a.id and e.quando = a.quando)
				   and (a.tipo <> 'COMBINADO' or
				""" + APP_COM_MENSAGENS + ") and " + ACESSO_VALE + " order by d.id, a.quando, a.id limit :limite")
			.param("fusos", fusos)
			.param("agora", data(agora))
			.param("desde", data(agora.minus(RegrasDoPush.VALE_POR)))
			.param("certificados", data(agora.minus(RegrasDoPush.ESPERA_DO_CERTIFICADO)))
			.param("tipos", AssuntoDoPush.TIPOS.stream().map(Enum::name).toList())
			.param("limite", limite)
			.query((rs, n) -> new RegrasDoPush.Candidato(rs.getLong("id"), rs.getLong("aparelho_id"),
					TipoDeAviso.valueOf(rs.getString("tipo")), rs.getString("chave"), rs.getString("titulo"), rs.getString("texto"),
					rs.getString("link"), rs.getString("conteudo"), instante(rs, "quando"), rs.getBoolean("adiado"),
					categorias(rs.getString("sino_sem")), PreferenciaPortal.assuntos(rs.getString("push_sem"))))
			.list();
	}

	/** Quantos avisos da comunidade cada aparelho já recebeu desde o começo do dia. */
	Map<Long, Integer> conversasDesde(Collection<Long> aparelhos, Instant desde) {
		Map<Long, Integer> mapa = new HashMap<>();
		if (aparelhos.isEmpty()) {
			return mapa;
		}
		banco.sql("""
				select aparelho_id, count(*) as quantas from portal_push
				 where aparelho_id in (:aparelhos) and criado_em >= :desde and canal = :canal and not resumo
				   and situacao in ('PENDENTE', 'ENVIADO', 'ENTREGUE')
				 group by aparelho_id
				""")
			.param("aparelhos", aparelhos)
			.param("desde", data(desde))
			.param("canal", AssuntoDoPush.COMUNIDADE.canal())
			.query((org.springframework.jdbc.core.RowCallbackHandler) rs -> mapa.put(rs.getLong("aparelho_id"), rs.getInt("quantas")));
		return mapa;
	}

	/** Guarda as decisões de um aparelho. Duas instâncias do servidor ao mesmo tempo: a segunda não repete. */
	void guardar(List<RegrasDoPush.Decisao> decisoes, Instant agora) {
		for (RegrasDoPush.Decisao d : decisoes) {
			RegrasDoPush.Mensagem m = d.mensagem();
			banco.sql("""
					insert into portal_push (aviso_id, aparelho_id, quando, situacao, motivo, canal, titulo, texto, url, resumo,
					                         proxima_em, criado_em)
					values (:aviso, :aparelho, :quando, :situacao, :motivo, :canal, :titulo, :texto, :url, :resumo, :agora, :agora)
					on conflict (aviso_id, aparelho_id, quando) do nothing
					""")
				.param("aviso", d.candidato().avisoId())
				.param("aparelho", d.candidato().aparelhoId())
				.param("quando", data(d.candidato().quando()))
				.param("situacao", m == null ? "DISPENSADO" : "PENDENTE")
				.param("motivo", d.motivo())
				.param("canal", m == null ? null : m.canal())
				.param("titulo", m == null ? null : m.titulo())
				.param("texto", m == null ? null : m.texto())
				.param("url", m == null ? null : m.url())
				.param("resumo", m != null && m.resumo())
				.param("agora", data(agora))
				.update();
		}
	}

	// ------------------------------------------------------------------ o envio

	/**
	 * Reserva as próximas mensagens até uma hora (se o servidor cair no meio, elas voltam sozinhas depois dela). Outra
	 * instância pula as que esta pegou.
	 */
	List<Pendente> reservar(Instant agora, Instant ate, int lote) {
		List<Long> ids = banco.sql("""
				with proximas as (
				    select id from portal_push where situacao = 'PENDENTE' and aviso_id is not null and proxima_em <= :agora
				     order by proxima_em, id limit :lote for update skip locked)
				update portal_push p set tentativas = p.tentativas + 1, proxima_em = :ate
				  from proximas where p.id = proximas.id
				returning p.id
				""").param("agora", data(agora)).param("lote", lote).param("ate", data(ate)).query(Long.class).list();
		if (ids.isEmpty()) {
			return List.of();
		}
		return banco.sql("""
				select p.*, a.conta_id, d.token, d.fuso,
				       (not p.resumo and (a.lido_em is not null or a.oculto_em is not null)) as lido,
				       (d.conta_id = a.conta_id and d.desligado_em is null and
				""" + ACESSO_VALE + """
				       ) as vale
				  from portal_push p
				  join portal_aviso a on a.id = p.aviso_id
				  join portal_push_aparelho d on d.id = p.aparelho_id
				 where p.id in (:ids)
				 order by p.id
				""")
			.param("agora", data(agora))
			.param("ids", ids)
			.query((rs, n) -> new Pendente(rs.getLong("id"), rs.getLong("aviso_id"), rs.getLong("aparelho_id"), rs.getLong("conta_id"),
					rs.getString("token"), rs.getString("fuso"),
					new RegrasDoPush.Mensagem(rs.getString("canal"), rs.getString("titulo"), rs.getString("texto"), rs.getString("url"),
							rs.getBoolean("resumo")),
					rs.getInt("tentativas"), instante(rs, "criado_em"), rs.getBoolean("vale"), rs.getBoolean("lido")))
			.list();
	}

	/** O serviço aceitou. Sem ticket (o push de desenvolvimento), não há recibo para esperar. */
	void enviado(long id, String ticket, Instant agora) {
		banco.sql("""
				update portal_push set situacao = 'ENVIADO', motivo = null, ticket = cast(:ticket as varchar), enviado_em = :agora,
				       conferido_em = case when cast(:ticket as varchar) is null then :agora end
				 where id = :id
				""").param("ticket", ticket).param("agora", data(agora)).param("id", id).update();
	}

	void entregue(long id, Instant agora) {
		banco.sql("update portal_push set situacao = 'ENTREGUE', conferido_em = :agora where id = :id")
			.param("agora", data(agora))
			.param("id", id)
			.update();
	}

	void falhou(long id, String motivo, Instant agora) {
		encerrar(id, "FALHOU", motivo, agora);
	}

	void dispensar(long id, String motivo, Instant agora) {
		encerrar(id, "DISPENSADO", motivo, agora);
	}

	private void encerrar(long id, String situacao, String motivo, Instant agora) {
		banco.sql("update portal_push set situacao = :situacao, motivo = :motivo, conferido_em = :agora where id = :id")
			.param("situacao", situacao)
			.param("motivo", motivo == null || motivo.length() <= 200 ? motivo : motivo.substring(0, 200))
			.param("agora", data(agora))
			.param("id", id)
			.update();
	}

	/**
	 * Volta para a fila até uma hora. contar: falso quando não foi uma tentativa (só era noite para a pessoa). Numa conversa em
	 * que outra mensagem já espera neste aparelho, não volta: a outra conta tudo.
	 */
	void voltar(long id, Instant em, String motivo, boolean contar) {
		int voltou = banco.sql("""
				update portal_push p set situacao = 'PENDENTE', proxima_em = :em, motivo = :motivo, ticket = null,
				       tentativas = tentativas - :desconto
				 where p.id = :id
				   and not exists (select 1 from portal_push o
				                    where (o.conversa_id = p.conversa_id or o.atendimento_id = p.atendimento_id) and o.aparelho_id = p.aparelho_id
				                      and o.situacao = 'PENDENTE' and o.id <> p.id)
				""").param("em", data(em)).param("motivo", motivo).param("desconto", contar ? 0 : 1).param("id", id).update();
		if (voltou == 0) {
			dispensar(id, "outra mensagem já espera", em);
		}
	}

	/** A falha é passageira: tenta de novo mais tarde, cada vez mais longe, até desistir. */
	void tentarDeNovo(long id, int tentativas, String erro, Instant agora) {
		if (tentativas >= RegrasDoPush.TENTATIVAS) {
			falhou(id, "desistiu depois de " + tentativas + " tentativas: " + erro, agora);
			return;
		}
		// Um pouco de acaso: as mensagens que falharam juntas não voltam todas no mesmo segundo.
		long espera = (long) (RegrasDoPush.espera(tentativas).toMillis() * (1 + ThreadLocalRandom.current().nextDouble(0.25)));
		voltar(id, agora.plusMillis(espera), erro, true);
	}

	// ------------------------------------------------------------------ os recibos

	/** Os que saíram até uma hora e ainda não têm recibo, a partir de um id (página por página). */
	List<SemRecibo> semRecibo(Instant enviadosAte, long depoisDe, int limite) {
		return banco.sql("""
				select id, aparelho_id, ticket, tentativas, enviado_em from portal_push
				 where situacao = 'ENVIADO' and conferido_em is null and enviado_em <= :ate and id > :depois
				 order by id limit :limite
				""")
			.param("ate", data(enviadosAte))
			.param("depois", depoisDe)
			.param("limite", limite)
			.query((rs, n) -> new SemRecibo(rs.getLong("id"), rs.getLong("aparelho_id"), rs.getString("ticket"),
					rs.getInt("tentativas"), instante(rs, "enviado_em")))
			.list();
	}

	/** A Expo guarda o recibo por 24 horas: depois disso, o que não veio não vem mais. */
	void semResposta(long id, Instant agora) {
		banco.sql("update portal_push set conferido_em = :agora, motivo = 'sem recibo' where id = :id")
			.param("agora", data(agora))
			.param("id", id)
			.update();
	}

	// ------------------------------------------------------------------ os avisos que nascem com o app fechado

	/** As contas com aparelho ligado que estudaram neste intervalo (o certificado pode ter ficado pronto). */
	List<Long> estudaramEntre(Instant de, Instant ate) {
		return banco.sql("""
				select distinct d.conta_id from portal_push_aparelho d join portal_estado e on e.conta_id = d.conta_id
				 where d.desligado_em is null and e.atualizado_em > :de and e.atualizado_em <= :ate
				""").param("de", data(de)).param("ate", data(ate)).query(Long.class).list();
	}

	/** As contas com aparelho ligado que pediram para lembrar deste conteúdo e ainda não têm o aviso da estreia. */
	List<Long> esperandoEstreia(String conteudo) {
		return banco.sql("""
				select distinct d.conta_id from portal_push_aparelho d join portal_estado e on e.conta_id = d.conta_id
				 where d.desligado_em is null and e.dados ~ :lembrete
				   and not exists (select 1 from portal_aviso a where a.conta_id = d.conta_id and a.chave = :chave)
				""")
			.param("lembrete", "\"lembretes\"\\s*:\\s*\\[[^]]*\"" + conteudo + "\"")
			.param("chave", "estreia:" + conteudo)
			.query(Long.class)
			.list();
	}

	// ------------------------------------------------------------------ a faxina

	/** Apaga as decisões antigas e os aparelhos que saíram faz tempo. Devolve quantas linhas. */
	int faxina(Instant decisoesAntes, Instant aparelhosAntes) {
		int decisoes = banco.sql("delete from portal_push where criado_em < :antes").param("antes", data(decisoesAntes)).update();
		int aparelhos = banco.sql("delete from portal_push_aparelho where desligado_em < :antes")
			.param("antes", data(aparelhosAntes))
			.update();
		return decisoes + aparelhos;
	}

	// ------------------------------------------------------------------ apoio

	private static OffsetDateTime data(Instant quando) {
		return quando.atOffset(ZoneOffset.UTC);
	}

	private static Instant instante(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime valor = rs.getObject(coluna, OffsetDateTime.class);
		return valor == null ? null : valor.toInstant();
	}

	private static Set<TipoDeAviso.Categoria> categorias(String nomes) {
		Set<TipoDeAviso.Categoria> sem = EnumSet.noneOf(TipoDeAviso.Categoria.class);
		for (TipoDeAviso.Categoria c : TipoDeAviso.Categoria.values()) {
			if (c.opcional() && ("," + nomes + ",").contains("," + c.name() + ",")) {
				sem.add(c);
			}
		}
		return sem;
	}

}
