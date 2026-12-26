package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.comunidade.PerguntasDtos.AulaDaFila;
import br.com.diagnosticolider.comunidade.QuemResponde.ComMentor;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.portal.AvisoPorEmail;
import br.com.diagnosticolider.portal.MentoresDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;

/**
 * Os e-mails de quem responde: o mentor e quem da equipe pediu para receber (V56). "Na hora" manda a primeira pergunta
 * assim que ela chega e junta as seguintes, no máximo um e-mail a cada 3 horas; "uma vez por dia" junta tudo às 8h. O sino
 * e o push não passam por aqui. Também faz o lembrete das perguntas paradas há 3 dias, uma vez por pergunta. Nunca vai o
 * nome de quem perguntou no e-mail. As perguntas das contas de teste não chegam a um mentor de verdade.
 */
@Component
class EmailsDasPerguntas {

	private static final Logger log = LoggerFactory.getLogger(EmailsDasPerguntas.class);

	/** Meio minuto de folga: quem apaga ou emenda a pergunta na hora não gera e-mail. */
	static final Duration FOLGA = Duration.ofSeconds(30);

	static final Duration ENTRE_EMAILS = Duration.ofHours(3);

	static final int HORA_DO_DIARIO = 8;

	/** Depois de quantos dias sem resposta vem o lembrete. */
	static final Duration PARADA = Duration.ofDays(3);

	/** Quantas perguntas cabem no e-mail. */
	static final int NO_EMAIL = 5;

	private static final int TRECHO = 220;

	private final PerguntaDaAulaRepository perguntas;

	private final QuemResponde quemResponde;

	private final MentoresDoPortal mentores;

	private final PerguntasPorEmailDaEquipe equipe;

	private final CatalogoService catalogo;

	private final AvisosDaComunidade avisos;

	private final ITemplateEngine templates;

	private final Correio correio;

	private final TransactionTemplate transacao;

	private final String urlPublica;

	private final Clock clock;

	EmailsDasPerguntas(PerguntaDaAulaRepository perguntas, QuemResponde quemResponde, MentoresDoPortal mentores,
			PerguntasPorEmailDaEquipe equipe, CatalogoService catalogo, AvisosDaComunidade avisos, ITemplateEngine templates, Correio correio,
			TransactionTemplate transacao, AppProperties propriedades, Clock clock) {
		this.perguntas = perguntas;
		this.quemResponde = quemResponde;
		this.mentores = mentores;
		this.equipe = equipe;
		this.catalogo = catalogo;
		this.avisos = avisos;
		this.templates = templates;
		this.correio = correio;
		this.transacao = transacao;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
		this.clock = clock;
	}

	/** Se já é hora de mandar as perguntas novas, conforme a escolha da pessoa e o último e-mail dela. */
	static boolean chegouAHora(AvisoPorEmail como, Instant ultimo, Instant agora) {
		return switch (como) {
			case DESLIGADO -> false;
			case NA_HORA -> ultimo == null || !ultimo.plus(ENTRE_EMAILS).isAfter(agora);
			case UMA_VEZ_POR_DIA -> {
				ZonedDateTime aqui = agora.atZone(Datas.FUSO);
				yield aqui.getHour() >= HORA_DO_DIARIO && (ultimo == null || LocalDate.ofInstant(ultimo, Datas.FUSO).isBefore(aqui.toLocalDate()));
			}
		};
	}

	/** Manda as perguntas novas a quem é hora de avisar. */
	void mandarAsNovas() {
		Instant agora = clock.instant();
		List<ComAcesso> doMentor = mentores.comAcesso()
			.stream()
			.filter(m -> m.contaId() != null && !m.teste() && chegouAHora(m.avisoPorEmail(), m.emailEm(), agora))
			.toList();
		List<PerguntasPorEmailDaEquipe.Destinatario> daEquipe = equipe.destinatarios()
			.stream()
			.filter(d -> chegouAHora(AvisoPorEmail.NA_HORA, d.emailEm(), agora))
			.toList();
		if (doMentor.isEmpty() && daEquipe.isEmpty()) {
			return;
		}
		Instant ate = agora.minus(FOLGA);
		Instant desde = java.util.stream.Stream
			.concat(doMentor.stream().map(ComAcesso::emailAte), daEquipe.stream().map(PerguntasPorEmailDaEquipe.Destinatario::emailAte))
			.min(Instant::compareTo)
			.orElse(ate);
		List<PerguntaDaAula> novas = perguntas.semRespostaQueChegaram(desde, ate);
		if (novas.isEmpty()) {
			return;
		}
		ComMentor comMentor = quemResponde.comMentor();
		Map<String, CatalogoService.ConteudoNoMapa> mapa = catalogo.mapa();
		for (ComAcesso m : doMentor) {
			Set<String> conteudos = quemResponde.conteudosDe(m.mentorId());
			List<PerguntaDaAula> dele = novas.stream()
				.filter(p -> p.getChegouEm().isAfter(m.emailAte()) && p.getDestino() == DestinoDaPergunta.MENTOR
						&& p.getConteudo() != null && conteudos.contains(p.getConteudo()) && !p.getContaId().equals(m.contaId())
						&& chegaA(m, p))
				.toList();
			if (!dele.isEmpty() && mentores.reservarEmail(m, ate, agora)) {
				enviar(m.email(), doMentor(dele, mapa, false), "perguntas-mentor-" + m.acessoId() + "-" + ate.getEpochSecond());
			}
		}
		for (PerguntasPorEmailDaEquipe.Destinatario d : daEquipe) {
			List<PerguntaDaAula> daqui = novas.stream()
				.filter(p -> p.getChegouEm().isAfter(d.emailAte()) && QuemResponde.daEquipe(p, comMentor))
				.toList();
			if (!daqui.isEmpty() && equipe.reservar(d, ate, agora)) {
				enviar(d.email(), daEquipe(daqui, mapa), "perguntas-equipe-" + d.id() + "-" + ate.getEpochSecond());
			}
		}
	}

