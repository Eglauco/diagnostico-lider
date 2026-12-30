package br.com.diagnosticolider.comunidade;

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

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.portal.ContasSuspensas.Suspensa;

/**
 * O e-mail de quem teve a conta suspensa, com a regra, o que a pessoa fez e como pedir a revisão, e o de quando a suspensão é desfeita. Sai
 * depois do commit, em segundo plano: um problema no envio não desfaz a decisão.
 */
@Component
class EmailsDaSuspensao {

	private static final Logger log = LoggerFactory.getLogger(EmailsDaSuspensao.class);

	/** O e-mail pronto, publicado na transação e enviado depois do commit. */
	record Pronto(String para, String assunto, EmailDaSuspensao modelo, long suspensao) {
	}

	private final ApplicationEventPublisher eventos;

	private final ITemplateEngine templates;

	private final Correio correio;

	private final String urlPublica;

	EmailsDaSuspensao(ApplicationEventPublisher eventos, ITemplateEngine templates, Correio correio, AppProperties propriedades) {
		this.eventos = eventos;
		this.templates = templates;
		this.correio = correio;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
	}

	/** assinatura: o que acontece com o plano pago da pessoa (nulo: não assina). */
	void suspensa(Suspensa s, MotivoDaDenuncia motivo, String assinatura) {
		eventos.publishEvent(new Pronto(s.email(), "Suspendemos a sua conta", modelo(s, false, motivo.nome(), s.explicacao(), assinatura), s.id()));
	}

	void desfeita(Suspensa s, String assinatura) {
		eventos.publishEvent(new Pronto(s.email(), "A sua conta voltou", modelo(s, true, null, null, assinatura), s.id()));
	}

	private EmailDaSuspensao modelo(Suspensa s, boolean voltou, String regra, String explicacao, String assinatura) {
		return new EmailDaSuspensao(RegrasDaComunidade.primeiroNome(s.nome()), voltou, regra, explicacao, assinatura, urlPublica + "/excluir-conta",
				urlPublica + "/portal-lider");
	}

	@Async
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void enviar(Pronto e) {
		var origem = new Correio.Origem(EmailEnviado.Tipo.COMUNIDADE, null, null, null);
		try {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("s", e.modelo());
			correio.enviar(new EmailSender.Mensagem(List.of(e.para()), e.assunto(), templates.process("email/conta-suspensa", contexto), List.of()),
					origem);
		}
		catch (RuntimeException ex) {
			log.warn("O e-mail da suspensão {} não saiu", e.suspensao(), ex);
			try {
				correio.naoSaiu(origem, ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
			}
			catch (RuntimeException ignorada) {
				// A auditoria não pode esconder a falha original (já registrada acima).
			}
		}
	}

}
