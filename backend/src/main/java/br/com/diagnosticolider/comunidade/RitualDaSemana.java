package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.comunidade.ConsultasDoRitual.PerguntaDaSemana;

/**
 * O ritual "Pergunta de segunda": toda segunda às 8h (horário de Brasília), cada comunidade com ao menos um líder que
 * aceitou os combinados ganha um post RITUAL (sem autor, com o "Apoio" no lugar do "Ajudou"), fixado no alto do mural,
 * com a pergunta da semana; o ritual anterior da comunidade deixa de ser fixado. Ao subir (depois das 8h da segunda), o
 * servidor cria o da semana nas comunidades que ainda não têm: um servidor parado às 8h não pula a semana, e dev e
 * produção já veem um.
 *
 * <p>
 * Duas instâncias (ou o servidor reiniciando no meio) não criam dois: a pergunta da semana e o ritual de cada
 * comunidade entram com "on conflict do nothing" sobre as chaves únicas, e só quem criou o ritual tira o fixado do
 * anterior. Cada comunidade numa transação: uma que falha não segura as outras.
 */
@Component
class RitualDaSemana {

	private static final Logger log = LoggerFactory.getLogger(RitualDaSemana.class);

	private final PerguntasDeSegunda perguntas;

	private final ConsultasDoRitual consultas;

	private final TransactionTemplate transacao;

	private final Clock clock;

	RitualDaSemana(PerguntasDeSegunda perguntas, ConsultasDoRitual consultas, TransactionTemplate transacao, Clock clock) {
		this.perguntas = perguntas;
		this.consultas = consultas;
		this.transacao = transacao;
		this.clock = clock;
	}

	@Scheduled(cron = "0 0 8 * * MON", zone = "America/Sao_Paulo")
	void segunda() {
		publicar(PerguntasDeSegunda.semana(clock.instant()));
	}

	/** Ao subir: o ritual desta semana nas comunidades que ainda não têm (na segunda antes das 8h, fica para as 8h). */
	@EventListener(ApplicationReadyEvent.class)
	void aoSubir() {
		Instant agora = clock.instant();
		LocalDate semana = PerguntasDeSegunda.semana(agora);
		if (agora.isBefore(PerguntasDeSegunda.saida(semana))) {
			return;
		}
		try {
			publicar(semana);
		}
		catch (RuntimeException e) {
			log.warn("Pergunta de segunda: não deu para conferir o ritual da semana de {} ao subir", semana, e);
		}
	}

	/** Cria o ritual da semana nas comunidades que ainda não têm. Devolve quantos criou. */
	int publicar(LocalDate semana) {
		Instant agora = clock.instant().truncatedTo(ChronoUnit.MICROS);
		Optional<PerguntaDaSemana> pergunta = transacao.execute(s -> perguntas.daSemana(semana, agora));
		if (pergunta == null || pergunta.isEmpty()) {
			log.warn("Pergunta de segunda: nenhuma pergunta ativa; a semana de {} fica sem ritual", semana);
			return 0;
		}
		String texto = pergunta.get().texto();
		String busca = TermosDaBusca.normalizar(texto);
		List<String> comunidades = transacao.execute(s -> consultas.comunidadesComLideres());
		int criados = 0;
		for (String comunidade : comunidades == null ? List.<String>of() : comunidades) {
			try {
				if (Boolean.TRUE.equals(transacao.execute(s -> criar(comunidade, semana, texto, busca, agora)))) {
					criados++;
				}
			}
			catch (RuntimeException e) {
				log.warn("Pergunta de segunda: o ritual da semana de {} na comunidade {} falhou", semana, comunidade, e);
			}
		}
		if (criados > 0) {
			log.info("Pergunta de segunda da semana de {}: ritual novo em {} comunidade(s)", semana, criados);
		}
		return criados;
	}

	/** O ritual numa comunidade: cria o da semana (se ainda não há) e tira o fixado dos anteriores. Falso: já havia. */
	private boolean criar(String comunidade, LocalDate semana, String texto, String busca, Instant agora) {
		Long novo = consultas.inserirRitual(comunidade, semana, texto, busca, agora);
		if (novo == null) {
			return false;
		}
		consultas.desafixarAnteriores(comunidade, novo);
		return true;
	}

}
