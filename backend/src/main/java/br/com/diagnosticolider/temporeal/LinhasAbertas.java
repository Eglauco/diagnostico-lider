package br.com.diagnosticolider.temporeal;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.socket.CloseStatus;
import tools.jackson.databind.json.JsonMapper;

/**
 * Quem está com uma linha (WebSocket) aberta, e o caminho dos avisos até ela. O portal ({@link TempoReal}) e a mesa do Suporte
 * ({@link TempoRealDaMesa}) têm cada um as suas: um aviso da equipe nunca passa pela linha de um líder.
 */
abstract class LinhasAbertas {

	private static final Logger log = LoggerFactory.getLogger(LinhasAbertas.class);

	/** Linhas ao mesmo tempo por pessoa (celular, computador e algumas abas); a mais antiga sai para a nova entrar. */
	static final int POR_PESSOA = 8;

	/**
	 * A linha que saiu para outra entrar. O aparelho não abre outra na hora (tiraria a de alguém, que voltaria e tiraria a dele): ele
	 * consulta de tempos em tempos e volta quando a pessoa voltar a ele. O código também está em linha-ao-vivo.ts, no site, e
	 * em app/src/api/tempo-real.ts.
	 */
	static final CloseStatus LINHAS_DEMAIS = new CloseStatus(4008, "linhas demais");

	private final Map<Long, Set<Linha>> porConta = new ConcurrentHashMap<>();

	private final JsonMapper json;

	LinhasAbertas(JsonMapper json) {
		this.json = json;
	}

	/** A pessoa tem alguma linha aberta agora. */
	public boolean conectada(long conta) {
		Set<Linha> linhas = porConta.get(conta);
		return linhas != null && !linhas.isEmpty();
	}

	/** Quem está com alguma linha aberta agora. */
	public Set<Long> conectadas() {
		return Set.copyOf(porConta.keySet());
	}

	/** Manda um evento para as linhas abertas da pessoa, depois que a transação de agora confirmar. */
	public void avisar(long conta, Map<String, ?> evento) {
		if (!conectada(conta)) {
			return;
		}
		String texto = json.writeValueAsString(evento);
		depoisDeGravar(() -> List.copyOf(porConta.getOrDefault(conta, Set.of())).forEach(l -> l.mandar(texto)));
	}

	/** Manda o mesmo evento para todas as linhas abertas, depois que a transação de agora confirmar. */
	public void avisarTodas(Map<String, ?> evento) {
		if (porConta.isEmpty()) {
			return;
		}
		String texto = json.writeValueAsString(evento);
		depoisDeGravar(() -> todas().forEach(l -> l.mandar(texto)));
	}

	/** Fecha todas as linhas da pessoa: a senha mudou ou a conta saiu. */
	public void fechar(long conta) {
		depoisDeGravar(() -> List.copyOf(porConta.getOrDefault(conta, Set.of())).forEach(l -> l.fechar(CloseStatus.POLICY_VIOLATION)));
	}

	/** Fecha a linha deste acesso (saiu da conta neste aparelho). */
	public void fecharAcesso(String token) {
		if (token == null) {
			return;
		}
		depoisDeGravar(() -> todas().stream().filter(l -> token.equals(l.token())).forEach(l -> l.fechar(CloseStatus.POLICY_VIOLATION)));
	}

	// ------------------------------------------------------------------ o registro das linhas

	void entrou(Linha linha) {
		List<Linha> sobram = new ArrayList<>();
		porConta.compute(linha.conta(), (conta, atuais) -> {
			Set<Linha> novas = atuais == null ? ConcurrentHashMap.newKeySet() : atuais;
			novas.add(linha);
			// Contadas e tiradas juntas: muitas abas abrindo no mesmo instante nunca passam do limite.
			while (novas.size() > POR_PESSOA) {
				Linha antiga = novas.stream().filter(l -> l != linha).min(Comparator.comparing(Linha::desde)).orElseThrow();
				novas.remove(antiga);
				sobram.add(antiga);
			}
			return novas;
		});
		sobram.forEach(l -> l.fechar(LINHAS_DEMAIS));
	}

	/** Verdadeiro: era a última linha aberta desta pessoa. */
	boolean saiu(Linha linha) {
		AtomicBoolean ultima = new AtomicBoolean();
		porConta.computeIfPresent(linha.conta(), (conta, atuais) -> {
			boolean estava = atuais.remove(linha);
			ultima.set(estava && atuais.isEmpty());
			return atuais.isEmpty() ? null : atuais;
		});
		return ultima.get();
	}

	Collection<Linha> todas() {
		return porConta.values().stream().flatMap(Set::stream).toList();
	}

	/** Dentro de uma transação, só depois do commit: quem recebe o aviso já encontra o que mudou no banco. */
	private static void depoisDeGravar(Runnable passo) {
		if (!TransactionSynchronizationManager.isSynchronizationActive()) {
			passo.run();
			return;
		}
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				try {
					passo.run();
				}
				catch (RuntimeException e) {
					log.warn("Um aviso em tempo real não saiu (o aparelho descobre na próxima consulta)", e);
				}
			}
		});
	}

}
