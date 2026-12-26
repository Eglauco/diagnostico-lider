package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.FilaDoSuporte.Retrato;

/**
 * Os e-mails do Suporte: a resposta que o líder ainda não viu, a cópia que ele pede e o aviso à equipe de que há alguém esperando e ninguém
 * atendendo. Nenhum leva o que foi escrito na conversa, a não ser a cópia, que vai num PDF.
 */
@Component
class EmailsDoSuporte {

	private static final Logger log = LoggerFactory.getLogger(EmailsDoSuporte.class);

	/** Quem não abriu a resposta até aqui provavelmente não viu o celular. */
	private static final Duration SEM_LER = Duration.ofMinutes(10);

	private static final Duration ATE = Duration.ofDays(2);

	private static final Duration ESPERANDO = Duration.ofMinutes(2);

	/** Um recado de ontem não é urgente às 9h em ponto: dá tempo de a equipe chegar. */
	private static final Duration RECADO_ESPERANDO = Duration.ofMinutes(10);

	/** Há quem atenda, com lugar para mais uma, e mesmo assim ninguém assumiu: quem está marcado como disponível pode ter saído da mesa. */
	private static final Duration TOCANDO = Duration.ofMinutes(10);

	private static final Duration ENTRE_AVISOS_A_EQUIPE = Duration.ofMinutes(30);

	/** O serviço de e-mail falhou: a próxima tentativa, ao líder e à equipe. */
	private static final Duration TENTAR_O_LIDER = Duration.ofMinutes(10);

	private static final Duration TENTAR_A_EQUIPE = Duration.ofMinutes(5);

	/** O que o modelo do e-mail mostra. rodape: por que a pessoa recebeu. */
	record Modelo(String titulo, String texto, String detalhe, String botao, String link, String rodape) {
	}

	private final BancoDoSuporte banco;

	private final RegistroDoSuporte registro;

	private final EquipeDoSuporte equipe;

	private final FilaDoSuporte fila;

	private final AjustesDoSuporte ajustes;

	private final PresencaDoLider lideres;

	private final ITemplateEngine templates;

	private final Correio correio;

	private final TransactionTemplate transacao;

	private final Clock clock;

	private final String urlPublica;

	/** Os que não saíram, e quando. Em memória: depois de uma subida do servidor, tentar logo não faz mal. */
	private final Map<Long, Instant> naoSairam = new ConcurrentHashMap<>();

	EmailsDoSuporte(BancoDoSuporte banco, RegistroDoSuporte registro, EquipeDoSuporte equipe, FilaDoSuporte fila, AjustesDoSuporte ajustes,
			PresencaDoLider lideres, ITemplateEngine templates, Correio correio, PlatformTransactionManager transacoes, Clock clock, AppProperties app) {
		this.banco = banco;
		this.registro = registro;
		this.equipe = equipe;
		this.fila = fila;
		this.ajustes = ajustes;
		this.lideres = lideres;
		this.templates = templates;
		this.correio = correio;
		this.transacao = new TransactionTemplate(transacoes);
		this.clock = clock;
		this.urlPublica = app.urlPublica().replaceAll("/+$", "");
	}

	// ------------------------------------------------------------------ ao líder

	/**
	 * Um e-mail por resposta que ficou sem ler, até a pessoa abrir a conversa ou escrever. Marcado antes de sair, para nunca ir dois; o
	 * registro só conta depois que saiu, e o que não saiu é desmarcado.
	 */
	void respostasSemLer() {
		if (!ajustes.geral().emailAoLider()) {
			return;
		}
		Instant agora = RegrasDoSuporte.agora(clock);
		naoSairam.values().removeIf(quando -> !quando.plus(TENTAR_O_LIDER).isAfter(agora));
		for (Long id : banco.paraEmail(agora.minus(ATE), agora.minus(SEM_LER))) {
			if (naoSairam.containsKey(id)) {
				continue;
			}
			Atendimento a = transacao.execute(s -> banco.travar(id).filter(this::semLer).map(x -> {
				x.emailEm = agora;
				banco.salvar(x);
				return x;
			}).orElse(null));
			if (a == null) {
				continue;
			}
			boolean saiu = banco.email(a.contaId).map(email -> resposta(a, email)).orElse(false);
			if (!saiu) {
				naoSairam.put(id, agora);
			}
			transacao.executeWithoutResult(s -> banco.travar(id).ifPresent(x -> {
				if (saiu) {
					registro.anotar(x, "EMAIL", Quem.SISTEMA, null, "a resposta estava sem ler", agora);
				}
				else if (agora.equals(x.emailEm)) {
					x.emailEm = null;
				}
				banco.salvar(x);
			}));
		}
	}

	/** Conferido de novo com o atendimento travado: a pessoa pode ter lido, escrito ou saído neste instante. */
	private boolean semLer(Atendimento a) {
		return a.contaId != null && a.emailEm == null && !a.naFila() && a.lidaPeloLider < a.ultimaSeq && !lideres.naTela(a.contaId)
				&& banco.novasParaOLider(a.id, a.lidaPeloLider) > 0;
	}

