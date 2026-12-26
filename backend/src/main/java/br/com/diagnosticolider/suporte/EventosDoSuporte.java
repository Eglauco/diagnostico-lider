package br.com.diagnosticolider.suporte;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.suporte.FilaDoSuporte.Retrato;
import br.com.diagnosticolider.suporte.SuporteDtos.Fila;
import br.com.diagnosticolider.temporeal.TempoReal;
import br.com.diagnosticolider.temporeal.TempoRealDaMesa;

/**
 * O que os dois lados ficam sabendo na hora. Só avisa: quem não estava conectado descobre na próxima consulta. A linha do líder leva o
 * atendimento como ele o vê; a da equipe, nenhum texto: só qual mudou, e o painel busca pela API.
 */
@Component
class EventosDoSuporte {

	private static final Logger log = LoggerFactory.getLogger(EventosDoSuporte.class);

	/** Várias mudanças no mesmo instante viram uma contagem só da fila. */
	private static final Duration JUNTAR = Duration.ofMillis(300);

	private final TempoReal doLider;

	private final TempoRealDaMesa daMesa;

	private final CartoesDoSuporte cartoes;

	private final FilaDoSuporte fila;

	private final AtomicBoolean marcada = new AtomicBoolean();

	/** A fila que cada líder que espera viu por último: só recebe outra quando algo dela muda. */
	private final Map<Long, Fila> mostradas = new ConcurrentHashMap<>();

	EventosDoSuporte(TempoReal doLider, TempoRealDaMesa daMesa, CartoesDoSuporte cartoes, FilaDoSuporte fila) {
		this.doLider = doLider;
		this.daMesa = daMesa;
		this.cartoes = cartoes;
		this.fila = fila;
	}

	/** Mudou o atendimento. novas: as mensagens que acabaram de entrar, em ordem. */
	void mudou(Atendimento a, List<MensagemDoSuporte> novas) {
		if (a.contaId != null && doLider.conectada(a.contaId)) {
			mandar(a, fila::agora, novas);
		}
		mudouNaMesa(a);
	}

	/** Mudou só para a equipe. */
	void mudouNaMesa(Atendimento a) {
		daMesa.avisarTodas(Map.of("t", "mudou", "a", a.id, "s", a.ultimaSeq, "v", a.versao));
		mesa();
	}

	private void mandar(Atendimento a, Supplier<Retrato> retrato, List<MensagemDoSuporte> novas) {
		Map<String, Object> evento = new LinkedHashMap<>();
		evento.put("t", "suporte");
		evento.put("a", a.id);
		evento.put("e", cartoes.estado(a, retrato));
		evento.put("m", cartoes.mensagens(novas));
		doLider.avisar(a.contaId, evento);
	}

	/** A fila ou a equipe mudaram: as listas do painel e a posição de quem espera, daqui a um instante. */
	void mesa() {
		depoisDeGravar(() -> {
			if (marcada.compareAndSet(false, true)) {
				Thread.startVirtualThread(this::juntar);
			}
		});
	}

	private void juntar() {
		try {
			Thread.sleep(JUNTAR);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
		marcada.set(false);
		try {
			daMesa.avisarTodas(Map.of("t", "mesa"));
			quemEspera();
		}
		catch (RuntimeException e) {
			log.debug("A fila não foi contada de novo agora (os aparelhos descobrem na próxima consulta)", e);
		}
	}

	/** Quem espera na fila com o portal ou o app aberto vê a posição e o tempo mudarem. Também de tempos em tempos: a espera anda sozinha. */
	void quemEspera() {
		if (doLider.conectadas().isEmpty()) {
			return;
		}
		Retrato r = fila.agora();
		mostradas.keySet().retainAll(r.fila().stream().map(a -> a.id).collect(Collectors.toSet()));
		for (Atendimento a : r.fila()) {
			if (a.contaId == null || !doLider.conectada(a.contaId)) {
				continue;
			}
			Fila nova = cartoes.soAFila(a, r);
			if (!nova.equals(mostradas.put(a.id, nova))) {
				mandar(a, () -> r, List.of());
			}
		}
	}

	// ------------------------------------------------------------------ o que só passa, sem gravar

	void digitandoParaOLider(long conta, long atendimento) {
		doLider.avisar(conta, Map.of("t", "suporte-digitando", "a", atendimento));
	}

	void digitandoParaAMesa(long usuario, long atendimento) {
		daMesa.avisar(usuario, Map.of("t", "digitando", "a", atendimento));
	}

	/** O líder está com a tela do Suporte aberta (falso: acabou de sair dela). */
	void naTela(long usuario, long atendimento, boolean aqui) {
		daMesa.avisar(usuario, Map.of("t", "tela", "a", atendimento, "aqui", aqui));
	}

	/** Uma conversa passou para esta pessoa. */
	void passaram(long usuario, long atendimento, String de) {
		daMesa.avisar(usuario, Map.of("t", "passaram", "a", atendimento, "de", de));
	}

	/** Há alguém esperando: toca para quem está disponível. */
	void chamar(long usuario) {
		daMesa.avisar(usuario, Map.of("t", "chamar"));
	}

	/** O horário, o recado do alto ou os assuntos mudaram: o portal e o app abertos leem de novo. */
	void ajustes() {
		doLider.avisarTodas(Map.of("t", "suporte-ajustes"));
		mesa();
	}

	private static void depoisDeGravar(Runnable passo) {
		if (!TransactionSynchronizationManager.isSynchronizationActive()) {
			passo.run();
			return;
		}
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				passo.run();
			}
		});
	}

}
