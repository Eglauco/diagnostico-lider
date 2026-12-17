package br.com.diagnosticolider.loja;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * As rotinas da Store:
 * - a cada 10 minutos, as boas-vindas de quem concluiu o primeiro conteúdo (quem abre a Store recebe na hora);
 * - a cada hora, o lembrete das turmas do dia seguinte, com o link da sala (o sino e o e-mail);
 * - todo dia, apaga o endereço dos pedidos terminados há mais de 90 dias (ficam a cidade e o estado).
 */
@Component
class AgendadorDaLoja {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDaLoja.class);

	/** Quanto tempo o endereço fica guardado depois que o pedido termina. */
	static final Duration GUARDA_DO_ENDERECO = Duration.ofDays(90);

	/** O lembrete sai até um dia antes da turma (a rotina roda de hora em hora). */
	static final Duration LEMBRETE_ANTES = Duration.ofHours(24);

	private final MovimentoDeCreditosRepository movimentos;

	private final PedidoDaLojaRepository pedidos;

	private final OpcaoDoItemRepository opcoes;

	private final ContasDaLoja contas;

	private final PedidosDaLoja operacoes;

	private final NotificacoesDaLoja notificacoes;

	private final TransactionTemplate transacao;

	private final Clock clock;

	AgendadorDaLoja(MovimentoDeCreditosRepository movimentos, PedidoDaLojaRepository pedidos, OpcaoDoItemRepository opcoes,
			ContasDaLoja contas, PedidosDaLoja operacoes, NotificacoesDaLoja notificacoes, TransactionTemplate transacao, Clock clock) {
		this.movimentos = movimentos;
		this.pedidos = pedidos;
		this.opcoes = opcoes;
		this.contas = contas;
		this.operacoes = operacoes;
		this.notificacoes = notificacoes;
		this.transacao = transacao;
		this.clock = clock;
	}

	@Scheduled(cron = "0 5/10 * * * *", zone = "America/Sao_Paulo")
	void boasVindas() {
		Integer novas = transacao.execute(s -> movimentos.darBoasVindas(null, CreditosDaLoja.BOAS_VINDAS));
		if (novas != null && novas > 0) {
			log.info("Store: boas-vindas para {} conta(s)", novas);
		}
	}

	@Scheduled(cron = "0 15 * * * *", zone = "America/Sao_Paulo")
	void lembrarTurmas() {
		Instant agora = clock.instant();
		List<Long> ids = transacao.execute(s -> pedidos.paraLembrar(agora, agora.plus(LEMBRETE_ANTES)).stream().map(PedidoDaLoja::getId).toList());
		for (Long id : ids == null ? List.<Long>of() : ids) {
			try {
				transacao.executeWithoutResult(s -> lembrar(id, agora));
			}
			catch (RuntimeException e) {
				log.warn("Store: o lembrete do pedido {} falhou", id, e);
			}
		}
	}

	private void lembrar(Long id, Instant agora) {
		PedidoDaLoja p = pedidos.travar(id).orElse(null);
		if (p == null || !p.isAberto() || p.isAguardaAprovacao() || p.getOpcaoId() == null) {
			return;
		}
		OpcaoDoItem turma = opcoes.findById(p.getOpcaoId()).orElse(null);
		if (turma == null || turma.getInicio() == null) {
			return;
		}
		p.lembrar(agora);
		String quando = FormatosDaLoja.diaComHora(turma.getInicio());
		String link = turma.getLinkDaSala();
		notificacoes.sino(p, "lembrete", "Amanhã: " + p.getItemNome(),
				link == null ? quando + ". A equipe manda o link da sala por aqui." : quando + ". O link da sala está em Meus pedidos.");
		List<String> linhas = new ArrayList<>();
		linhas.add(quando);
		if (link == null) {
			linhas.add("A equipe manda o link da sala antes do início.");
		}
		notificacoes.email(contas.conta(p.getContaId()).orElse(null), p, "Amanhã: " + p.getItemNome(), "Está chegando",
				"Sua vaga está garantida. Guarde o horário e entre pelo botão abaixo na hora marcada.", linhas,
				link == null ? null : "Entrar na sala", link);
	}

	@Scheduled(cron = "0 40 3 * * *", zone = "America/Sao_Paulo")
	void apagarEnderecos() {
		Instant agora = clock.instant();
		List<Long> ids = transacao.execute(
				s -> pedidos.comEnderecoVencido(agora.minus(GUARDA_DO_ENDERECO)).stream().map(PedidoDaLoja::getId).toList());
		int apagados = 0;
		for (Long id : ids == null ? List.<Long>of() : ids) {
			transacao.executeWithoutResult(s -> pedidos.travar(id).ifPresent(p -> {
				p.apagarEndereco(agora);
				operacoes.evento(p, EventoDoPedido.Tipo.ENDERECO_APAGADO, p.getEtapa(),
						"Endereço apagado (90 dias depois do fim do pedido); ficaram a cidade e o estado", agora, PedidosDaLoja.Autor.SISTEMA);
			}));
			apagados++;
		}
		if (apagados > 0) {
			log.info("Store: endereço apagado em {} pedido(s)", apagados);
		}
	}

}
