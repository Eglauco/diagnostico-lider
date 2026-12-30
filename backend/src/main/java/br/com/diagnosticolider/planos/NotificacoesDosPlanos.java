package br.com.diagnosticolider.planos;

import static br.com.diagnosticolider.planos.FrasesDosPlanos.dia;
import static br.com.diagnosticolider.planos.FrasesDosPlanos.preco;
import static br.com.diagnosticolider.planos.FrasesDosPlanos.protocolo;
import static br.com.diagnosticolider.planos.FrasesDosPlanos.reais;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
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
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.portal.AvisosDoPortal;
import br.com.diagnosticolider.temporeal.TempoReal;

/**
 * O que a pessoa fica sabendo do plano dela. O e-mail é o comprovante: o resumo do que ela contratou, o protocolo do cancelamento, a data
 * limite de um pagamento que não passou. O sino mostra o que muda o acesso. Os e-mails saem depois do commit, em segundo plano: um problema
 * no envio não desfaz nada. E os aparelhos dela que estão abertos leem o plano de novo na hora: o que foi pago num abre os outros.
 */
@Component
class NotificacoesDosPlanos {

	private static final Logger log = LoggerFactory.getLogger(NotificacoesDosPlanos.class);

	static final String MEU_PLANO = "/portal-lider/meu-plano";

	static final String PLANOS = "/portal-lider/planos";

	/** No rodapé: por que a pessoa recebeu. Quem ganhou o plano ou só pediu o aviso não tem uma assinatura. */
	private static final String DE_QUEM_ASSINA = "Você recebe este e-mail por causa da sua assinatura no Portal do Líder.";

	private static final String DE_QUEM_GANHOU = "Você recebe este e-mail porque ganhou um plano no Portal do Líder.";

	private static final String DE_QUEM_PEDIU = "Você recebe este e-mail porque pediu este aviso no Portal do Líder.";

	private static final String DE_QUEM_TENTOU = "Você recebe este e-mail porque foi assinar um plano no Portal do Líder.";

	/** O e-mail pronto, publicado na transação e enviado depois do commit. */
	record EmailPronto(String para, String assunto, EmailDoPlano modelo) {
	}

	/** entra: a conta está aberta (a suspensa recebe o e-mail sem os botões que levam a uma tela em que ela não entra). */
	record Conta(String email, String nome, boolean entra) {
	}

	private final AvisosDoPortal avisos;

	private final TempoReal aparelhos;

	private final BancoDosPlanos planos;

	private final Provedores provedores;

	private final JdbcClient banco;

	private final ApplicationEventPublisher eventos;

	private final ITemplateEngine templates;

	private final Correio correio;

	private final String urlPublica;

	NotificacoesDosPlanos(AvisosDoPortal avisos, TempoReal aparelhos, BancoDosPlanos planos, Provedores provedores, JdbcClient banco,
			ApplicationEventPublisher eventos, ITemplateEngine templates, Correio correio, AppProperties propriedades) {
		this.avisos = avisos;
		this.aparelhos = aparelhos;
		this.planos = planos;
		this.provedores = provedores;
		this.banco = banco;
		this.eventos = eventos;
		this.templates = templates;
		this.correio = correio;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
	}

	// ------------------------------------------------------------------ os passos da assinatura

