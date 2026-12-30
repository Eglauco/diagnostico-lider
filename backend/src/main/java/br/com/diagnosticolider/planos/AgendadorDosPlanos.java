package br.com.diagnosticolider.planos;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.planos.BancoDosPlanos.Cortesia;
import br.com.diagnosticolider.planos.VendaDosPlanos.Situacao;

/**
 * As rotinas dos planos:
 * - ao subir e de madrugada, pede a cada provedor que avise este servidor do que mudar;
 * - a cada minuto, o que falta fazer com o provedor (avisos que não deram certo, cancelamentos e devoluções a pedir);
 * - de hora em hora, pergunta pelas assinaturas vencidas ou em atraso e fecha as que passaram do prazo;
 * - de dia, de hora em hora, conta à equipe o que só ela resolve (uma contestação no banco, uma devolução que não saiu);
 * - de manhã, lembra quem vai ser cobrado e quem está no fim de uma cortesia;
 * - de dia, aos poucos, avisa quem pediu para saber quando desse para assinar;
 * - de madrugada, confere todas com o provedor e apaga o que não precisa mais ficar guardado.
 */
@Component
class AgendadorDosPlanos {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDosPlanos.class);

	private static final String BRASILIA = "America/Sao_Paulo";

	/** O plano de e-mails tem um limite por dia: quem espera a abertura das vendas é avisado aos poucos. */
	private static final int INTERESSADOS_POR_HORA = 25;

	private final AvisosDePagamento avisos;

	private final AcompanhamentoDasAssinaturas acompanhamento;

	private final BancoDasAssinaturas assinaturas;

	private final BancoDosPlanos planos;

	private final VendaDosPlanos venda;

	private final NotificacoesDosPlanos notificacoes;

	private final AvisosAEquipe equipe;

	private final TransactionTemplate transacao;

	private final Clock clock;

	AgendadorDosPlanos(AvisosDePagamento avisos, AcompanhamentoDasAssinaturas acompanhamento, BancoDasAssinaturas assinaturas, BancoDosPlanos planos,
			VendaDosPlanos venda, NotificacoesDosPlanos notificacoes, AvisosAEquipe equipe, TransactionTemplate transacao, Clock clock) {
		this.avisos = avisos;
		this.acompanhamento = acompanhamento;
		this.assinaturas = assinaturas;
		this.planos = planos;
		this.venda = venda;
		this.notificacoes = notificacoes;
		this.equipe = equipe;
		this.transacao = transacao;
		this.clock = clock;
	}

	@Async
	@EventListener(ApplicationReadyEvent.class)
	void aoSubir() {
		avisos.ligar();
	}

	@Scheduled(cron = "35 * * * * *", zone = BRASILIA)
	void oQueFaltaComOProvedor() {
		avisos.processarOQueFalta();
		acompanhamento.desfazerOQueFalta();
	}

	@Scheduled(cron = "0 25 * * * *", zone = BRASILIA)
	void oQueVenceu() {
		acompanhamento.conferirAsQuePedem();
		acompanhamento.passarOTempo(planos.chaves().diasDeTolerancia());
	}

	/** Depois da conferência da hora: o que ela acabou de resolver não vira e-mail. */
	@Scheduled(cron = "0 40 7-21 * * *", zone = BRASILIA)
	void avisarAEquipe() {
		equipe.avisar();
	}

	@Scheduled(cron = "0 10 9 * * *", zone = BRASILIA)
	void lembrar() {
		Instant agora = clock.instant();
		for (Periodo periodo : Periodo.values()) {
			for (Long id : assinaturas.vaoRenovar(periodo, agora, agora.plus(NotificacoesDosPlanos.lembreteAntes(periodo)))) {
				cadaUma("o lembrete da assinatura " + id, () -> lembrarRenovacao(id, agora));
			}
		}
		for (Cortesia c : planos.cortesiasQueAcabam(agora, agora.plus(AssinaturasDoLider.FIM_DA_CORTESIA))) {
			cadaUma("o lembrete da cortesia " + c.id(), () -> {
				planos.lembrada(c.id(), agora);
				notificacoes.cortesiaVaiAcabar(c.contaId(), c.id(), c.ate(), agora);
			});
		}
	}

	private void lembrarRenovacao(long id, Instant agora) {
		Assinatura a = assinaturas.travar(id).orElse(null);
		if (a == null || !a.renova() || a.valeAte == null) {
			return;
		}
		a.lembradaEm = agora;
		assinaturas.salvar(a);
		notificacoes.vaiRenovar(a, agora);
	}

	@Scheduled(cron = "0 20 9-19 * * *", zone = BRASILIA)
	void avisarInteressados() {
		if (venda.situacao() != Situacao.VENDENDO) {
			return;
		}
		Instant agora = clock.instant();
		for (Long conta : planos.esperandoAviso(INTERESSADOS_POR_HORA)) {
			cadaUma("o aviso de venda aberta à conta " + conta, () -> {
				planos.avisadas(List.of(conta), agora);
				notificacoes.vendasAbriram(conta, agora);
			});
		}
	}

	@Scheduled(cron = "0 50 4 * * *", zone = BRASILIA)
	void deMadrugada() {
		avisos.ligar();
		acompanhamento.conferirTodasDeMadrugada();
		avisos.apagarCorpos();
	}

	/** Uma por vez, cada uma na sua transação: um problema numa não para as outras. */
	private void cadaUma(String qual, Runnable passo) {
		try {
			transacao.executeWithoutResult(t -> passo.run());
		}
		catch (RuntimeException e) {
			log.warn("Planos: {} falhou", qual, e);
		}
	}

}
