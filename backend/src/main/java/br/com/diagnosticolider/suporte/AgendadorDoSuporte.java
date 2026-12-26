package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.FilaDoSuporte.Retrato;

/**
 * O relógio do Suporte. fixedRate, e não fixedDelay: com as threads virtuais, as de fixedDelay dividem uma thread só e uma atrasa as outras.
 * Por isso duas rodadas podem se sobrepor, e cada passo tem a sua trava.
 */
@Component
class AgendadorDoSuporte {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDoSuporte.class);

	private final InatividadeDoSuporte inatividade;

	private final PresencaDaEquipe equipe;

	private final PresencaDoLider lideres;

	private final SuporteDoLider suporte;

	private final EventosDoSuporte eventos;

	private final EmailsDoSuporte emails;

	private final GuardaDoSuporte guarda;

	private final FilaDoSuporte fila;

	private final AjustesDoSuporte ajustes;

	private final Clock clock;

	private final AtomicBoolean conferindo = new AtomicBoolean();

	private final AtomicBoolean chamando = new AtomicBoolean();

	private final AtomicBoolean mandando = new AtomicBoolean();

	private final AtomicBoolean guardando = new AtomicBoolean();

	/** Se estava aberto na última olhada (nulo: o servidor acabou de subir). */
	private Boolean aberto;

	AgendadorDoSuporte(InatividadeDoSuporte inatividade, PresencaDaEquipe equipe, PresencaDoLider lideres, SuporteDoLider suporte,
			EventosDoSuporte eventos, EmailsDoSuporte emails, GuardaDoSuporte guarda, FilaDoSuporte fila, AjustesDoSuporte ajustes, Clock clock) {
		this.inatividade = inatividade;
		this.equipe = equipe;
		this.lideres = lideres;
		this.suporte = suporte;
		this.eventos = eventos;
		this.emails = emails;
		this.guarda = guarda;
		this.fila = fila;
		this.ajustes = ajustes;
		this.clock = clock;
	}

	/** O que tem hora marcada: quem parou de responder, quem caiu, a equipe que abriu ou fechou. */
	@Scheduled(fixedRate = 5_000, initialDelay = 15_000)
	void conferir() {
		umaPorVez(conferindo, "A conferência do Suporte", () -> {
			abriuOuFechou();
			equipe.conferir();
			inatividade.conferir();
		});
	}

	/** Na hora de abrir, quem está com a tela aberta deixa de ser um recado e passa a esperar de verdade. */
	private void abriuOuFechou() {
		boolean agora = ajustes.horario().aberto(clock.instant());
		if (aberto != null && aberto != agora) {
			if (agora) {
				fila.agora().fila().stream().filter(a -> a.recado && lideres.naTela(a.contaId)).forEach(a -> suporte.naTela(a.contaId));
			}
			eventos.ajustes();
		}
		// Só agora: se um passo daqui de cima falhar, a próxima rodada tenta de novo.
		aberto = agora;
	}

	/** Alguém espera na tela: toca para quem está disponível, até uma pessoa assumir. A espera de quem está na fila também anda sozinha. */
	@Scheduled(fixedRate = 20_000, initialDelay = 18_000)
	void chamar() {
		umaPorVez(chamando, "A chamada do Suporte", () -> {
			Retrato r = fila.agora();
			if (r.aberto() && !r.aoVivo().isEmpty()) {
				r.atendendo().stream().map(Atendente::id).forEach(eventos::chamar);
			}
			eventos.quemEspera();
		});
	}

	@Scheduled(fixedRate = 30_000, initialDelay = 40_000)
	void emails() {
		umaPorVez(mandando, "Os e-mails do Suporte", () -> {
			emails.ninguemAtendendo();
			emails.respostasSemLer();
		});
	}

	@Scheduled(cron = "0 25 3 * * *", zone = "America/Sao_Paulo")
	void guardar() {
		umaPorVez(guardando, "A guarda do Suporte", () -> {
			guarda.provar();
			guarda.limpar();
		});
	}

	private static void umaPorVez(AtomicBoolean trava, String nome, Runnable passo) {
		if (!trava.compareAndSet(false, true)) {
			return;
		}
		try {
			passo.run();
		}
		catch (RuntimeException e) {
			log.warn("{} falhou; tenta de novo na próxima rodada", nome, e);
		}
		finally {
			trava.set(false);
		}
	}

}