	/** Um passo da assinatura, já com o número dele no histórico (o protocolo). */
	void aconteceu(Assinatura a, Mudanca m, long evento, Instant agora) {
		if (a.contaId == null) {
			return;
		}
		nosAparelhos(a.contaId);
		String plano = planos.pago().nome();
		boolean pelaPessoa = m.quem() == Quem.LIDER;
		switch (m.passo()) {
			case COMECOU -> {
				sino(a, evento, "Seu plano " + plano + " começou", "Todos os conteúdos estão abertos para você.", MEU_PLANO);
				email(a, "Sua assinatura do plano " + plano + " começou", "Seu plano " + plano + " começou",
						"Todos os conteúdos estão abertos para você. Guarde este e-mail: ele é o resumo do que você contratou.", "O que você contratou",
						contrato(a, plano, agora), "Ver o meu plano", MEU_PLANO);
			}
			case FALHOU -> {
				String ate = dia(a.abreAte(planos.chaves().diasDeTolerancia()), agora);
				String texto = "Atualize a forma de pagamento " + loja(a).map(l -> FrasesDosPlanos.naLoja(l) + " ").orElse("") + "até " + ate
						+ " para continuar assistindo a tudo.";
				sino(a, evento, "O pagamento do seu plano não passou", texto, MEU_PLANO);
				email(a, "O pagamento do seu plano não passou", "O pagamento não passou",
						"Isso acontece quando o cartão vence, troca de número ou fica sem limite. " + texto, "Sua assinatura", resumo(a, plano),
						"Atualizar o pagamento", MEU_PLANO);
			}
			case SUSPENDEU -> {
				String texto = "O pagamento não passou, e os conteúdos exclusivos fecharam. Assim que ele for feito, tudo volta a abrir. Seu progresso "
						+ "está guardado, e os conteúdos abertos continuam seus.";
				sino(a, evento, "Seu plano " + plano + " parou", texto, MEU_PLANO);
				email(a, "Seu plano " + plano + " parou", "Seu plano " + plano + " parou", texto, "Sua assinatura", resumo(a, plano), "Atualizar o pagamento",
						MEU_PLANO);
			}
			case VOLTOU -> sino(a, evento, "Pagamento confirmado", "Todos os conteúdos estão abertos para você de novo.", MEU_PLANO);
			case CANCELOU -> cancelou(a, plano, pelaPessoa, evento, agora);
			case DESFEZ_CANCELAMENTO -> email(a, "Sua assinatura do plano " + plano + " continua", "Sua assinatura continua",
					"O cancelamento foi desfeito, e a assinatura volta a renovar sozinha.", "Sua assinatura", contrato(a, plano, agora), "Ver o meu plano",
					MEU_PLANO);
			case ENCERROU -> {
				String texto = "Seu progresso e os seus certificados continuam guardados, e os conteúdos abertos continuam seus.";
				sino(a, evento, "Seu plano " + plano + " terminou", texto, MEU_PLANO);
				if (entra(a.contaId)) {
					email(a, "Seu plano " + plano + " terminou", "Seu plano " + plano + " terminou", texto, null, List.of(), "Ver os planos", PLANOS);
				}
			}
			case DESISTIU -> email(a, "Recebemos a sua desistência do plano " + plano, "Assinatura cancelada, com o dinheiro de volta",
					"Você desistiu dentro dos 7 dias. O valor que você pagou volta inteiro, pela mesma forma de pagamento.", "Seu pedido",
					List.of("Protocolo: " + protocolo(evento, agora), "Valor: " + reais(volta(a, m)),
							"No cartão, a devolução pode levar até duas faturas para aparecer."),
					"Ver o meu plano", MEU_PLANO);
			case DEVOLVEU -> {
				String texto = "O valor de " + reais(volta(a, m)) + " volta pela mesma forma de pagamento. No cartão, pode levar até duas faturas para aparecer.";
				sino(a, evento, "O dinheiro da sua assinatura foi devolvido", texto, MEU_PLANO);
				email(a, "O dinheiro da sua assinatura foi devolvido", "Dinheiro devolvido", texto, null, List.of(), "Ver o meu plano", MEU_PLANO);
			}
			case CONTESTOU -> email(a, "Sua assinatura do plano " + plano + " foi encerrada", "Assinatura encerrada",
					"O pagamento foi contestado no banco, e por isso encerramos a assinatura. Se não foi você, ou se foi sem querer, fale com o Suporte.",
					null, List.of(), "Falar com o Suporte", "/portal-lider/suporte?sobre=plano");
			case EM_DOBRO -> {
				String volta = "Cancelamos a segunda, e o valor de " + reais(a.centavos) + " volta pela mesma forma de pagamento. A primeira continua como estava.";
				String naLoja = "Só você pode cancelar a segunda, que foi feita na App Store: no iPhone, abra Ajustes, toque no seu nome e em Assinaturas. "
						+ "O dinheiro de volta se pede em reportaproblem.apple.com.";
				boolean devolveALoja = loja(a).flatMap(LojaDeAplicativos::pedirDeVolta).isPresent();
				String titulo = devolveALoja ? "Você ficou com duas assinaturas" : "Você pagou duas vezes, e uma volta para você";
				String texto = "Você já tinha uma assinatura valendo. " + (devolveALoja ? naLoja : volta);
				sino(a, evento, titulo, texto, MEU_PLANO);
				email(a, titulo, "Um pagamento a mais", texto, null, List.of(), "Ver o meu plano", MEU_PLANO);
			}
			case NAO_APROVOU -> naoAprovou(a, m, plano, evento, agora);
			case PEDIU, RENOVOU, TROCOU_PAGAMENTO, PAGOU_DEPOIS -> {
				// O recibo de cada renovação sai do provedor, e fica também no Meu plano. Do pagamento que caiu depois do fim, ela sabe quando volta.
			}
		}
	}

