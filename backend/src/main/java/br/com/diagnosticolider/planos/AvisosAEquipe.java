package br.com.diagnosticolider.planos;

import static br.com.diagnosticolider.planos.FrasesDosPlanos.dia;
import static br.com.diagnosticolider.planos.FrasesDosPlanos.reais;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.planos.CasosDaEquipe.Caso;
import br.com.diagnosticolider.planos.CasosDaEquipe.Tipo;

/**
 * O e-mail à equipe quando algo dos planos espera por ela: uma cobrança contestada no banco, que tem prazo para responder, um cancelamento ou uma devolução
 * que o provedor não aceita, uma devolução que não terminou e um aviso dele que não deu certo aqui. Vai para a caixa de contato, no máximo um por hora, com
 * o que ainda não foi contado. Nenhum nome vai nele: só o valor, o prazo e o link da ficha, que pede a senha do painel.
 */
@Component
class AvisosAEquipe {

	private static final Logger log = LoggerFactory.getLogger(AvisosAEquipe.class);

	private static final String NO_PAINEL = "/administrador/planos";

	/** A ficha de uma pessoa, com o código da conta no fim. */
	private static final String FICHA = NO_PAINEL + "/assinantes?conta=";

	/** O que um provedor responde pode ser bem comprido. */
	private static final int RESPOSTA = 300;

	/** O e-mail inteiro. Com um ponto só, o título e o texto são os dele. */
	record EmailDaEquipe(String assunto, String titulo, String texto, List<Ponto> pontos, String botao, String link) {
	}

	/** @param link a ficha da pessoa (nulo: ela excluiu a conta, ou o ponto não é de uma pessoa) */
	record Ponto(String assunto, String titulo, String texto, List<Linha> linhas, String link) {
	}

	record Linha(String rotulo, String valor) {
	}

	private final CasosDaEquipe casos;

	private final BancoDasAssinaturas assinaturas;

	private final AcompanhamentoDasAssinaturas acompanhamento;

	private final Provedores provedores;

	private final ITemplateEngine templates;

	private final Correio correio;

	private final Clock clock;

	private final String para;

	private final String urlPublica;

	AvisosAEquipe(CasosDaEquipe casos, BancoDasAssinaturas assinaturas, AcompanhamentoDasAssinaturas acompanhamento, Provedores provedores,
			ITemplateEngine templates, Correio correio, Clock clock, AppProperties propriedades) {
		this.casos = casos;
		this.assinaturas = assinaturas;
		this.acompanhamento = acompanhamento;
		this.provedores = provedores;
		this.templates = templates;
		this.correio = correio;
		this.clock = clock;
		this.para = propriedades.email().contato();
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
	}

	/** Conta o que há de novo. Só marca depois de o e-mail sair: se ele não sair, a próxima hora tenta de novo. */
	void avisar() {
		Instant agora = clock.instant();
		List<Caso> novos = casos.novos(agora);
		if (novos.isEmpty()) {
			return;
		}
		try {
			correio.enviar(mensagem(novos, agora), new Correio.Origem(EmailEnviado.Tipo.PLANO, null, null, null));
		}
		catch (RuntimeException e) {
			log.warn("O e-mail à equipe sobre os planos não saiu ({} casos). A próxima hora tenta de novo", novos.size(), e);
			return;
		}
		casos.contados(novos, agora);
	}

	private EmailSender.Mensagem mensagem(List<Caso> novos, Instant agora) {
		List<Ponto> pontos = pontos(novos, agora);
		EmailDaEquipe modelo = pontos.size() == 1 ? comUm(pontos.getFirst()) : comVarios(pontos);
		var contexto = new Context(Locale.forLanguageTag("pt-BR"));
		contexto.setVariable("a", modelo);
		return new EmailSender.Mensagem(List.of(para), modelo.assunto(), templates.process("email/planos-equipe", contexto), List.of());
	}

	private EmailDaEquipe comUm(Ponto p) {
		return new EmailDaEquipe(p.assunto(), p.titulo(), p.texto(), List.of(new Ponto(null, null, null, p.linhas(), null)),
				p.link() == null ? "Abrir os planos no painel" : "Abrir a ficha da pessoa", p.link() == null ? urlPublica + NO_PAINEL : p.link());
	}

	/** O assunto é o do mais urgente. */
	private EmailDaEquipe comVarios(List<Ponto> pontos) {
		return new EmailDaEquipe(pontos.getFirst().assunto() + ", e mais " + Numeros.milhar(pontos.size() - 1),
				Numeros.milhar(pontos.size()) + " pontos dos planos esperam a equipe", "Cada um chega uma vez só por e-mail. No painel, ele fica até se resolver.", pontos,
				"Abrir os planos no painel", urlPublica + NO_PAINEL);
	}

