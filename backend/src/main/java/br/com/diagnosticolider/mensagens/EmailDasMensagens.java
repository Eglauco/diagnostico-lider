package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.mensagens.MensagensDtos.Item;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;

/**
 * O e-mail de quem ficou horas sem abrir uma mensagem: no máximo um por dia, só com os nomes, nunca com o que foi escrito. Nasce
 * desligado (MENSAGENS_EMAIL_ATIVO); cada pessoa ainda pode desligar o dela em Mensagens, Ajustes.
 */
@Component
class EmailDasMensagens {

	private static final Logger log = LoggerFactory.getLogger(EmailDasMensagens.class);

	private static final int POR_RODADA = 100;

	/** O que o modelo do e-mail mostra. */
	record Modelo(String titulo, String texto, String botao, String link, String preferencia) {
	}

	private final MensagensProperties propriedades;

	private final BancoDasConversas conversas;

	private final ItensDaLista itens;

	private final ITemplateEngine templates;

	private final Correio correio;

	private final EntradaNasMensagens entrada;

	private final String urlPublica;

	EmailDasMensagens(MensagensProperties propriedades, BancoDasConversas conversas, ItensDaLista itens, ITemplateEngine templates, Correio correio,
			EntradaNasMensagens entrada, AppProperties app) {
		this.propriedades = propriedades;
		this.conversas = conversas;
		this.itens = itens;
		this.templates = templates;
		this.correio = correio;
		this.entrada = entrada;
		this.urlPublica = app.urlPublica().replaceAll("/+$", "");
	}

	void mandar() {
		if (!propriedades.emails()) {
			return;
		}
		Instant agora = entrada.agora();
		List<BancoDasConversas.ParaEmail> quem = conversas.paraEmail(agora.minus(RegrasDasMensagens.EMAIL_DEPOIS_DE),
				agora.minus(RegrasDasMensagens.EMAIL_ATE), agora.minus(RegrasDasMensagens.ENTRE_EMAILS), agora, POR_RODADA);
		for (BancoDasConversas.ParaEmail p : quem) {
			Set<String> bloqueados = conversas.codigosBloqueados(p.contaId());
			List<Item> esperam = itens.lista(p.contaId(), conversas.ajuste(p.contaId()))
				.stream()
				.filter(i -> i.naoLidas() > 0 && !i.silenciada() && !i.arquivada() && i.pessoa() != null && !bloqueados.contains(i.codigo()))
				.toList();
			if (!esperam.isEmpty() && conversas.mandouEmail(p.contaId(), agora.minus(RegrasDasMensagens.ENTRE_EMAILS), agora)) {
				enviar(p, modelo(esperam), agora);
			}
		}
	}

	private Modelo modelo(List<Item> esperam) {
		List<String> escreveram = new ArrayList<>();
		List<String> pediram = new ArrayList<>();
		for (Item i : esperam) {
			(i.situacao().equals(QuemPodeEscrever.Situacao.PEDIDO_RECEBIDO.naApi()) ? pediram : escreveram).add(i.nome());
		}
		List<String> nomes = escreveram.isEmpty() ? pediram : escreveram;
		String verbo = escreveram.isEmpty() ? nomes.size() == 1 ? " quer conversar com você" : " querem conversar com você"
				: nomes.size() == 1 ? " escreveu para você" : " escreveram para você";
		String texto = escreveram.isEmpty() || pediram.isEmpty() ? "Responda quando puder. A mensagem está na sua conta, só para vocês dois."
				: "E " + (pediram.size() == 1 ? "um líder quer" : Numeros.milhar(pediram.size()) + " líderes querem") + " conversar com você. Responda quando puder.";
		String lista = urlPublica + "/portal-lider/mensagens";
		return new Modelo(RegrasDasMensagens.nomes(nomes) + verbo, texto, "Abrir as mensagens",
				esperam.size() == 1 ? lista + "/" + esperam.getFirst().codigo() : lista, lista + "/ajustes");
	}

	/** Uma falha não derruba a rodada: a mensagem continua esperando na lista. */
	private void enviar(BancoDasConversas.ParaEmail p, Modelo modelo, Instant agora) {
		try {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("m", modelo);
			correio.enviar(new EmailSender.Mensagem(List.of(p.email()), modelo.titulo(), templates.process("email/mensagens-esperando", contexto),
					List.of(), new EmailSender.Extras(null, Map.of(), "mensagens-" + p.contaId() + "-" + LocalDate.ofInstant(agora, Datas.FUSO))),
					new Correio.Origem(EmailEnviado.Tipo.MENSAGENS, null, null, null));
		}
		catch (RuntimeException e) {
			log.warn("O e-mail das mensagens que esperam não saiu", e);
		}
	}

}