	private static int volta(Assinatura a, Mudanca m) {
		return m.centavos() == null ? a.centavos : m.centavos();
	}

	/**
	 * O provedor segurou o pagamento para análise e recusou. Quem assinava pela primeira vez continua sem o plano; quem só trocava o cartão não perde nada;
	 * quem devia ainda precisa pagar.
	 */
	private void naoAprovou(Assinatura a, Mudanca m, String plano, long evento, Instant agora) {
		String analise = " passou por uma análise de segurança" + provedores.doCodigo(a.provedor).map(p -> " do " + p.nome()).orElse("") + " e não foi aprovado."
				+ (m.centavos() == null ? "" : " O valor de " + reais(m.centavos()) + " volta inteiro, pela mesma forma de pagamento.");
		if (a.comecouEm == null) {
			String texto = "O seu pagamento" + analise + " O plano " + plano + " não abriu. Tente de novo com outro cartão. Se não der certo, fale com o Suporte.";
			sino(a, evento, "O pagamento não foi aprovado", texto, PLANOS);
			email(a.contaId, "O pagamento do plano " + plano + " não foi aprovado", "O pagamento não foi aprovado", texto, null, List.of(), "Tentar de novo", PLANOS,
					DE_QUEM_TENTOU);
			return;
		}
		if (a.estado == Estado.ATIVA) {
			String texto = "O pagamento com o cartão novo" + analise + " O seu plano continua como estava, com tudo aberto. Se quiser, tente com outro cartão em Meu plano.";
			List<String> linhas = new ArrayList<>(resumo(a, plano));
			if (a.valeAte != null) {
				linhas.add("Próxima cobrança: " + dia(a.valeAte, agora));
			}
			sino(a, evento, "O cartão novo não foi aprovado", texto, MEU_PLANO);
			email(a, "O cartão novo não foi aprovado", "O cartão novo não foi aprovado", texto, "Sua assinatura", linhas, "Ver o meu plano", MEU_PLANO);
			return;
		}
		Instant ate = a.abreAte(planos.chaves().diasDeTolerancia());
		String texto = "O seu pagamento" + analise + " Tente com outro cartão"
				+ (ate == null ? ", e tudo volta a abrir." : " até " + dia(ate, agora) + " para continuar assistindo a tudo.");
		sino(a, evento, "O pagamento não foi aprovado", texto, MEU_PLANO);
		email(a, "O pagamento do seu plano não foi aprovado", "O pagamento não foi aprovado", texto, "Sua assinatura", resumo(a, plano), "Atualizar o pagamento",
				MEU_PLANO);
	}

	private void cancelou(Assinatura a, String plano, boolean pelaPessoa, long evento, Instant agora) {
		boolean continua = a.estado == Estado.CANCELADA;
		String ate = continua ? "Você continua com todos os conteúdos até " + dia(a.valeAte, agora) + "." : "Os conteúdos abertos continuam seus.";
		if (!pelaPessoa) {
			sino(a, evento, "Sua assinatura não vai renovar", "Não haverá novas cobranças. " + ate, MEU_PLANO);
		}
		email(a, "Sua assinatura do plano " + plano + " foi cancelada", "Assinatura cancelada", "Não haverá novas cobranças. " + ate, "Seu cancelamento",
				List.of("Protocolo: " + protocolo(evento, agora), "Plano " + plano + ": " + preco(a.centavos, a.periodo)),
				"Ver o meu plano", MEU_PLANO);
	}

