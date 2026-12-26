package br.com.diagnosticolider.mensagens;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * As chaves gerais das Mensagens, que a equipe muda no painel: pausar tudo, os pedidos novos ou os links se aparecer um golpe em
 * massa, e quem pode começar uma conversa. Lidas a cada chamada, valem alguns segundos na memória.
 */
@Component
class ChavesGerais {

	/** Quem pode começar uma conversa: qualquer líder, ou só quem já se falou no mural. */
	enum QuemComeca {
		TODOS, JA_SE_FALARAM
	}

	record Geral(boolean ligadas, boolean pedidos, boolean links, QuemComeca quemComeca, Instant alteradoEm, String alteradoPor) {
	}

	private static final Duration VALE = Duration.ofSeconds(5);

	private record Lida(Geral geral, Instant quando) {
	}

	private final JdbcClient banco;

	private final Clock clock;

	private volatile Lida lida;

	ChavesGerais(JdbcClient banco, Clock clock) {
		this.banco = banco;
		this.clock = clock;
	}

	Geral agora() {
		Instant agora = clock.instant();
		Lida l = lida;
		if (l == null || l.quando().plus(VALE).isBefore(agora)) {
			l = new Lida(ler(), agora);
			lida = l;
		}
		return l.geral();
	}

	/** Muda só o que veio (nulo: fica como está). Duas pessoas da equipe mexendo ao mesmo tempo não desfazem uma à outra. */
	Geral trocar(Boolean ligadas, Boolean pedidos, Boolean links, QuemComeca quem, String usuario) {
		banco.sql("""
				update mensagem_geral
				   set ligadas = coalesce(cast(:ligadas as boolean), ligadas),
				       pedidos = coalesce(cast(:pedidos as boolean), pedidos),
				       links = coalesce(cast(:links as boolean), links),
				       quem_comeca = coalesce(cast(:quem as varchar), quem_comeca),
				       alterado_em = :agora, alterado_por = :usuario
				 where id = 1
				""")
			.param("ligadas", ligadas)
			.param("pedidos", pedidos)
			.param("links", links)
			.param("quem", quem == null ? null : quem.name())
			.param("agora", Colunas.data(clock.instant()))
			.param("usuario", usuario)
			.update();
		esquecer();
		return ler();
	}

	/** Agora e de novo depois do commit: quem leu no meio tempo guardou na memória as chaves de antes. */
	private void esquecer() {
		lida = null;
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					lida = null;
				}
			});
		}
	}

	private Geral ler() {
		return banco.sql("select * from mensagem_geral where id = 1")
			.query((rs, n) -> new Geral(rs.getBoolean("ligadas"), rs.getBoolean("pedidos"), rs.getBoolean("links"),
					QuemComeca.valueOf(rs.getString("quem_comeca")), Colunas.instante(rs, "alterado_em"), rs.getString("alterado_por")))
			.single();
	}

}
