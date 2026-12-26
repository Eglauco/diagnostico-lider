package br.com.diagnosticolider.portal;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.portal.MensagensNoCelular.Origem;

/**
 * O push das conversas (as Mensagens entre líderes e o Suporte) no banco: a mesma tabela do push dos avisos (portal_push), com a
 * conversa no lugar do aviso, na coluna de cada origem. Uma linha esperando por conversa e aparelho: a mensagem seguinte entra nela. O
 * texto nunca fica aqui, só o número da última mensagem.
 */
@Repository
@Transactional
class FilaDasConversas {

	/** Uma conversa reservada para sair. vale: o aparelho ainda é desta pessoa e está ligado. */
	record Pendente(Origem origem, long id, long conversaId, long seq, long aparelhoId, long contaId, String token, String fuso, int tentativas,
			Instant criadoEm, boolean vale) {
	}

	private final JdbcClient banco;

	FilaDasConversas(JdbcClient banco) {
		this.banco = banco;
	}

	/**
	 * Põe a conversa na fila de cada aparelho da pessoa. em: quando ela pode sair; depois de alguns avisos sem abrir (seguidos),
	 * o próximo só sai um tempo (intervalo) depois do último. Devolve em quantos aparelhos entrou.
	 */
	int pedir(Origem origem, long conta, long conversa, long seq, long lidaAte, Instant em, int seguidos, Duration intervalo, Instant agora) {
		return banco.sql(na("""
				insert into portal_push (#, mensagem_seq, aparelho_id, quando, situacao, proxima_em, criado_em)
				select :conversa, :seq, d.id, :agora, 'PENDENTE',
				       greatest(cast(:em as timestamptz),
				                (select max(e.enviado_em) + make_interval(secs => :intervalo) from portal_push e
				                  where e.# = :conversa and e.aparelho_id = d.id and e.situacao in ('ENVIADO', 'ENTREGUE')
				                    and e.mensagem_seq > :lida
				                 having count(*) >= :seguidos)),
				       :agora
				  from portal_push_aparelho d left join portal_preferencia p on p.conta_id = d.conta_id
				 where d.conta_id = :conta and d.desligado_em is null and ',' || coalesce(p.push_sem, '') || ',' not like :sem
				   and\s""" + FilaDoPush.APP_COM_MENSAGENS + " and " + FilaDoPush.ACESSO_VALE + """
				on conflict (#, aparelho_id) where # is not null and situacao = 'PENDENTE' do update
				   set mensagem_seq = greatest(portal_push.mensagem_seq, excluded.mensagem_seq), criado_em = excluded.criado_em,
				       proxima_em = case when portal_push.tentativas = 0 then least(portal_push.proxima_em, excluded.proxima_em)
				                         else portal_push.proxima_em end
				""", origem))
			.param("conversa", conversa)
			.param("seq", seq)
			.param("conta", conta)
			.param("lida", lidaAte)
			.param("em", data(em))
			.param("seguidos", seguidos)
			.param("intervalo", (double) intervalo.toSeconds())
			.param("sem", "%," + origem.assunto.name() + ",%")
			.param("agora", data(agora))
			.update();
	}

	/** Reserva as próximas até uma hora. Outra instância pula as que esta pegou. */
	List<Pendente> reservar(Origem origem, Instant agora, Instant ate, int lote) {
		List<Long> ids = banco.sql(na("""
				with proximas as (
				    select id from portal_push where situacao = 'PENDENTE' and # is not null and proxima_em <= :agora
				     order by proxima_em, id limit :lote for no key update skip locked)
				update portal_push p set tentativas = p.tentativas + 1, proxima_em = :ate
				  from proximas where p.id = proximas.id
				returning p.id
				""", origem)).param("agora", data(agora)).param("lote", lote).param("ate", data(ate)).query(Long.class).list();
		if (ids.isEmpty()) {
			return List.of();
		}
		return banco.sql(na("""
				select p.id, p.# as conversa, p.mensagem_seq, p.aparelho_id, d.conta_id, d.token, d.fuso, p.tentativas, p.criado_em,
				       (d.desligado_em is null and
				""" + FilaDoPush.ACESSO_VALE + """
				       ) as vale
				  from portal_push p join portal_push_aparelho d on d.id = p.aparelho_id
				 where p.id in (:ids) order by p.id
				""", origem))
			.param("agora", data(agora))
			.param("ids", ids)
			.query((rs, n) -> new Pendente(origem, rs.getLong("id"), rs.getLong("conversa"), rs.getLong("mensagem_seq"), rs.getLong("aparelho_id"),
					rs.getLong("conta_id"), rs.getString("token"), rs.getString("fuso"), rs.getInt("tentativas"),
					rs.getObject("criado_em", OffsetDateTime.class).toInstant(), rs.getBoolean("vale")))
			.list();
	}

	/**
	 * O serviço aceitou o aviso, que contava até a mensagem "ate". Se chegou outra enquanto ele saía, ela ganha a própria espera.
	 */
	void enviado(Pendente p, long ate, String canal, String ticket, Instant agora, Instant proxima) {
		long chegou = ultima(p);
		banco.sql("""
				update portal_push set situacao = 'ENVIADO', motivo = null, canal = :canal, mensagem_seq = :ate, ticket = cast(:ticket as varchar),
				       enviado_em = :agora, conferido_em = case when cast(:ticket as varchar) is null then cast(:agora as timestamptz) end
				 where id = :id
				""")
			.param("canal", canal)
			.param("ate", ate)
			.param("ticket", ticket)
			.param("agora", data(agora))
			.param("id", p.id())
			.update();
		if (chegou > ate) {
			esperar(p, chegou, agora, proxima);
		}
	}

	/** Não era mais para tocar (a pessoa já leu, por exemplo). Uma mensagem que chegou depois disso ainda espera a vez. */
	void dispensar(Pendente p, String motivo, Instant agora, Instant proxima) {
		long chegou = ultima(p);
		banco.sql("update portal_push set situacao = 'DISPENSADO', motivo = :motivo, conferido_em = :agora where id = :id")
			.param("motivo", motivo)
			.param("agora", data(agora))
			.param("id", p.id())
			.update();
		if (chegou > p.seq()) {
			esperar(p, chegou, agora, proxima);
		}
	}

	private long ultima(Pendente p) {
		return banco.sql("select mensagem_seq from portal_push where id = :id for no key update").param("id", p.id()).query(Long.class).optional().orElse(p.seq());
	}

	private void esperar(Pendente p, long seq, Instant agora, Instant proxima) {
		banco.sql(na("""
				insert into portal_push (#, mensagem_seq, aparelho_id, quando, situacao, proxima_em, criado_em)
				values (:conversa, :seq, :aparelho, :agora, 'PENDENTE', :proxima, :agora)
				on conflict (#, aparelho_id) where # is not null and situacao = 'PENDENTE' do nothing
				""", p.origem()))
			.param("conversa", p.conversaId())
			.param("seq", seq)
			.param("aparelho", p.aparelhoId())
			.param("agora", data(agora))
			.param("proxima", data(proxima))
			.update();
	}

	/** O SQL com a coluna desta origem no lugar de cada # (o nome vem do enum, nunca de fora). */
	private static String na(String sql, Origem origem) {
		return sql.replace("#", origem.coluna);
	}

	private static OffsetDateTime data(Instant quando) {
		return quando.atOffset(ZoneOffset.UTC);
	}

}
