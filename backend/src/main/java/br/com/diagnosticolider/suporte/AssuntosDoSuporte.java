package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.suporte.SuporteDtos.Assunto;
import br.com.diagnosticolider.suporte.SuporteDtos.AssuntoNoPainel;
import br.com.diagnosticolider.suporte.SuporteDtos.Dica;

/** Os assuntos que o líder escolhe num toque e as dicas de cada um. Mudam pouco: valem alguns segundos na memória. */
@Component
class AssuntosDoSuporte {

	private static final Duration VALE = Duration.ofSeconds(30);

	private record Lidos(List<Assunto> assuntos, Instant quando) {
	}

	private final JdbcClient banco;

	private final Clock clock;

	private volatile Lidos lidos;

	AssuntosDoSuporte(JdbcClient banco, Clock clock) {
		this.banco = banco;
		this.clock = clock;
	}

	/** Os que aparecem para o líder, em ordem. */
	List<Assunto> noAr() {
		Instant agora = clock.instant();
		Lidos l = lidos;
		if (l == null || l.quando().plus(VALE).isBefore(agora)) {
			l = new Lidos(todos().stream().filter(AssuntoNoPainel::ativo).map(a -> new Assunto(a.id(), a.nome(), a.icone(), a.dicas())).toList(), agora);
			lidos = l;
		}
		return l.assuntos();
	}

	/** O que o líder escolheu (vazio: nenhum, ou um que saiu do ar enquanto a tela estava aberta). */
	Optional<Assunto> escolhido(Long id) {
		return id == null ? Optional.empty() : noAr().stream().filter(a -> a.id() == id).findFirst();
	}

	/** Todos, com os que saíram do ar, e quantos atendimentos cada um já teve. */
	List<AssuntoNoPainel> todos() {
		Map<Long, List<Dica>> dicas = new HashMap<>();
		banco.sql("select assunto_id, pergunta, resposta, link, link_texto from suporte_dica order by assunto_id, ordem, id").query((rs, n) -> {
			dicas.computeIfAbsent(rs.getLong("assunto_id"), k -> new ArrayList<>())
				.add(new Dica(rs.getString("pergunta"), rs.getString("resposta"), rs.getString("link"), rs.getString("link_texto")));
			return n;
		}).list();
		return banco.sql("""
				select s.id, s.nome, s.icone, s.ativo, (select count(*) from suporte_atendimento a where a.assunto_id = s.id) as usos
				  from suporte_assunto s order by s.ordem, s.id
				""")
			.query((rs, n) -> new AssuntoNoPainel(rs.getLong("id"), rs.getString("nome"), rs.getString("icone"), rs.getBoolean("ativo"), rs.getInt("usos"),
					dicas.getOrDefault(rs.getLong("id"), List.of())))
			.list();
	}

	/** Agora e de novo depois do commit. */
	void esquecer() {
		lidos = null;
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					lidos = null;
				}
			});
		}
	}

}
