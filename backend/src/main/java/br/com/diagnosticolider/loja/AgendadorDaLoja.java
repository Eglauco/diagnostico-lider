package br.com.diagnosticolider.loja;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * As rotinas da Store:
 * - a cada 10 minutos, as boas-vindas de quem concluiu o primeiro conteúdo (quem abre a Store recebe na hora);
 * - a cada hora, o lembrete das turmas do dia seguinte, com o link da sala (o sino e o e-mail), e o fim dos encontros que já aconteceram;
 * - a cada 5 minutos, o lembrete de quem tem encontro na próxima hora;
 * - todo dia de manhã, o "Avise-me" do que voltou sem a equipe mexer (a tiragem nova, a unidade de um pedido cancelado);
 * - todo dia, apaga o endereço dos pedidos terminados há mais de 90 dias (ficam a cidade e o estado).
 */
@Component
class AgendadorDaLoja {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDaLoja.class);

	/** Quanto tempo o endereço fica guardado depois que o pedido termina. */
	static final Duration GUARDA_DO_ENDERECO = Duration.ofDays(90);

	private final MovimentoDeCreditosRepository movimentos;

	private final PedidoDaLojaRepository pedidos;

	private final EncontrosDaLoja encontros;

	private final PedidosDaLoja operacoes;

	private final AviseMe aviseMe;

	private final TransactionTemplate transacao;

	private final Clock clock;

	AgendadorDaLoja(MovimentoDeCreditosRepository movimentos, PedidoDaLojaRepository pedidos, EncontrosDaLoja encontros, PedidosDaLoja operacoes,
			AviseMe aviseMe, TransactionTemplate transacao, Clock clock) {
		this.movimentos = movimentos;
		this.pedidos = pedidos;
		this.encontros = encontros;
		this.operacoes = operacoes;
		this.aviseMe = aviseMe;
		this.transacao = transacao;
		this.clock = clock;
	}

	@Scheduled(cron = "0 5/10 * * * *", zone = "America/Sao_Paulo")
	void boasVindas() {
		Integer novas = transacao.execute(s -> movimentos.darBoasVindas(null, CreditosDaLoja.BOAS_VINDAS));
		if (novas != null && novas > 0) {
			log.info("Loja: boas-vindas para {} conta(s)", novas);
		}
	}

	@Scheduled(cron = "0 15 * * * *", zone = "America/Sao_Paulo")
	void lembrarTurmas() {
		Instant agora = clock.instant();
		cadaUm("o lembrete da véspera",
				() -> pedidos.paraLembrar(agora, agora.plus(EncontrosDaLoja.VESPERA)).stream().map(PedidoDaLoja::getId).toList(), encontros::lembrarDaVespera);
	}

	@Scheduled(cron = "0 2/5 * * * *", zone = "America/Sao_Paulo")
	void lembrarDaHora() {
		Instant agora = clock.instant();
		cadaUm("o lembrete da hora", () -> pedidos.paraLembrarDaHora(agora, agora.plus(EncontrosDaLoja.UMA_HORA)), encontros::lembrarDaHora);
	}

	/** O encontro que passou: o pedido confirmado fica como realizado; o que a equipe não confirmou devolve os créditos. */
	@Scheduled(cron = "0 25 * * * *", zone = "America/Sao_Paulo")
	void fecharEncontros() {
		Instant agora = clock.instant();
		cadaUm("o fim do encontro", () -> pedidos.comEncontroComecado(agora, false), encontros::realizar);
		cadaUm("a devolução sem confirmação", () -> pedidos.comEncontroComecado(agora, true), encontros::devolverSemConfirmacao);
	}

	@Scheduled(cron = "0 10 8 * * *", zone = "America/Sao_Paulo")
	void avisarQuemEspera() {
		aviseMe.conferirSemData();
	}

	/** Um pedido por transação: o que falha não segura os outros, e a próxima rodada tenta de novo. */
	private void cadaUm(String oQue, Supplier<List<Long>> quais, Consumer<Long> fazer) {
		List<Long> ids = transacao.execute(s -> quais.get());
		for (Long id : ids == null ? List.<Long>of() : ids) {
			try {
				transacao.executeWithoutResult(s -> fazer.accept(id));
			}
			catch (RuntimeException e) {
				log.warn("Loja: {} do pedido {} falhou", oQue, id, e);
			}
		}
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
			log.info("Loja: endereço apagado em {} pedido(s)", apagados);
		}
	}

}