	/** O lembrete das perguntas paradas: um aviso só no sino (e no push) e um e-mail só, com todas. Uma vez por pergunta. */
	void lembrar() {
		Instant agora = clock.instant();
		List<PerguntaDaAula> paradas = transacao.execute(t -> {
			List<PerguntaDaAula> lista = perguntas.paradas(agora.minus(PARADA));
			lista.forEach(p -> p.lembrada(agora));
			return lista;
		});
		if (paradas == null || paradas.isEmpty()) {
			return;
		}
		Map<String, CatalogoService.ConteudoNoMapa> mapa = catalogo.mapa();
		for (ComAcesso m : mentores.comAcesso()) {
			Set<String> conteudos = m.contaId() == null ? Set.of() : quemResponde.conteudosDe(m.mentorId());
			List<PerguntaDaAula> dele = paradas.stream().filter(p -> conteudos.contains(p.getConteudo()) && chegaA(m, p)).toList();
			if (dele.isEmpty()) {
				continue;
			}
			transacao.executeWithoutResult(t -> avisos.lembrete(m.contaId(), dele.getFirst(), dele.size()));
			if (m.avisoPorEmail() != AvisoPorEmail.DESLIGADO) {
				enviar(m.email(), doMentor(dele, mapa, true), "perguntas-lembrete-" + m.acessoId() + "-" + LocalDate.ofInstant(agora, Datas.FUSO));
			}
		}
	}

	/** A pergunta de uma conta de teste é só do mentor de demonstração, e a de um líder, só dos mentores de verdade. */
	private static boolean chegaA(ComAcesso m, PerguntaDaAula p) {
		return m.teste() == RegrasDaComunidade.deTeste(p.getComunidade());
	}

	// ------------------------------------------------------------------ o texto

	private PerguntasNoEmail doMentor(List<PerguntaDaAula> lista, Map<String, CatalogoService.ConteudoNoMapa> mapa, boolean lembrete) {
		int n = lista.size();
		String titulo = lembrete
				? n == 1 ? "Uma pergunta ainda espera a sua resposta" : Numeros.milhar(n) + " perguntas ainda esperam a sua resposta"
				: n == 1 ? "Uma pergunta nova numa aula sua" : Numeros.milhar(n) + " perguntas novas nas suas aulas";
		String abertura = lembrete ? "Faz mais de 3 dias. Se não for com você, passe para a equipe com um toque."
				: "A sua resposta sai com o seu nome e fica na aula, para quem tiver a mesma dúvida.";
		String tela = urlPublica + "/portal-lider/mentor";
		return new PerguntasNoEmail(titulo, abertura, linhas(lista, mapa), Math.max(0, n - NO_EMAIL),
				n == 1 ? tela + "?pergunta=" + lista.getFirst().getId() : tela, "Você recebe este e-mail porque é mentor nestas aulas.",
				tela + "?avisos=1");
	}

	private PerguntasNoEmail daEquipe(List<PerguntaDaAula> lista, Map<String, CatalogoService.ConteudoNoMapa> mapa) {
		int n = lista.size();
		String tela = urlPublica + "/administrador/comunidade";
		boolean soDeTeste = lista.stream().allMatch(p -> RegrasDaComunidade.deTeste(p.getComunidade()));
		return new PerguntasNoEmail(
				(soDeTeste ? "Teste. " : "")
						+ (n == 1 ? "Uma pergunta nova espera a equipe" : Numeros.milhar(n) + " perguntas novas esperam a equipe"),
				soDeTeste ? "De uma conta de teste, como a dos revisores das lojas. A resposta sai assinada pela equipe da plataforma."
						: "A resposta sai assinada pela equipe da plataforma.", linhas(lista, mapa), Math.max(0, n - NO_EMAIL), tela,
				"Você recebe este e-mail porque pediu para saber das perguntas à equipe.", tela);
	}

	private static List<PerguntasNoEmail.Linha> linhas(List<PerguntaDaAula> lista, Map<String, CatalogoService.ConteudoNoMapa> mapa) {
		List<PerguntasNoEmail.Linha> linhas = new ArrayList<>();
		for (PerguntaDaAula p : lista.stream().limit(NO_EMAIL).toList()) {
			AulaDaFila aula = FilaDasPerguntas.aulaDoMapa(mapa, p.getConteudo(), p.getAula());
			linhas.add(new PerguntasNoEmail.Linha(aula == null ? "Pergunta sobre a plataforma" : aula.conteudoNome() + ", " + aula.nome(),
					RegrasDaComunidade.comeco(p.getTexto(), TRECHO), p.getContinuaDeId() == null ? null : "Continua uma conversa"));
		}
		return linhas;
	}

	/** Uma falha no envio não derruba a rodada: as perguntas continuam no sino e na tela. */
	private void enviar(String para, PerguntasNoEmail modelo, String chave) {
		var origem = new Correio.Origem(EmailEnviado.Tipo.MENTOR, null, null, null);
		try {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("p", modelo);
			correio.enviar(new EmailSender.Mensagem(List.of(para), modelo.titulo(), templates.process("email/perguntas-das-aulas", contexto),
					List.of(), new EmailSender.Extras(null, Map.of(), chave)), origem);
		}
		catch (RuntimeException e) {
			log.warn("O e-mail das perguntas das aulas não saiu", e);
		}
	}

}
