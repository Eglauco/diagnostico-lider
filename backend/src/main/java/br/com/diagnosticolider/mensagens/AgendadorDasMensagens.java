package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.comunidade.FilaDeDenuncias;

/** O que as Mensagens fazem sozinhas: perguntar "Como foi?" no dia, apagar de vez o que passou do prazo e o e-mail (se ligado). */
@Component
class AgendadorDasMensagens {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDasMensagens.class);

	private final AvisosDosCombinados combinados;

	private final BancoDasMensagens mensagens;

	private final BancoDasDenuncias copias;

	private final EmailDasMensagens email;

	private final EntradaNasMensagens entrada;

	private final ChavesGerais chaves;

	private final AtomicBoolean perguntando = new AtomicBoolean();

	private final AtomicBoolean limpando = new AtomicBoolean();

	private final AtomicBoolean mandando = new AtomicBoolean();

	AgendadorDasMensagens(AvisosDosCombinados combinados, BancoDasMensagens mensagens, BancoDasDenuncias copias, EmailDasMensagens email,
			EntradaNasMensagens entrada, ChavesGerais chaves) {
		this.combinados = combinados;
		this.mensagens = mensagens;
		this.copias = copias;
		this.email = email;
		this.entrada = entrada;
		this.chaves = chaves;
	}

	/** Com as mensagens fora do ar para todos, a pergunta levaria a uma tela fechada: ela espera voltarem. */
	@Scheduled(cron = "35 * * * * *", zone = "America/Sao_Paulo")
	void combinados() {
		umaPorVez(perguntando, "O \"Como foi?\" dos combinados", () -> {
			if (chaves.agora().ligadas()) {
				combinados.perguntar();
			}
		});
	}

	@Scheduled(cron = "0 15 4 * * *", zone = "America/Sao_Paulo")
	void faxina() {
		umaPorVez(limpando, "A limpeza das mensagens", () -> {
			Instant agora = entrada.agora();
			int textos = mensagens.limparApagadas(agora);
			int provas = copias.limparCopias(agora.minus(RegrasDasMensagens.COPIA_GUARDADA_POR),
					agora.minus(RegrasDasMensagens.COPIA_GRAVE_GUARDADA_POR), FilaDeDenuncias.motivosGraves());
			if (textos + provas > 0) {
				log.info("Mensagens: {} textos apagados ou trocados saíram de vez, com {} cópias de denúncias decididas", textos, provas);
			}
		});
	}

	@Scheduled(cron = "0 10 9-20 * * *", zone = "America/Sao_Paulo")
	void emails() {
		umaPorVez(mandando, "O e-mail das mensagens que esperam", () -> {
			if (chaves.agora().ligadas()) {
				email.mandar();
			}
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