	/** O lembrete de uma cobrança que vai sair. */
	void vaiRenovar(Assinatura a, Instant agora) {
		if (a.contaId == null) {
			return;
		}
		String plano = planos.pago().nome();
		String quando = dia(a.valeAte, agora);
		email(a, "Sua assinatura renova em " + quando, "Sua assinatura renova em " + quando,
				"A próxima cobrança é de " + reais(a.centavos)
						+ loja(a).map(l -> ", " + FrasesDosPlanos.pelaLoja(l)).orElse(a.pagamento == null ? "" : ", no " + a.pagamento)
						+ ". Se quiser continuar, não precisa fazer nada. Se não quiser, cancele " + ondeSeCancela(a).map(onde -> onde + " ").orElse("") + "até a véspera.",
				"Sua assinatura", resumo(a, plano), "Ver o meu plano", MEU_PLANO);
	}

	// ------------------------------------------------------------------ as cortesias e o interesse

	void ganhouCortesia(long conta, long cortesia, Instant ate, Instant agora) {
		nosAparelhos(conta);
		String plano = planos.pago().nome();
		String texto = "Todos os conteúdos estão abertos para você" + (ate == null ? "" : " até " + dia(ate, agora)) + ". É um presente nosso: não há cobrança.";
		avisos.doPlano(conta, "plano:cortesia:" + cortesia, "Você ganhou o plano " + plano, texto, MEU_PLANO);
		email(conta, "Você ganhou o plano " + plano, "Você ganhou o plano " + plano, texto, null, List.of(), "Começar a assistir", "/portal-lider",
				DE_QUEM_GANHOU);
	}

	void cortesiaVaiAcabar(long conta, long cortesia, Instant ate, Instant agora) {
		String plano = planos.pago().nome();
		avisos.doPlano(conta, "plano:cortesia:" + cortesia + ":fim", "Seu plano " + plano + " vai até " + dia(ate, agora),
				"Depois desse dia, os conteúdos abertos e o seu progresso continuam com você.", MEU_PLANO);
	}

	/** A equipe encerrou a cortesia antes do fim. */
	void cortesiaAcabou(long conta, long cortesia) {
		nosAparelhos(conta);
		avisos.doPlano(conta, "plano:cortesia:" + cortesia + ":acabou", "Seu plano " + planos.pago().nome() + " terminou",
				"Os conteúdos abertos e o seu progresso continuam com você.", MEU_PLANO);
	}

	/** Já dá para assinar: para quem pediu para saber. */
	void vendasAbriram(long conta, Instant agora) {
		String plano = planos.pago().nome();
		String texto = "Você pediu para saber quando desse para assinar. O plano " + plano + " abre todos os conteúdos, e você cancela quando quiser.";
		avisos.doPlano(conta, "plano:abriu", "Já dá para assinar o plano " + plano, texto, PLANOS);
		email(conta, "Já dá para assinar o plano " + plano, "Já dá para assinar", texto, null, List.of(), "Conhecer o plano", PLANOS,
				DE_QUEM_PEDIU);
	}

	// ------------------------------------------------------------------ apoio

	/** A loja de aplicativos em que ela foi feita (vazio: no site). */
	private Optional<LojaDeAplicativos> loja(Assinatura a) {
		return provedores.loja(a.provedor);
	}

	/** "na App Store", para a que só a pessoa cancela por lá (vazio: em Meu plano). */
	private Optional<String> ondeSeCancela(Assinatura a) {
		return loja(a).filter(l -> !l.recursos().contains(Recurso.CANCELAR)).map(FrasesDosPlanos::naLoja);
	}

