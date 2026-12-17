package br.com.diagnosticolider.loja;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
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
import br.com.diagnosticolider.portal.AvisosDoPortal;

/**
 * O que o líder fica sabendo de cada pedido. O sino avisa toda mudança; o e-mail sai em quatro momentos:
 * a troca confirmada (na hora ou quando a equipe aprova), o envio de um item físico (com o rastreio), a
 * recusa e o cancelamento pela equipe. O e-mail sai depois do commit, em segundo plano: um problema no envio
 * não desfaz a troca. app.loja.emails=false desliga só os e-mails (para testar trocas sem enviar).
 */
@Component
class NotificacoesDaLoja {

	private static final Logger log = LoggerFactory.getLogger(NotificacoesDaLoja.class);

	static final String PEDIDOS = "/portal-lider/store/pedidos";

	/** O e-mail pronto, publicado na transação e enviado depois do commit. */
	record EmailPronto(String para, String assunto, EmailDaLoja modelo, Long pedido) {
	}

	private final AvisosDoPortal avisos;

	private final ApplicationEventPublisher eventos;

	private final ITemplateEngine templates;

	private final Correio correio;

	private final String urlPublica;

	private final boolean emails;

	NotificacoesDaLoja(AvisosDoPortal avisos, ApplicationEventPublisher eventos, ITemplateEngine templates, Correio correio,
			AppProperties propriedades, @Value("${app.loja.emails:true}") boolean emails) {
		this.avisos = avisos;
		this.eventos = eventos;
		this.templates = templates;
		this.correio = correio;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
		this.emails = emails;
	}

	/** O sino de um pedido. evento: o que aconteceu (a chave não deixa o mesmo aviso entrar duas vezes). */
	void sino(PedidoDaLoja p, String evento, String titulo, String texto) {
		avisos.daLoja(p.getContaId(), "loja:pedido:" + p.getId() + ":" + evento, titulo, texto, PEDIDOS + "#pedido-" + p.getId());
	}

	/** O sino do "Avise-me": o item abriu (ou chegou mais). */
	void itemAbriu(Long conta, ItemDaLoja item, String quando) {
		avisos.daLoja(conta, "loja:item:" + item.getId() + ":" + quando, "Já dá para trocar: " + item.getNome(),
				"Você pediu para ser avisado quando ele abrisse. Os créditos que você já tem valem para ele.", "/portal-lider/store/" + item.getSlug());
	}

	/** Publica o e-mail do pedido (sai depois do commit). link: o caminho do portal do botão (nulo: Meus pedidos). */
	void email(ContasDaLoja.Conta conta, PedidoDaLoja p, String assunto, String titulo, String texto, List<String> linhas,
			String botao, String link) {
		if (!emails || conta == null || conta.email() == null) {
			return;
		}
		String destino = link == null ? PEDIDOS + "#pedido-" + p.getId() : link;
		String absoluto = destino.startsWith("http") ? destino : urlPublica + destino;
		List<String> detalhes = new ArrayList<>(linhas.stream().filter(l -> l != null && !l.isBlank()).toList());
		var modelo = new EmailDaLoja(texto, FormatosDaLoja.primeiroNome(conta.nome()), titulo, texto, p.getItemNome(), p.getNumero(),
				detalhes, botao == null ? "Ver meus pedidos" : botao, absoluto, urlPublica + PEDIDOS);
		eventos.publishEvent(new EmailPronto(conta.email(), assunto, modelo, p.getId()));
	}

	@Async
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void enviar(EmailPronto e) {
		var origem = new Correio.Origem(EmailEnviado.Tipo.LOJA, null, null, null);
		try {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("a", e.modelo());
			String html = templates.process("email/loja-pedido", contexto);
			correio.enviar(new EmailSender.Mensagem(e.para(), e.assunto(), html, List.of()), origem);
		}
		catch (RuntimeException ex) {
			log.warn("O e-mail do pedido {} da Store não saiu", e.pedido(), ex);
			try {
				correio.naoSaiu(origem, ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
			}
			catch (RuntimeException ignorada) {
				// A auditoria não pode esconder a falha original (já registrada acima).
			}
		}
	}

}