	private boolean resposta(Atendimento a, String email) {
		String quem = a.atendenteId == null ? "A equipe" : equipe.daId(a.atendenteId).map(Atendente::nome).orElse("A equipe");
		String titulo = quem + " respondeu ao seu atendimento";
		return enviar(List.of(email), new Modelo(titulo, a.encerrado() ? "Veja a resposta. Se ainda precisar de ajuda, continue a conversa por lá mesmo."
				: "Abra a conversa para continuar de onde parou.", "Protocolo " + a.protocolo(), "Abrir a conversa", endereco(a),
				"Você recebe este e-mail porque pediu ajuda no Suporte e ainda não viu a resposta."), List.of(), "suporte-" + a.id + "-" + a.ultimaSeq);
	}

	/** A cópia que o líder pediu, num PDF. Falso: não saiu, e a tela conta. */
	boolean copia(Atendimento a, String email, byte[] pdf) {
		return enviar(List.of(email), new Modelo("A cópia do seu atendimento", "A conversa inteira está no arquivo deste e-mail.", "Protocolo " + a.protocolo(),
				"Abrir a conversa", endereco(a), "Você recebe este e-mail porque pediu a cópia de um atendimento do Suporte."),
				List.of(new EmailSender.Anexo("atendimento-" + a.protocolo() + ".pdf", pdf)), null);
	}

	private String endereco(Atendimento a) {
		return urlPublica + "/portal-lider/suporte/" + a.id;
	}

	// ------------------------------------------------------------------ à equipe

	/** Alguém espera, o Suporte está aberto e ninguém da equipe está disponível, ou a fila toca há tempo e ninguém assume. */
	void ninguemAtendendo() {
		if (!ajustes.geral().emailAEquipe()) {
			return;
		}
		Retrato r = fila.agora();
		boolean ninguem = r.atendendo().isEmpty();
		if (!r.aberto() || !ninguem && r.ocupadas() >= r.vagas()) {
			return;
		}
		Duration maior = Duration.ZERO;
		int quantos = 0;
		int deTeste = 0;
		for (Atendimento a : ninguem ? r.fila() : r.aoVivo()) {
			Duration espera = r.horario().espera(a.esperaNaFilaDesde(), r.agora());
			if (daPropriaEquipe(a) || espera.compareTo(!ninguem ? TOCANDO : a.recado ? RECADO_ESPERANDO : ESPERANDO) < 0) {
				continue;
			}
			quantos++;
			deTeste += a.teste ? 1 : 0;
			maior = espera.compareTo(maior) > 0 ? espera : maior;
		}
		if (quantos == 0) {
			return;
		}
		List<String> emails = equipe.emails();
		if (emails.isEmpty() || !banco.avisarAEquipe(r.agora(), r.agora().minus(ENTRE_AVISOS_A_EQUIPE))) {
			return;
		}
		String titulo = (deTeste == quantos ? "Teste. " : "")
				+ (quantos == 1 ? "Há 1 pessoa esperando no Suporte" : "Há " + Numeros.milhar(quantos) + " pessoas esperando no Suporte");
		boolean saiu = enviar(emails, new Modelo(titulo, (ninguem ? "Ninguém da equipe está disponível agora." : "A fila está tocando, e ninguém assumiu ainda.")
				+ " Quem espera há mais tempo está na fila há " + ContaDaEspera.tempo(maior.toSeconds()) + ".", null, "Atender agora", urlPublica + "/administrador/suporte",
				"Você recebe este e-mail porque atende o Suporte. Ele sai no máximo a cada 30 minutos."), List.of(), null);
		if (!saiu) {
			banco.avisarDeNovoDepoisDe(r.agora().minus(ENTRE_AVISOS_A_EQUIPE).plus(TENTAR_A_EQUIPE));
		}
	}

	// ------------------------------------------------------------------ apoio

	/** A equipe experimentando o Suporte não chama a equipe. Uma conta de teste chama: o revisor de uma loja espera a resposta. */
	private boolean daPropriaEquipe(Atendimento a) {
		return a.teste && (a.contaId == null || banco.daEquipe(a.contaId));
	}

	/** Uma falha não derruba a rodada: a conversa continua lá, e o celular já foi avisado. */
	private boolean enviar(List<String> para, Modelo modelo, List<EmailSender.Anexo> anexos, String chave) {
		try {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("m", modelo);
			correio.enviar(new EmailSender.Mensagem(para, modelo.titulo(), templates.process("email/suporte", contexto), anexos,
					new EmailSender.Extras(null, Map.of(), chave)), new Correio.Origem(EmailEnviado.Tipo.SUPORTE, null, null, null));
			return true;
		}
		catch (RuntimeException e) {
			log.warn("Um e-mail do Suporte não saiu", e);
			return false;
		}
	}

}