	/** O resumo do contrato, para guardar (art. 4º, IV, do Decreto 7.962/2013). */
	private List<String> contrato(Assinatura a, String plano, Instant agora) {
		List<String> linhas = new ArrayList<>(resumo(a, plano));
		conta(a.contaId).ifPresent(c -> linhas.add("Sua conta: " + c.email() + ". Entre com este mesmo e-mail no computador, no iPhone ou no Android: o "
				+ plano + " abre em todos."));
		if (a.renova()) {
			if (a.valeAte != null) {
				linhas.add("Próxima cobrança: " + dia(a.valeAte, agora) + ". A assinatura renova sozinha " + FrasesDosPlanos.cadaPeriodo(a.periodo)
						+ ", até você cancelar.");
			}
			linhas.add("Para cancelar: " + ondeSeCancela(a).map(onde -> "abra as suas assinaturas " + onde).orElse("abra Meu plano no Portal do Líder")
					+ " quando quiser. Você continua até o fim do período que já pagou.");
		}
		else if (a.valeAte != null) {
			linhas.add("Vale até " + dia(a.valeAte, agora) + ". Não haverá outra cobrança.");
		}
		String naLoja = loja(a).flatMap(LojaDeAplicativos::pedirDeVolta).map(endereco -> endereco.replace("https://", "")).orElse(null);
		Instant desiste = a.desisteAte(agora);
		if (naLoja != null) {
			linhas.add("Para pedir o dinheiro de volta: quem recebe o pedido é a Apple, em " + naLoja + ".");
		}
		else if (desiste != null) {
			linhas.add("Para desistir: até " + dia(desiste, agora) + ", pela mesma tela, você recebe tudo de volta.");
		}
		linhas.add(loja(a).isPresent() ? "O que você viu ao assinar, em " + dia(a.criadaEm, agora) + ": \"" + a.aceite.frase() + "\""
				: "Você marcou, em " + dia(a.criadaEm, agora) + ": \"" + a.aceite.frase() + "\"");
		return linhas;
	}

	private static List<String> resumo(Assinatura a, String plano) {
		List<String> linhas = new ArrayList<>(List.of("Plano " + plano + ": " + preco(a.centavos, a.periodo)));
		if (a.pagamento != null) {
			linhas.add("Pagamento: " + a.pagamento);
		}
		return linhas;
	}

	/** A conta suspensa não recebe o convite de voltar: ela não entra. */
	private boolean entra(long conta) {
		return banco.sql("select ativa from portal_conta where id = :id").param("id", conta).query(Boolean.class).optional().orElse(false);
	}

	/** Só um "leia de novo", depois do commit. Quem está sem a linha descobre ao voltar para a frente ou na próxima leitura. */
	private void nosAparelhos(long conta) {
		aparelhos.avisar(conta, Map.of("t", "plano"));
	}

	private void sino(Assinatura a, long evento, String titulo, String texto, String link) {
		avisos.doPlano(a.contaId, "plano:assinatura:" + a.id + ":" + evento, titulo, texto, link);
	}

	private Optional<Conta> conta(long id) {
		return banco.sql("select email, nome, ativa from portal_conta where id = :id")
			.param("id", id)
			.query((rs, n) -> new Conta(rs.getString("email"), rs.getString("nome"), rs.getBoolean("ativa")))
			.optional();
	}

	private void email(Assinatura a, String assunto, String titulo, String texto, String quadro, List<String> linhas, String botao, String link) {
		email(a.contaId, assunto, titulo, texto, quadro, linhas, botao, link, DE_QUEM_ASSINA);
	}

	private void email(long conta, String assunto, String titulo, String texto, String quadro, List<String> linhas, String botao, String link,
			String porQue) {
		conta(conta).ifPresent(c -> eventos.publishEvent(new EmailPronto(c.email(), assunto,
				new EmailDoPlano(texto, FrasesDosPlanos.primeiroNome(c.nome()), titulo, texto, quadro, linhas, c.entra() ? botao : null, urlPublica + link,
						porQue, c.entra() ? urlPublica + MEU_PLANO : null, urlPublica + "/termos"))));
	}

	@Async
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void enviar(EmailPronto e) {
		var origem = new Correio.Origem(EmailEnviado.Tipo.PLANO, null, null, null);
		try {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("a", e.modelo());
			correio.enviar(new EmailSender.Mensagem(e.para(), e.assunto(), templates.process("email/plano", contexto), List.of()), origem);
		}
		catch (RuntimeException ex) {
			log.warn("Um e-mail do plano não saiu", ex);
			try {
				correio.naoSaiu(origem, AcompanhamentoDasAssinaturas.motivo(ex));
			}
			catch (RuntimeException ignorada) {
				// A auditoria não pode esconder a falha original (já registrada acima).
			}
		}
	}

	/** Quantos dias antes sai o lembrete da renovação: o anual, com mais antecedência. */
	static Duration lembreteAntes(Periodo periodo) {
		return periodo == Periodo.ANUAL ? Duration.ofDays(30) : Duration.ofDays(5);
	}

}
