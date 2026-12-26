package br.com.diagnosticolider.mensagens;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.mensagens.MensagensDtos.Contador;
import br.com.diagnosticolider.mensagens.MensagensDtos.Gravada;
import br.com.diagnosticolider.mensagens.MensagensDtos.Item;
import br.com.diagnosticolider.temporeal.TempoReal;

/**
 * O que os aparelhos conectados ficam sabendo na hora ({@link TempoReal}). Só avisa: quem não estava conectado descobre na próxima
 * consulta. Cada pessoa recebe a conversa como ela a vê.
 */
@Component
class EventosDasMensagens {

	private static final Logger log = LoggerFactory.getLogger(EventosDasMensagens.class);

	private static final int CONTAR_ATE = 3;

	private final TempoReal tempoReal;

	private final BancoDasConversas conversas;

	private final CartoesDeMensagem cartoes;

	private final ItensDaLista itens;

	private final Clock clock;

	EventosDasMensagens(TempoReal tempoReal, BancoDasConversas conversas, CartoesDeMensagem cartoes, ItensDaLista itens, Clock clock) {
		this.tempoReal = tempoReal;
		this.conversas = conversas;
		this.cartoes = cartoes;
		this.itens = itens;
		this.clock = clock;
	}

	/** Algo mudou na conversa. m: a mensagem nova ou mudada (nulo: mudou outra coisa, como o aceite). */
	void mudou(long conta, Conversa c, Guardada m, Instant agora) {
		if (!tempoReal.conectada(conta)) {
			return;
		}
		Ajuste meu = conversas.ajuste(conta);
		Lado lado = conversas.lado(c.id(), conta);
		// Quem ainda não ativou não recebe o texto do pedido; quem limpou a conversa não recebe o que limpou.
		boolean le = m != null && (meu.escolheu() || m.de(conta)) && m.seq() > lado.limpaAte();
		Map<String, Object> evento = new LinkedHashMap<>();
		evento.put("t", "mudou");
		evento.put("c", lado.outroCodigo());
		evento.put("v", c.versao());
		evento.put("s", QuemPodeEscrever.situacao(c, conta).naApi());
		evento.put("m", le ? cartoes.montar(conta, c, m) : null);
		evento.put("i", itens.daConversa(conta, meu, c.id()).orElse(null));
		Contador contador = itens.contador(conta, meu, agora);
		evento.put("n", contador);
		tempoReal.avisar(conta, evento);
		conferirONumero(conta, contador);
	}

	/**
	 * O número foi contado antes do commit: com duas mensagens ao mesmo tempo, cada transação só viu a dela. Depois de gravar, conta de
	 * novo, e só manda se mudou.
	 */
	private void conferirONumero(long conta, Contador mandado) {
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			aParteDepoisDeGravar(() -> contarDeNovo(conta, mandado));
		}
	}

	private static void aParteDepoisDeGravar(Runnable passo) {
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				Thread.startVirtualThread(passo);
			}
		});
	}

	private void contarDeNovo(long conta, Contador mandado) {
		try {
			Contador ultimo = mandado;
			// Se o número mudou enquanto este saía (a pessoa leu, por exemplo), vale o de agora.
			for (int vez = 0; vez < CONTAR_ATE; vez++) {
				Contador deAgora = itens.contador(conta, conversas.ajuste(conta), clock.instant());
				if (deAgora.equals(ultimo)) {
					return;
				}
				tempoReal.avisar(conta, Map.of("t", "contador", "n", deAgora));
				ultimo = deAgora;
			}
		}
		catch (RuntimeException e) {
			log.debug("O número das mensagens não foi contado de novo (o aparelho descobre na próxima consulta)", e);
		}
	}

	/**
	 * A equipe tirou as Mensagens do ar (ou trouxe de volta): quem está com o portal ou o app aberto fica sabendo agora, sem esperar
	 * a próxima consulta. Chamado dentro da transação que mudou a chave.
	 */
	void chaveGeral(boolean ligadas) {
		aParteDepoisDeGravar(() -> {
			for (long conta : tempoReal.conectadas()) {
				try {
					Contador n = ligadas ? itens.contador(conta, conversas.ajuste(conta), clock.instant()) : Contador.NAO_USA;
					tempoReal.avisar(conta, Map.of("t", "contador", "n", n));
				}
				catch (RuntimeException e) {
					log.debug("Um aparelho não soube da chave geral agora (descobre na próxima consulta)", e);
				}
			}
		});
	}

	/** O que eu mesmo gravei, para os meus outros aparelhos (o que gravou já tem a resposta e ignora). */
	void mudouParaMim(long conta, String codigo, Gravada g, Instant agora) {
		if (!tempoReal.conectada(conta)) {
			return;
		}
		Map<String, Object> evento = new LinkedHashMap<>();
		evento.put("t", "mudou");
		evento.put("c", codigo);
		evento.put("v", g.versao());
		evento.put("s", g.situacao());
		evento.put("m", g.mensagem());
		evento.put("i", g.item());
		evento.put("n", itens.contador(conta, conversas.ajuste(conta), agora));
		tempoReal.avisar(conta, evento);
	}

	/** Li esta conversa: os meus outros aparelhos tiram o número. */
	void li(long conta, String codigo, long ate, Item item, Contador contador) {
		Map<String, Object> evento = new LinkedHashMap<>();
		evento.put("t", "lida");
		evento.put("c", codigo);
		evento.put("ate", ate);
		evento.put("de", "eu");
		evento.put("i", item);
		evento.put("n", contador);
		tempoReal.avisar(conta, evento);
	}

	/** A outra pessoa leu até aqui (só chega se as duas mostram). */
	void leram(long conta, String codigo, long ate) {
		tempoReal.avisar(conta, Map.of("t", "lida", "c", codigo, "ate", ate, "de", "outra"));
	}

	/** A lista mudou de um jeito que não cabe numa linha: recarrega. */
	void lista(long conta) {
		tempoReal.avisar(conta, Map.of("t", "lista"));
	}

	void digitando(long conta, String codigo) {
		tempoReal.avisar(conta, Map.of("t", "digitando", "c", codigo));
	}

	boolean conectada(long conta) {
		return tempoReal.conectada(conta);
	}

}