	/** Os avisos de um provedor costumam falhar juntos, pelo mesmo motivo: viram um ponto só. */
	private List<Ponto> pontos(List<Caso> novos, Instant agora) {
		List<Ponto> pontos = new ArrayList<>(novos.stream().filter(c -> c.tipo() != Tipo.AVISO).map(c -> ponto(c, agora)).toList());
		Map<String, List<Caso>> avisos = novos.stream()
			.filter(c -> c.tipo() == Tipo.AVISO)
			.collect(Collectors.groupingBy(Caso::provedor, LinkedHashMap::new, Collectors.toList()));
		avisos.values().forEach(doProvedor -> pontos.add(avisos(doProvedor)));
		return pontos;
	}

	private Ponto ponto(Caso c, Instant agora) {
		return switch (c.tipo()) {
			case CONTESTACAO -> {
				String titulo = "Uma cobrança foi contestada no banco";
				yield new Ponto(teste(c) + (c.quando() == null ? titulo : "Cobrança contestada no banco: responda até " + dia(c.quando(), agora)), teste(c) + titulo,
						"O plano da pessoa já foi encerrado. Sem uma resposta da empresa, o valor volta para ela. O que ela aceitou ao assinar, com a data, está "
								+ "na ficha e ajuda a responder.",
						List.of(new Linha("Valor", reais(c.centavos())),
								new Linha("Responda até", c.quando() == null ? "O prazo está no painel do provedor" : Datas.porExtenso(c.quando(), agora)),
								new Linha("Onde", "No painel do provedor (" + nome(c) + "), nas cobranças contestadas (chargeback)")),
						ficha(c));
			}
			case DEVOLUCAO -> pedido(c, "Uma devolução não saiu", "O servidor já pediu várias vezes, e o provedor não aceitou. A pessoa espera o dinheiro. O pedido "
					+ "continua se repetindo sozinho e, se for preciso, a devolução também se faz no painel dele.", agora);
			case DEVOLUCAO_PARADA -> pedido(c, "Uma devolução não terminou", "O dinheiro já deveria ter voltado para a pessoa e ainda não voltou. Veja no painel do "
					+ "provedor o que aconteceu.", agora);
			case CANCELAMENTO -> pedido(c, "Um cancelamento não saiu", "O servidor já pediu várias vezes, e o provedor não aceitou. Enquanto isso, a pessoa ainda "
					+ "pode ser cobrada. O pedido continua se repetindo sozinho e, se for preciso, o cancelamento também se faz no painel dele.", agora);
			case AVISO -> throw new IllegalStateException("Os avisos vão juntos.");
		};
	}

	/** Algo que este servidor pediu ao provedor. */
	private Ponto pedido(Caso c, String titulo, String texto, Instant agora) {
		List<Linha> linhas = new ArrayList<>();
		if (c.tipo() != Tipo.CANCELAMENTO) {
			linhas.add(new Linha("Valor", reais(assinaturas.doId(c.assinatura()).map(acompanhamento::quantoFaltaVoltar).orElse(c.centavos()))));
		}
		linhas.add(new Linha("Pedido em", dia(c.quando(), agora)));
		linhas.add(new Linha("Provedor", nome(c)));
		if (c.resposta() != null) {
			linhas.add(new Linha("O que ele respondeu", BancoDasAssinaturas.cortar(c.resposta(), RESPOSTA)));
		}
		return new Ponto(teste(c) + titulo, teste(c) + titulo, texto, linhas, ficha(c));
	}

	private Ponto avisos(List<Caso> doProvedor) {
		int quantos = doProvedor.size();
		Caso ultimo = doProvedor.getLast();
		String titulo = quantos == 1 ? "Um aviso de pagamento não deu certo" : Numeros.milhar(quantos) + " avisos de pagamento não deram certo";
		return new Ponto(titulo, titulo,
				"O provedor avisou de uma mudança, e o servidor não conseguiu usar o que chegou. Toda madrugada ele confere cada assinatura com o provedor, e isso "
						+ "costuma acertar tudo sozinho. Se acontecer de novo, fale com quem cuida do sistema.",
				List.of(new Linha("Provedor", nome(ultimo)),
						new Linha("O que aconteceu", ultimo.resposta() == null ? "Sem detalhe" : BancoDasAssinaturas.cortar(ultimo.resposta(), RESPOSTA))),
				null);
	}

	private static String teste(Caso c) {
		return c.teste() ? "Teste. " : "";
	}

	private String ficha(Caso c) {
		return c.conta() == null ? null : urlPublica + FICHA + c.conta();
	}

	/** O nome do provedor (o código, se ele já não está neste servidor). */
	private String nome(Caso c) {
		return provedores.doCodigo(c.provedor()).map(ProvedorDePagamentos::nome).orElse(c.provedor());
	}

}
