package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.util.List;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;

/**
 * O e-mail ao plantão quando uma denúncia grave (conteúdo íntimo, risco de vida, violência contra a mulher) esconde
 * algo de todos na hora: vai para a titular e a substituta, só com o motivo, a comunidade, o prazo e o link do painel,
 * nunca o texto denunciado. Sai depois do commit, em segundo plano: um problema no envio não desfaz a denúncia. Sem
 * plantão configurado, fica no log.
 */
@Component
class PlantaoDaModeracao {

	private static final Logger log = LoggerFactory.getLogger(PlantaoDaModeracao.class);

	/** A página das denúncias no painel. */
	static final String DENUNCIAS = "/administrador/comunidade?aba=denuncias";

	private static final String NO_MURAL = "Uma denúncia grave escondeu uma publicação de todos agora. Reveja no painel dentro do prazo: "
			+ "manter a publicação a devolve à comunidade; remover avisa quem escreveu.";

	private static final String NAS_MENSAGENS = "Uma denúncia grave chegou com mensagens de uma conversa. Quem foi denunciado não começa "
			+ "conversas novas até a revisão. Reveja no painel dentro do prazo: manter libera a pessoa; remover apaga as mensagens "
			+ "denunciadas e pausa as dela.";

	/** O e-mail pronto, publicado na transação e enviado depois do commit. */
	record EmailUrgente(List<String> para, String assunto, EmailDoPlantao modelo, Long denuncia) {
	}

	private final PlantaoDaComunidadeRepository plantao;

	private final ApplicationEventPublisher eventos;

	private final ITemplateEngine templates;

	private final Correio correio;

	private final String urlPublica;

	private final Clock clock;

	PlantaoDaModeracao(PlantaoDaComunidadeRepository plantao, ApplicationEventPublisher eventos, ITemplateEngine templates,
			Correio correio, AppProperties propriedades, Clock clock) {
		this.plantao = plantao;
		this.eventos = eventos;
		this.templates = templates;
		this.correio = correio;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
		this.clock = clock;
	}

	/** Avisa o plantão de uma denúncia grave (sai depois do commit). comunidade: o título da comunidade. */
	void avisar(DenunciaDaComunidade d, String comunidade) {
		List<String> para = plantao.findById(PlantaoDaComunidade.UNICO).map(PlantaoDaComunidade::destinatarios).orElse(List.of());
		if (para.isEmpty()) {
			log.warn("Denúncia grave {} sem plantão para avisar: escolha a titular no painel da comunidade", d.getId());
			return;
		}
		MotivoDaDenuncia motivo = d.motivo();
		String prazo = Datas.porExtenso(d.getPrazoEm(), clock.instant());
		boolean mensagens = d.getAlvo() == DenunciaDaComunidade.Alvo.MENSAGENS;
		String titulo = mensagens ? "Denúncia grave nas mensagens" : "Denúncia grave na comunidade";
		var modelo = new EmailDoPlantao(
				"Denúncia grave " + (mensagens ? "nas mensagens" : comunidadeEmMinusculas(comunidade)) + ". Reveja até " + prazo + ".", titulo,
				mensagens ? NAS_MENSAGENS : NO_MURAL, motivo.nome(), comunidade, prazo, urlPublica + DENUNCIAS);
		eventos.publishEvent(new EmailUrgente(para, titulo + ": " + motivo.nome(), modelo, d.getId()));
	}

	@Async
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void enviar(EmailUrgente e) {
		var origem = new Correio.Origem(EmailEnviado.Tipo.COMUNIDADE, null, null, null);
		try {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("a", e.modelo());
			String html = templates.process("email/comunidade-plantao", contexto);
			correio.enviar(new EmailSender.Mensagem(e.para(), e.assunto(), html, List.of()), origem);
		}
		catch (RuntimeException ex) {
			log.warn("O e-mail ao plantão da denúncia {} não saiu", e.denuncia(), ex);
			try {
				correio.naoSaiu(origem, ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
			}
			catch (RuntimeException ignorada) {
				// A auditoria não pode esconder a falha original (já registrada acima).
			}
		}
	}

	/** "na Comunidade da Vale Norte" vira "na comunidade da Vale Norte" no meio da frase. */
	private static String comunidadeEmMinusculas(String titulo) {
		return "na " + (titulo.startsWith("Comunidade") ? "c" + titulo.substring(1) : titulo);
	}

}
