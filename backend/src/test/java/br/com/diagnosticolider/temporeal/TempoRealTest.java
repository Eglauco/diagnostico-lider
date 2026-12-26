package br.com.diagnosticolider.temporeal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import tools.jackson.databind.json.JsonMapper;

/** As linhas abertas: quem recebe, quando o aviso sai e quando a linha fecha. */
class TempoRealTest {

	private static final Instant AGORA = Instant.parse("2026-12-23T15:00:00Z");

	private final TempoReal tempoReal = new TempoReal(JsonMapper.builder().build());

	@AfterEach
	void semTransacao() {
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.clearSynchronization();
		}
	}

	private WebSocketSession abre(long conta, String token, int segundos) {
		WebSocketSession sessao = sessao();
		tempoReal.entrou(new Linha(sessao, conta, token, AGORA.plusSeconds(segundos), Runnable::run));
		return sessao;
	}

	private static WebSocketSession sessao() {
		WebSocketSession sessao = mock(WebSocketSession.class);
		when(sessao.isOpen()).thenReturn(true);
		return sessao;
	}

	@Test
	void oAvisoChegaEmTodosOsAparelhosDaPessoaESoNosDela() throws Exception {
		WebSocketSession celular = abre(1, "a", 0);
		WebSocketSession computador = abre(1, "b", 1);
		WebSocketSession outra = abre(2, "c", 2);
		tempoReal.avisar(1, Map.of("t", "contador"));
		verify(celular).sendMessage(new TextMessage("{\"t\":\"contador\"}"));
		verify(computador).sendMessage(new TextMessage("{\"t\":\"contador\"}"));
		verify(outra, never()).sendMessage(any());
	}

	@Test
	void dentroDeUmaTransacaoOAvisoSoSaiDepoisDeGravar() throws Exception {
		WebSocketSession celular = abre(1, "a", 0);
		TransactionSynchronizationManager.initSynchronization();
		tempoReal.avisar(1, Map.of("t", "lista"));
		verify(celular, never()).sendMessage(any());
		List<TransactionSynchronization> passos = new ArrayList<>(TransactionSynchronizationManager.getSynchronizations());
		TransactionSynchronizationManager.clearSynchronization();
		passos.forEach(TransactionSynchronization::afterCommit);
		verify(celular).sendMessage(new TextMessage("{\"t\":\"lista\"}"));
	}

	@Test
	void quemGravaNaoEsperaARedeDeQuemRecebeEAOrdemNaoMuda() throws Exception {
		WebSocketSession sessao = mock(WebSocketSession.class);
		CountDownLatch redeVolta = new CountDownLatch(1);
		CountDownLatch chegaram = new CountDownLatch(3);
		List<String> recebidos = Collections.synchronizedList(new ArrayList<>());
		doAnswer(chamada -> {
			redeVolta.await(5, TimeUnit.SECONDS);
			recebidos.add(((TextMessage) chamada.getArgument(0)).getPayload());
			chegaram.countDown();
			return null;
		}).when(sessao).sendMessage(any());
		Linha linha = new Linha(sessao, 1, "a", AGORA);
		long antes = System.nanoTime();
		linha.mandar("1");
		linha.mandar("2");
		linha.mandar("3");
		assertThat(Duration.ofNanos(System.nanoTime() - antes)).isLessThan(Duration.ofSeconds(1));
		assertThat(recebidos).isEmpty();
		redeVolta.countDown();
		assertThat(chegaram.await(5, TimeUnit.SECONDS)).isTrue();
		assertThat(recebidos).containsExactly("1", "2", "3");
	}

	@Test
	void umaLinhaParadaSaiQuandoAFilaEnche() throws Exception {
		WebSocketSession sessao = mock(WebSocketSession.class);
		List<Runnable> porFazer = new ArrayList<>();
		Linha linha = new Linha(sessao, 1, "a", AGORA, porFazer::add);
		String grande = "x".repeat(30_000);
		linha.mandar(grande);
		linha.mandar(grande);
		verify(sessao, never()).close(any());
		linha.mandar(grande);
		porFazer.forEach(Runnable::run);
		verify(sessao).close(CloseStatus.SESSION_NOT_RELIABLE);
		verify(sessao, never()).sendMessage(any());
		linha.mandar("depois de fechada, nada");
		linha.fechar(CloseStatus.POLICY_VIOLATION);
		assertThat(porFazer).hasSize(2);
	}

	@Test
	void sairFechaSoOAparelhoQueSaiuEASenhaNovaFechaTodos() throws Exception {
		WebSocketSession celular = abre(1, "a", 0);
		WebSocketSession computador = abre(1, "b", 1);
		tempoReal.fecharAcesso("a");
		verify(celular).close(CloseStatus.POLICY_VIOLATION);
		verify(computador, never()).close(any());
		tempoReal.fecharAcesso(null);
		tempoReal.fechar(1);
		verify(computador).close(CloseStatus.POLICY_VIOLATION);
	}

	@Test
	void aLinhaMaisAntigaSaiQuandoAPessoaAbreMuitas() throws Exception {
		WebSocketSession primeira = abre(1, "t0", 0);
		for (int i = 1; i <= TempoReal.POR_PESSOA; i++) {
			abre(1, "t" + i, i);
		}
		// Um código só dela: com o de sempre (1008), o aparelho abriria outra na hora e tiraria a de alguém.
		verify(primeira).close(TempoReal.LINHAS_DEMAIS);
		assertThat(tempoReal.todas()).hasSize(TempoReal.POR_PESSOA);
	}

	@Test
	void muitasLinhasNoMesmoInstanteNaoPassamDoLimite() throws Exception {
		int quantas = 40;
		List<WebSocketSession> sessoes = new ArrayList<>();
		for (int i = 0; i < quantas; i++) {
			sessoes.add(sessao());
		}
		CountDownLatch todosJuntos = new CountDownLatch(1);
		List<Thread> abrindo = new ArrayList<>();
		for (int i = 0; i < quantas; i++) {
			// Todas com a mesma hora: a que acabou de chegar nunca é a que sai.
			Linha linha = new Linha(sessoes.get(i), 1, "t" + i, AGORA, Runnable::run);
			abrindo.add(Thread.startVirtualThread(() -> {
				try {
					todosJuntos.await();
				}
				catch (InterruptedException e) {
					Thread.currentThread().interrupt();
				}
				tempoReal.entrou(linha);
			}));
		}
		todosJuntos.countDown();
		for (Thread t : abrindo) {
			t.join();
		}
		assertThat(tempoReal.todas()).hasSize(TempoReal.POR_PESSOA);
		int fechadas = 0;
		for (WebSocketSession s : sessoes) {
			fechadas += mockingDetails(s).getInvocations().stream().filter(i -> i.getMethod().getName().equals("close")).toList().size();
		}
		assertThat(fechadas).isEqualTo(quantas - TempoReal.POR_PESSOA);
	}

	@Test
	void quemSaiuNaoEstaMaisConectado() {
		Linha linha = new Linha(mock(WebSocketSession.class), 1, "a", AGORA);
		tempoReal.entrou(linha);
		assertThat(tempoReal.conectada(1)).isTrue();
		tempoReal.saiu(linha);
		assertThat(tempoReal.conectada(1)).isFalse();
		assertThat(tempoReal.todas()).isEmpty();
	}

	@Test
	void umAparelhoComDefeitoNaoFalaSemParar() {
		Linha linha = new Linha(mock(WebSocketSession.class), 1, "a", AGORA);
		for (int i = 0; i < 8; i++) {
			assertThat(linha.podeFalar(AGORA)).as("as primeiras, juntas").isTrue();
		}
		assertThat(linha.podeFalar(AGORA)).isFalse();
		assertThat(linha.podeFalar(AGORA.plusMillis(100))).isFalse();
		assertThat(linha.podeFalar(AGORA.plusMillis(300))).as("no ritmo, volta a passar").isTrue();
		assertThat(linha.podeFalar(AGORA.plusMillis(310))).isFalse();
	}

	@Test
	void quemParaDeFalarRecuperaAFolga() {
		Linha linha = new Linha(mock(WebSocketSession.class), 1, "a", AGORA);
		for (int i = 0; i < 8; i++) {
			linha.podeFalar(AGORA);
		}
		Instant depois = AGORA.plusSeconds(10);
		for (int i = 0; i < 8; i++) {
			assertThat(linha.podeFalar(depois)).isTrue();
		}
		assertThat(linha.podeFalar(depois)).isFalse();
	}

}
