package br.com.diagnosticolider.loja;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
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
 * O que o líder fica sabendo de cada pedido. O sino avisa toda mudança; o e-mail sai quando o pedido é confirmado (na hora ou quando a
 * equipe aprova), no envio de um item físico (com o rastreio), na recusa e no cancelamento pela equipe. Num encontro, também quando a data
 * ou o link da sala muda, um dia antes e uma hora antes ({@link EncontrosDaLoja}). O "Avise-me" chega pelos dois caminhos: a pessoa pediu.
 * O e-mail sai depois do commit, em segundo plano: um problema no envio não desfaz a troca. app.loja.emails=false desliga só os e-mails
 * (para testar trocas sem enviar).
 */
@Component
class NotificacoesDaLoja {

	private static final Logger log = LoggerFactory.getLogger(NotificacoesDaLoja.class);

	static final String PEDIDOS = "/portal-lider/loja/pedidos";

	/** O encontro para a agenda da pessoa: os dois links e o arquivo, que vai anexado. */
	record Convite(String google, String arquivo, String ics) {
	}

	/** O e-mail pronto, publicado na transação e enviado depois do commit. ics: o arquivo de agenda (nulo: não é um encontro). */
	record EmailPronto(String para, String assunto, EmailDaLoja modelo, Long pedido, String ics) {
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

	/** O "Avise-me": o item abriu (ou chegou mais). */
	void itemAbriu(Collection<ContasDaLoja.Conta> contas, ItemDaLoja item, String quando) {
		contas.forEach(c -> aviso(c, item, quando, "Já dá para pedir: " + item.getNome(),
				"Você pediu este aviso. Os créditos que você já tem valem para ele.", null, "Ver o item"));
	}

	/** O "Avise-me" de um encontro: abriu uma data. Quem recebe já saiu da lista, então o aviso não se repete. */
	void dataAberta(Collection<ContasDaLoja.Conta> contas, ItemDaLoja item, OpcaoDoItem turma, Instant agora) {
		String quando = FormatosDaLoja.diaComHora(turma.getInicio());
		contas.forEach(c -> aviso(c, item, "turma:" + turma.getId() + ":" + agora.toEpochMilli(), "Abriu uma data: " + item.getNome(),
				"Você pediu este aviso. As vagas são por ordem de pedido.", quando, "Garantir a minha vaga"));
	}

	/** O "Avise-me" de um encontro cheio: alguém cancelou. No máximo um aviso por turma por dia. */
	void vagaAberta(Collection<ContasDaLoja.Conta> contas, ItemDaLoja item, OpcaoDoItem turma, LocalDate hoje) {
		String quando = FormatosDaLoja.diaComHora(turma.getInicio());
		contas.forEach(c -> aviso(c, item, "vaga:" + turma.getId() + ":" + hoje, "Abriu uma vaga: " + item.getNome(),
				"A turma estava cheia, e uma vaga acabou de abrir. Quem pedir primeiro fica com ela.", quando, "Garantir a minha vaga"));
	}

	/** Um aviso do "Avise-me", no sino e por e-mail. quando: a data do encontro (nula: não é um encontro). */
	private void aviso(ContasDaLoja.Conta conta, ItemDaLoja item, String chave, String titulo, String texto, String quando, String botao) {
		String pagina = "/portal-lider/loja/" + item.getSlug();
		avisos.daLoja(conta.id(), "loja:item:" + item.getId() + ":" + chave, titulo, quando == null ? texto : maiuscula(quando) + ". " + texto, pagina);
		if (!emails || conta.email() == null) {
			return;
		}
		var modelo = new EmailDaLoja(texto, FormatosDaLoja.primeiroNome(conta.nome()), titulo, texto, item.getNome(), null,
				quando == null ? List.of(FormatosDaLoja.creditos(item.getPreco())) : List.of(maiuscula(quando), FormatosDaLoja.creditos(item.getPreco())),
				botao, urlPublica + pagina, urlPublica + PEDIDOS, null, null);
		eventos.publishEvent(new EmailPronto(conta.email(), titulo, modelo, null, null));
	}

	static String maiuscula(String texto) {
		return Character.toUpperCase(texto.charAt(0)) + texto.substring(1);
	}

	/** Publica o e-mail do pedido (sai depois do commit). link: o caminho do portal do botão (nulo: Meus pedidos). */
	void email(ContasDaLoja.Conta conta, PedidoDaLoja p, String assunto, String titulo, String texto, List<String> linhas,
			String botao, String link) {
		email(conta, p, assunto, titulo, texto, linhas, botao, link, null);
	}

	/** O e-mail de um pedido com o encontro para pôr na agenda. */
	void email(ContasDaLoja.Conta conta, PedidoDaLoja p, String assunto, String titulo, String texto, List<String> linhas,
			String botao, String link, Convite convite) {
		if (!emails || conta == null || conta.email() == null) {
			return;
		}
		String destino = link == null ? PEDIDOS + "#pedido-" + p.getId() : link;
		String absoluto = destino.startsWith("http") ? destino : urlPublica + destino;
		List<String> detalhes = new ArrayList<>(linhas.stream().filter(l -> l != null && !l.isBlank()).toList());
		var modelo = new EmailDaLoja(texto, FormatosDaLoja.primeiroNome(conta.nome()), titulo, texto, p.getItemNome(), p.getNumero(),
				detalhes, botao == null ? "Ver meus pedidos" : botao, absoluto, urlPublica + PEDIDOS, convite == null ? null : convite.google(),
				convite == null ? null : convite.arquivo());
		eventos.publishEvent(new EmailPronto(conta.email(), assunto, modelo, p.getId(), convite == null ? null : convite.ics()));
	}

	@Async
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void enviar(EmailPronto e) {
		var origem = new Correio.Origem(EmailEnviado.Tipo.LOJA, null, null, null);
		try {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("a", e.modelo());
			String html = templates.process("email/loja-pedido", contexto);
			List<EmailSender.Anexo> anexos = e.ics() == null ? List.of()
					: List.of(new EmailSender.Anexo("encontro.ics", e.ics().getBytes(StandardCharsets.UTF_8)));
			correio.enviar(new EmailSender.Mensagem(e.para(), e.assunto(), html, anexos), origem);
		}
		catch (RuntimeException ex) {
			log.warn("O e-mail do pedido {} da Loja não saiu", e.pedido(), ex);
			try {
				correio.naoSaiu(origem, ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
			}
			catch (RuntimeException ignorada) {
				// A auditoria não pode esconder a falha original (já registrada acima).
			}
		}
	}

}
