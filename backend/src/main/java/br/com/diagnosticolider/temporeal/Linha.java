package br.com.diagnosticolider.temporeal;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;

import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.PingMessage;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketMessage;
import org.springframework.web.socket.WebSocketSession;

/**
 * Uma linha aberta de uma pessoa. Quem grava nunca espera a rede de quem recebe: os avisos entram na fila da linha, e uma thread
 * virtual dela os manda, um por vez e na ordem. Quem não dá conta de receber (rede parada, 64 KB na fila) sai; ao voltar, o
 * aparelho pergunta o que perdeu.
 */
class Linha {

	private static final int FILA = 64 * 1024;

	/** Uma fala a cada quarto de segundo, no ritmo; de uma vez só, até estas. */
	private static final int FALAS_JUNTAS = 8;

	private static final long ENTRE_FALAS = 250;

	private final WebSocketSession sessao;

	private final long conta;

	private final String token;

	private final Instant desde;

	private final Executor carteiro;

	private final Deque<WebSocketMessage<?>> fila = new ArrayDeque<>();

	/** Quanto espera na fila, em letras. */
	private int esperando;

	private boolean mandando;

	private boolean fechada;

	private volatile Instant conferidaEm;

	/** Até onde as falas já gastaram a folga (ver podeFalar). */
	private Instant falouAte;

	Linha(WebSocketSession sessao, long conta, String token, Instant agora) {
		this(sessao, conta, token, agora, Thread::startVirtualThread);
	}

	Linha(WebSocketSession sessao, long conta, String token, Instant agora, Executor carteiro) {
		this.sessao = sessao;
		this.conta = conta;
		this.token = token;
		this.desde = agora;
		this.conferidaEm = agora;
		this.carteiro = carteiro;
	}

	void mandar(String texto) {
		mandar(new TextMessage(texto));
	}

	void ping() {
		mandar(new PingMessage());
	}

	private void mandar(WebSocketMessage<?> mensagem) {
		synchronized (fila) {
			if (fechada) {
				return;
			}
			if (esperando + mensagem.getPayloadLength() <= FILA) {
				fila.add(mensagem);
				esperando += mensagem.getPayloadLength();
				if (mandando) {
					return;
				}
				mandando = true;
				carteiro.execute(this::esvaziar);
				return;
			}
		}
		fechar(CloseStatus.SESSION_NOT_RELIABLE);
	}

	private void esvaziar() {
		while (true) {
			WebSocketMessage<?> mensagem;
			synchronized (fila) {
				mensagem = fila.poll();
				if (mensagem == null) {
					mandando = false;
					return;
				}
				esperando -= mensagem.getPayloadLength();
			}
			try {
				sessao.sendMessage(mensagem);
			}
			catch (IOException | RuntimeException e) {
				fechar(CloseStatus.SESSION_NOT_RELIABLE);
				return;
			}
		}
	}

	/** Fecha sem esperar o que está na fila (o aparelho pergunta ao voltar). Quem chama também não espera a rede. */
	CompletableFuture<Void> fechar(CloseStatus motivo) {
		synchronized (fila) {
			if (fechada) {
				return CompletableFuture.completedFuture(null);
			}
			fechada = true;
			fila.clear();
			esperando = 0;
		}
		return CompletableFuture.runAsync(() -> {
			try {
				sessao.close(motivo);
			}
			catch (IOException | RuntimeException e) {
				// A linha já caiu: não há o que fechar.
			}
		}, carteiro);
	}

	/**
	 * Umas falas juntas ("cheguei", "digitando") passam; um aparelho com defeito, que não para de falar, não. Quem fala no ritmo recupera a
	 * folga. As falas de uma linha chegam uma de cada vez.
	 */
	boolean podeFalar(Instant agora) {
		Instant folga = agora.minusMillis(FALAS_JUNTAS * ENTRE_FALAS);
		Instant ate = (falouAte == null || falouAte.isBefore(folga) ? folga : falouAte).plusMillis(ENTRE_FALAS);
		if (ate.isAfter(agora)) {
			return false;
		}
		falouAte = ate;
		return true;
	}

	long conta() {
		return conta;
	}

	String token() {
		return token;
	}

	Instant desde() {
		return desde;
	}

	Instant conferidaEm() {
		return conferidaEm;
	}

	void conferida(Instant agora) {
		conferidaEm = agora;
	}

}
