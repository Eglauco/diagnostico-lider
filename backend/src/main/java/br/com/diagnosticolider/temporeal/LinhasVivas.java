package br.com.diagnosticolider.temporeal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import jakarta.websocket.Session;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.adapter.NativeWebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * O que toda linha tem igual: abre com o acesso já conferido na entrada, fica viva e fecha. A cada 25 segundos o servidor manda um
 * ping e um {"t":"oi"}: o navegador não mostra o ping à página, então é o "oi" que conta ao aparelho que a linha está viva (sem
 * nenhum em 60 segundos, ele abre outra). O acesso é conferido de novo a cada 5 minutos.
 */
abstract class LinhasVivas extends TextWebSocketHandler {

	private static final Logger log = LoggerFactory.getLogger(LinhasVivas.class);

	/** De quem é a linha: a conta do portal, ou o usuário do painel. */
	static final String CONTA = "conta";

	static final String TOKEN = "token";

	private static final String LINHA = "linha";

	private static final String OI = "{\"t\":\"oi\"}";

	private static final Duration CONFERIR_A_CADA = Duration.ofMinutes(5);

	/**
	 * O aparelho responde ao ping sozinho: 75 segundos sem ouvir nada (três pings) é uma linha morta, que o celular deixou para
	 * trás ao trocar de rede. O Tomcat a fecha.
	 */
	private static final String SEM_OUVIR_NADA = "org.apache.tomcat.websocket.READ_IDLE_TIMEOUT_MS";

	private static final Duration SEM_OUVIR_NADA_POR = Duration.ofSeconds(75);

	/** O Tomcat espera 20 segundos por um envio: uma rede parada sai em 5. */
	private static final String ENVIO_ATE = "org.apache.tomcat.websocket.BLOCKING_SEND_TIMEOUT";

	private static final Duration ENVIO_POR = Duration.ofSeconds(5);

	/** Ao desligar, quanto esperar as linhas fecharem com o motivo certo. */
	private static final Duration FECHAR_TODAS_ATE = Duration.ofSeconds(3);

	/** O servidor vai sair (um deploy): o aparelho volta em instantes, no servidor novo. */
	private static final CloseStatus VOLTA_JA = CloseStatus.SERVICE_RESTARTED;

	private final LinhasAbertas abertas;

	private final JsonMapper json;

	private final Clock clock;

	private final AtomicBoolean mantendo = new AtomicBoolean();

	private volatile boolean saindo;

	LinhasVivas(LinhasAbertas abertas, JsonMapper json, Clock clock) {
		this.abertas = abertas;
		this.json = json;
		this.clock = clock;
	}

	/** O acesso que abriu a linha ainda vale. */
	abstract boolean vale(Linha linha);

	/** Algo que o aparelho falou. Uma exceção aqui só vira uma linha no log. */
	abstract void ouviu(Linha linha, String tipo, JsonNode corpo);

	void entrou(Linha linha) {
		// Só a mesa do Suporte precisa saber.
	}

	void saiu(Linha linha) {
		// Só a mesa do Suporte precisa saber.
	}

	@Override
	public void afterConnectionEstablished(WebSocketSession sessao) throws Exception {
		if (saindo) {
			sessao.close(VOLTA_JA);
			return;
		}
		sessao.setTextMessageSizeLimit(4 * 1024);
		if (sessao instanceof NativeWebSocketSession nativa && nativa.getNativeSession() instanceof Session s) {
			s.getUserProperties().put(SEM_OUVIR_NADA, SEM_OUVIR_NADA_POR.toMillis());
			s.getUserProperties().put(ENVIO_ATE, ENVIO_POR.toMillis());
		}
		Linha linha = new Linha(sessao, (Long) sessao.getAttributes().get(CONTA), (String) sessao.getAttributes().get(TOKEN), clock.instant());
		sessao.getAttributes().put(LINHA, linha);
		abertas.entrou(linha);
		linha.mandar(OI);
		entrou(linha);
	}

	@Override
	protected void handleTextMessage(WebSocketSession sessao, TextMessage mensagem) {
		Linha linha = (Linha) sessao.getAttributes().get(LINHA);
		if (linha == null || !linha.podeFalar(clock.instant())) {
			return;
		}
		JsonNode corpo;
		try {
			corpo = json.readTree(mensagem.getPayload());
		}
		catch (JacksonException e) {
			return;
		}
		String tipo = corpo.path("t").asString("");
		try {
			ouviu(linha, tipo, corpo);
		}
		catch (RuntimeException e) {
			log.debug("Uma fala \"{}\" da linha não foi entendida", tipo, e);
		}
	}

	@Override
	public void afterConnectionClosed(WebSocketSession sessao, CloseStatus motivo) {
		if (sessao.getAttributes().get(LINHA) instanceof Linha linha) {
			sair(linha);
		}
	}

	private void sair(Linha linha) {
		if (abertas.saiu(linha)) {
			saiu(linha);
		}
	}

	@Override
	public void handleTransportError(WebSocketSession sessao, Throwable erro) {
		// Uma rede que caiu não é problema do servidor: a linha fecha e o aparelho abre outra.
		if (sessao.getAttributes().get(LINHA) instanceof Linha linha) {
			linha.fechar(CloseStatus.SESSION_NOT_RELIABLE);
			sair(linha);
		}
	}

	/**
	 * De 25 em 25 segundos. Com as threads virtuais, as tarefas de fixedDelay dividem uma thread só: uma rodada demorada do push
	 * atrasaria o "oi", e os aparelhos achariam que a linha morreu. Com fixedRate, cada rodada tem a sua.
	 */
	@Scheduled(fixedRate = 25_000, initialDelay = 25_000)
	void manterVivas() {
		if (!mantendo.compareAndSet(false, true)) {
			return;
		}
		try {
			manter();
		}
		finally {
			mantendo.set(false);
		}
	}

	private void manter() {
		Instant agora = clock.instant();
		for (Linha linha : abertas.todas()) {
			if (linha.conferidaEm().plus(CONFERIR_A_CADA).isBefore(agora)) {
				if (!aindaVale(linha)) {
					linha.fechar(CloseStatus.POLICY_VIOLATION);
					continue;
				}
				linha.conferida(agora);
			}
			linha.ping();
			linha.mandar(OI);
		}
	}

	private boolean aindaVale(Linha linha) {
		try {
			return vale(linha);
		}
		catch (RuntimeException e) {
			log.warn("Não deu para conferir o acesso de uma linha; confere de novo daqui a pouco", e);
			return true;
		}
	}

	/** O servidor vai desligar: as linhas fecham antes, com o motivo certo, e os aparelhos voltam no servidor novo. */
	@EventListener
	void desligando(ContextClosedEvent evento) {
		saindo = true;
		CompletableFuture<?>[] fechando = abertas.todas().stream().map(l -> l.fechar(VOLTA_JA)).toArray(CompletableFuture[]::new);
		CompletableFuture.allOf(fechando).completeOnTimeout(null, FECHAR_TODAS_ATE.toMillis(), TimeUnit.MILLISECONDS).join();
	}

}
