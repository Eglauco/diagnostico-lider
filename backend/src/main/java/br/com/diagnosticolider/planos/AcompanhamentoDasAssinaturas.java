package br.com.diagnosticolider.planos;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;

/**
 * Deixa cada assinatura daqui igual à do provedor. Um caminho só para tudo ({@link #conferir}): a volta do pagamento, um aviso, a rotina de
 * hora em hora e o botão da equipe perguntam ao provedor como ela está agora e gravam a resposta. O que falta pedir a ele (parar de cobrar,
 * devolver) fica anotado na transação do fato, sai depois dela e se repete até dar certo.
 */
@Component
class AcompanhamentoDasAssinaturas {

	private static final Logger log = LoggerFactory.getLogger(AcompanhamentoDasAssinaturas.class);

	/** Por quanto tempo uma que acabou ainda é conferida: um boleto antigo ainda pode ser pago, e o aviso dele pode se perder. */
	private static final Duration DE_OLHO_NAS_QUE_ACABARAM = Duration.ofDays(60);

	/** Quantas vezes o pedido insiste com um provedor que diz não conhecer a assinatura: uns 5 dias. A que acabou faz tempo, ele esquece. */
	private static final int SEM_CONHECER = 9;

	/** De quantas páginas de pagamento abertas pela mesma pessoa se pergunta de uma vez. */
	private static final int PAGINAS_ABERTAS = 3;

	/** Há algo a pedir ao provedor, anotado na transação que acabou de gravar. */
	record HaOQueDesfazer() {
	}

	private final BancoDasAssinaturas banco;

	private final Provedores provedores;

	private final NotificacoesDosPlanos notificacoes;

	private final ApplicationEventPublisher eventos;

	private final TransactionTemplate transacao;

	private final Clock clock;

	AcompanhamentoDasAssinaturas(BancoDasAssinaturas banco, Provedores provedores, NotificacoesDosPlanos notificacoes, ApplicationEventPublisher eventos,
			TransactionTemplate transacao, Clock clock) {
		this.banco = banco;
		this.provedores = provedores;
		this.notificacoes = notificacoes;
		this.eventos = eventos;
		this.transacao = transacao;
		this.clock = clock;
	}

	/** Quem cuida desta assinatura. */
	ProvedorDePagamentos provedorDe(Assinatura a) {
		return provedores.doCodigo(a.provedor)
			.orElseThrow(() -> FalhaNoProvedor.definitiva("Este servidor não tem mais o provedor \"" + a.provedor + "\"."));
	}

	/** Foi feita numa loja de aplicativos que só deixa a própria pessoa cancelar e pedir o dinheiro de volta (a App Store). */
	boolean soAPessoaDesfaz(Assinatura a) {
		return provedores.loja(a.provedor).filter(loja -> !loja.recursos().contains(Recurso.CANCELAR)).isPresent();
	}

	// ------------------------------------------------------------------ conferir

	/** Pergunta ao provedor como ela está e grava. Fora de transação: fala com a rede. Lança {@link FalhaNoProvedor}. */
	Assinatura conferir(long id) {
		return conferir(id, null);
	}

	/** doAviso: os códigos que vieram num aviso, para o que ainda não se sabe daqui (nulos: nenhum). */
	Assinatura conferir(long id, Referencias doAviso) {
		Leitura lida = ler(id, doAviso);
		if (lida.retrato() != null && lida.retrato().aEntregar() && lida.assinatura().estado.valendo()) {
			entregar(lida.assinatura());
		}
		return lida.assinatura();
	}

	/**
	 * A pessoa pagou, fechou a página antes de voltar, e o aviso do provedor ainda não chegou: sem esta pergunta, ela pagaria outra vez.
	 * faz: há quanto tempo, pelo menos, ninguém pergunta. Sem resposta, fica o que já se sabia.
	 */
	void conferirAQueEspera(long conta, Duration faz) {
		Instant antes = clock.instant().minus(faz);
		conferirTodas(banco.daConta(conta)
			.stream()
			.filter(a -> a.estado == Estado.PENDENTE && a.checkoutUrl != null && (a.conferidaEm == null || a.conferidaEm.isBefore(antes)))
			.map(a -> a.id)
			.limit(PAGINAS_ABERTAS)
			.toList());
	}

	/** O mesmo, sem fazer a tela esperar: se deu certo, o plano se abre sozinho nela ({@link NotificacoesDosPlanos}). */
	@Async
	void conferirDepoisAQueEspera(long conta, Duration faz) {
		conferirAQueEspera(conta, faz);
	}

	/** Se a loja não responder agora, a próxima conferência pede de novo: ela espera 3 dias. */
	private void entregar(Assinatura a) {
		try {
			provedores.loja(a.provedor).ifPresent(loja -> loja.entregar(a.referencias()));
		}
		catch (FalhaNoProvedor e) {
			log.warn("A loja não recebeu a entrega da assinatura {}: {}", a.id, motivo(e));
		}
	}

	/** A assinatura como ficou e o que o provedor disse dela (nulo: ele não a conhece). */
	private record Leitura(Assinatura assinatura, Retrato retrato) {
	}

	private Leitura ler(long id, Referencias doAviso) {
		for (int vez = 0; vez < 3; vez++) {
			Assinatura antes = banco.doId(id).orElseThrow(() -> new NaoEncontradoException("Esta assinatura não existe."));
			Instant comecou = clock.instant();
			Retrato retrato = provedorDe(antes).consultar(antes.referencias().comOQueFalta(doAviso)).orElse(null);
			Assinatura depois = transacao.execute(t -> gravar(id, retrato, comecou));
			if (depois != null) {
				return new Leitura(depois, retrato);
			}
		}
		throw FalhaNoProvedor.passageira("Várias leituras desta assinatura ao mesmo tempo.", null);
	}

	/** Grava o que o provedor disse. Nulo: outra leitura, começada depois desta, já gravou, e esta pode estar velha. */
	private Assinatura gravar(long id, Retrato lido, Instant comecou) {
		Assinatura a = banco.travar(id).orElseThrow(() -> new NaoEncontradoException("Esta assinatura não existe."));
		if (a.conferidaEm != null && a.conferidaEm.isAfter(comecou)) {
			return null;
		}
		a.conferidaEm = comecou;
		if (lido == null) {
			banco.salvar(a);
			return a;
		}
		// Quem cancelou por aqui não volta a renovar porque o provedor ainda não soube.
		boolean mandouParar = banco.vaiDesfazer(id);
		Retrato r = mandouParar ? lido.semRenovar() : lido;
		Instant agora = clock.instant();
		boolean valia = a.estado.valendo();
		boolean comecara = a.comecouEm != null;
		boolean desfeita = a.desfeita;
		Instant parou = a.encerradaEm == null ? a.canceladaEm : a.encerradaEm;
		String codigoLa = a.assinaturaRef;
		List<Mudanca> mudou = new ArrayList<>(a.acompanhar(r, agora));
		if (!Objects.equals(codigoLa, a.assinaturaRef)) {
			if (desfeita && !banco.comOMesmoCodigo(a).isEmpty()) {
				// A compra continuou em outra assinatura, e o que a loja conta agora é dela.
				a.assinaturaRef = codigoLa;
				banco.salvar(a);
				return a;
			}
			soltar(a, agora);
		}
		List<BancoDasAssinaturas.Cobranca> emAnalise = desfeita ? List.of() : emAnalise(id);
		List<CobrancaNoProvedor> novas = guardarAsCobrancas(a, r, agora);
		verSeNaoAprovou(a, r, emAnalise, mudou, agora);
		boolean pagouAgora = passou(mudou, Passo.COMECOU) || novas.stream().anyMatch(c -> Assinatura.pagaDesde(c.pagaEm(), parou));
		// Quem cancelou já ouviu que não haveria outra cobrança. O provedor ainda não sabia, e cobrou.
		boolean cobrouSemPoder = mandouParar && comecara && !novas.isEmpty() && (passou(mudou, Passo.RENOVOU) || passou(mudou, Passo.VOLTOU));
		if (a.estado.valendo() && (cobrouSemPoder || pagouAgora && ninguemUsa(a))) {
			devolverInteira(a, a.contaId == null ? "A conta foi excluída antes do pagamento."
					: cobrouSemPoder ? "A cobrança passou depois do cancelamento." : PlanosAoSuspenderConta.MOTIVO, agora);
			mudou = new ArrayList<>(List.of(new Mudanca(Passo.PAGOU_DEPOIS, Quem.PROVEDOR, a.motivo)));
		}
		else if (!valia && a.estado.valendo()) {
			umaSo(a, agora, mudou);
		}
		if (!desfeita && a.desfeita && a.aDevolverDesde == null) {
			// O dinheiro voltou por fora: falta só o provedor parar de cobrar.
			desfazerDepois(a, false, agora);
		}
		if (a.estado == Estado.ENCERRADA && a.desfeita == desfeita && !soAPessoaDesfaz(a)) {
			jaTinhaAcabado(a, r, novas, agora);
		}
		if (a.aDevolverDesde != null) {
			verSeVoltou(a, mudou, agora);
		}
		banco.salvar(a);
		contar(a, mudou, agora);
		return a;
	}

	private static boolean passou(List<Mudanca> mudou, Passo passo) {
		return mudou.stream().anyMatch(m -> m.passo() == passo);
	}

	/** Guarda as cobranças como estão lá. Devolve as que foram pagas e que este servidor ainda não sabia. */
	private List<CobrancaNoProvedor> guardarAsCobrancas(Assinatura a, Retrato r, Instant agora) {
		List<CobrancaNoProvedor> novas = new ArrayList<>();
		for (CobrancaNoProvedor c : r.cobrancas()) {
			CobrancaNoProvedor.Situacao antes = banco.guardar(a, c, agora).orElse(null);
			if (c.situacao() == CobrancaNoProvedor.Situacao.PAGA && antes != CobrancaNoProvedor.Situacao.PAGA) {
				novas.add(c);
			}
		}
		banco.cancelarAsQueSumiram(a, r.cobrancas());
		return novas;
	}

	/** Os pagamentos que o provedor segurava para análise na última leitura. */
	private List<BancoDasAssinaturas.Cobranca> emAnalise(long id) {
		return banco.cobrancas(id).stream().filter(c -> c.estado() == CobrancaNoProvedor.Situacao.EM_ANALISE).toList();
	}

	/**
	 * A análise terminou, e o pagamento não passou. O provedor pode mostrar isso de mais de um jeito: a cobrança volta a esperar um cartão, some ou aparece
	 * devolvida. Fica sabendo quem estava pagando: na primeira vez, ao trocar o cartão ou ao acertar o que estava em atraso. Da renovação que sai sozinha, no
	 * dia dela, a notícia é outra, a de que o pagamento não veio.
	 */
	private static void verSeNaoAprovou(Assinatura a, Retrato r, List<BancoDasAssinaturas.Cobranca> emAnalise, List<Mudanca> mudou, Instant agora) {
		List<BancoDasAssinaturas.Cobranca> recusadas = emAnalise.stream().filter(antes -> naoAprovou(r, antes.referencia())).toList();
		if (recusadas.isEmpty()) {
			return;
		}
		int voltou = r.cobrancas()
			.stream()
			.filter(c -> c.situacao() == CobrancaNoProvedor.Situacao.DEVOLVIDA && recusadas.stream().anyMatch(antes -> antes.referencia().equals(c.referencia())))
			.mapToInt(CobrancaNoProvedor::centavos)
			.sum();
		var noticia = new Mudanca(Passo.NAO_APROVOU, Quem.PROVEDOR, null, voltou == 0 ? null : voltou);
		if (a.comecouEm == null) {
			// Uma notícia só: se o dinheiro chegou a sair, ela mesma diz que ele volta.
			mudou.clear();
			mudou.add(noticia);
			return;
		}
		boolean acertava = a.estado == Estado.ATRASADA || a.estado == Estado.SUSPENSA;
		boolean trocava = a.estado == Estado.ATIVA && recusadas.stream().anyMatch(c -> c.venceEm() != null && c.venceEm().isAfter(agora));
		if ((acertava || trocava) && !passou(mudou, Passo.FALHOU)) {
			mudou.add(noticia);
		}
	}

	private static boolean naoAprovou(Retrato r, String referencia) {
		return r.cobrancas().stream().filter(c -> c.referencia().equals(referencia)).noneMatch(c -> switch (c.situacao()) {
			case EM_ANALISE, PAGA, CONTESTADA -> true;
			case ABERTA, FALHOU, DEVOLVIDA, CANCELADA -> false;
		});
	}

	/** Ninguém mais entra por esta conta: foi excluída ou está suspensa. A da App Store de quem foi suspenso fica: só a pessoa a desfaz. */
	private boolean ninguemUsa(Assinatura a) {
		return a.contaId == null || !soAPessoaDesfaz(a) && banco.suspensa(a.contaId);
	}

	/**
	 * Ela já tinha acabado, e continua assim. Um pagamento que caia depois volta inteiro. A que acabou por decisão daqui (a conta excluída, a
	 * desistência, o pagamento que não veio) manda parar de novo o provedor que ainda a renova.
	 */
	private void jaTinhaAcabado(Assinatura a, Retrato r, List<CobrancaNoProvedor> novas, Instant agora) {
		if (a.aDevolverDesde == null && a.sobrouPagamento(r, novas, agora)) {
			a.devolverOQueSobrou(agora);
			banco.anotar(a, new Mudanca(Passo.PAGOU_DEPOIS, Quem.PROVEDOR, null), agora);
			desfazerDepois(a, true, agora);
		}
		else if (a.desfeita && r.renova() && r.situacao() != Retrato.Situacao.ENCERRADA) {
			desfazerDepois(a, false, agora);
		}
	}

	/** O que volta para a pessoa, de uma devolução já pedida: o pagamento mais novo e o que mais ela não chegou a usar. */
	private List<BancoDasAssinaturas.Cobranca> oQueVolta(Assinatura a) {
		List<BancoDasAssinaturas.Cobranca> pagas = pagas(banco.cobrancas(a.id));
		return pagas.stream().filter(c -> c == pagas.getFirst() || a.volta(c.venceEm(), c.pagaEm())).toList();
	}

	/** O mesmo, em centavos: o que ainda falta voltar. */
	int quantoFaltaVoltar(Assinatura a) {
		int falta = oQueVolta(a).stream().filter(c -> c.estado() == CobrancaNoProvedor.Situacao.PAGA).mapToInt(BancoDasAssinaturas.Cobranca::centavos).sum();
		return falta == 0 ? a.centavos : falta;
	}

	/** Quanto volta se ela acabar agora, com o dinheiro de volta. */
	static int quantoVolta(Assinatura a, List<BancoDasAssinaturas.Cobranca> cobrancas, Instant agora) {
		List<BancoDasAssinaturas.Cobranca> pagas = pagas(cobrancas);
		int volta = pagas.stream()
			.filter(c -> c.estado() == CobrancaNoProvedor.Situacao.PAGA)
			.filter(c -> c == pagas.getFirst() || a.estado.valendo() && a.naoTerminou(c.venceEm(), c.pagaEm(), agora))
			.mapToInt(BancoDasAssinaturas.Cobranca::centavos)
			.sum();
		return volta == 0 ? a.centavos : volta;
	}

	private static List<BancoDasAssinaturas.Cobranca> pagas(List<BancoDasAssinaturas.Cobranca> cobrancas) {
		return cobrancas.stream().filter(c -> c.estado().foiPaga()).toList();
	}

	/** Fecha a devolução quando nada do que volta continua pago. */
	private void verSeVoltou(Assinatura a, List<Mudanca> mudou, Instant agora) {
		List<BancoDasAssinaturas.Cobranca> volta = oQueVolta(a);
		if (volta.isEmpty() || volta.stream().anyMatch(c -> c.estado() == CobrancaNoProvedor.Situacao.PAGA)) {
			return;
		}
		a.aDevolverDesde = null;
		if (volta.getFirst().estado() == CobrancaNoProvedor.Situacao.CONTESTADA) {
			// A pessoa também foi ao banco, e é ele quem devolve: não há mais o que mandar daqui, nem o que contar a ela.
			banco.anotar(a, new Mudanca(Passo.CONTESTOU, Quem.PROVEDOR, null), agora);
		}
		else {
			int centavos = volta.stream().filter(c -> c.estado() == CobrancaNoProvedor.Situacao.DEVOLVIDA).mapToInt(BancoDasAssinaturas.Cobranca::centavos).sum();
			mudou.add(new Mudanca(Passo.DEVOLVEU, Quem.PROVEDOR, null, centavos));
		}
	}

	/**
	 * O código da loja passa para esta. A App Store repete o mesmo quando a pessoa volta a assinar, e a assinatura de antes, que acabou, ainda
	 * o guardava.
	 */
	void soltar(Assinatura dona, Instant agora) {
		for (Assinatura antes : banco.comOMesmoCodigo(dona)) {
			antes.assinaturaRef = null;
			if (antes.estado.valendo()) {
				antes.desfazer(Quem.SISTEMA, "Continuou em outra compra, na mesma loja.", agora);
				banco.anotar(antes, new Mudanca(Passo.ENCERROU, Quem.SISTEMA, antes.motivo), agora);
			}
			banco.salvar(antes);
		}
	}

	/**
	 * Só uma vale por pessoa. Se a que já existia está em dia, a nova foi paga em dobro: acaba e o dinheiro volta. Se ela ia acabar ou estava
	 * sem pagar, dá o lugar à nova. A da App Store é a exceção, porque só a pessoa a desfaz: fica ela, e a outra é que volta.
	 */
	private void umaSo(Assinatura nova, Instant agora, List<Mudanca> mudou) {
		Assinatura outra = banco.valendo(nova.contaId).filter(o -> o.id != nova.id).orElse(null);
		if (outra == null) {
			return;
		}
		boolean ficaANova = soAPessoaDesfaz(nova) && !soAPessoaDesfaz(outra);
		if (outra.estado == Estado.ATIVA && !ficaANova) {
			devolverInteira(nova, "Esta pessoa já tinha uma assinatura valendo.", agora);
			mudou.clear();
			mudou.add(new Mudanca(Passo.EM_DOBRO, Quem.SISTEMA, nova.motivo));
			return;
		}
		boolean volta = outra.estado == Estado.ATIVA;
		outra.desfazer(Quem.SISTEMA, "Deu lugar a uma assinatura nova.", agora);
		outra.aDevolverDesde = volta ? agora : outra.aDevolverDesde;
		banco.salvar(outra);
		banco.anotar(outra, new Mudanca(Passo.ENCERROU, Quem.SISTEMA, outra.motivo), agora);
		desfazerDepois(outra, volta, agora);
	}

	private void devolverInteira(Assinatura a, String porque, Instant agora) {
		a.desfazer(Quem.SISTEMA, porque, agora);
		if (soAPessoaDesfaz(a)) {
			return;
		}
		a.aDevolverDesde = agora;
		desfazerDepois(a, true, agora);
	}

	/** Anota no histórico e avisa a pessoa. */
	void contar(Assinatura a, List<Mudanca> mudou, Instant agora) {
		for (Mudanca m : mudou) {
			notificacoes.aconteceu(a, m, banco.anotar(a, m, agora), agora);
		}
	}

	// ------------------------------------------------------------------ o que falta pedir ao provedor

	/** Na transação do fato: anota o pedido, que sai depois do commit. Quem só a pessoa cancela (as lojas de aplicativo) fica de fora. */
	void desfazerDepois(Assinatura a, boolean devolver, Instant agora) {
		boolean cancela = provedores.doCodigo(a.provedor).map(p -> p.recursos().contains(Recurso.CANCELAR)).orElse(true);
		if (cancela || devolver) {
			banco.desfazerNoProvedor(a, devolver, agora);
			eventos.publishEvent(new HaOQueDesfazer());
		}
	}

	@Async
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void aoGravar(HaOQueDesfazer e) {
		desfazerOQueFalta();
	}

	/** Pede ao provedor tudo o que ficou anotado. O que não der certo volta mais tarde. */
	void desfazerOQueFalta() {
		for (BancoDasAssinaturas.ADesfazer d : banco.aDesfazer(clock.instant(), 50)) {
			try {
				desfazer(d);
			}
			catch (RuntimeException e) {
				Instant depois = clock.instant().plus(espera(d.tentativas()));
				banco.naoDesfez(d.assinaturaId(), motivo(e), depois);
				log.warn("O provedor não desfez a assinatura {} (tentativa {}): {}", d.assinaturaId(), d.tentativas() + 1, motivo(e));
			}
		}
	}

	private void desfazer(BancoDasAssinaturas.ADesfazer d) {
		Assinatura a = banco.doId(d.assinaturaId()).orElseThrow();
		ProvedorDePagamentos provedor = provedorDe(a);
		boolean cancela = provedor.recursos().contains(Recurso.CANCELAR);
		if (cancela) {
			provedor.cancelar(a.referencias());
		}
		// Lê antes de devolver: o pagamento que vai voltar pode ter caído agora há pouco, sem que este servidor soubesse.
		Leitura lida = ler(a.id, null);
		// Onde não dá para devolver por aqui, fica a data de a_devolver_desde: a equipe devolve no painel do provedor.
		if (d.devolver() && provedor.recursos().contains(Recurso.DEVOLVER) && devolver(lida.assinatura(), provedor)) {
			lida = ler(a.id, null);
		}
		// Só sai da lista quando o provedor confirma: até lá, uma leitura antiga não desfaz o cancelamento.
		Retrato agora = lida.retrato();
		if (cancela && agora != null && agora.renova() && agora.situacao() != Retrato.Situacao.ENCERRADA) {
			throw FalhaNoProvedor.passageira("O provedor ainda diz que ela renova.", null);
		}
		if (cancela && agora == null && a.assinaturaRef != null && d.tentativas() < SEM_CONHECER) {
			// Ele a conhecia: uma chave trocada, ou de outro ambiente, responde a mesma coisa.
			throw FalhaNoProvedor.passageira("O provedor não conhece esta assinatura.", null);
		}
		banco.desfeita(d);
	}

	/** Falso: tudo já voltou, ou é o banco quem decide. A que ele recusa não segura as outras: continua na lista, com o motivo. */
	private boolean devolver(Assinatura a, ProvedorDePagamentos provedor) {
		List<BancoDasAssinaturas.Cobranca> volta = oQueVolta(a);
		if (volta.isEmpty()) {
			throw FalhaNoProvedor.passageira("O provedor ainda não mostra o pagamento que vai voltar.", null);
		}
		List<BancoDasAssinaturas.Cobranca> falta = volta.stream().filter(c -> c.estado() == CobrancaNoProvedor.Situacao.PAGA).toList();
		RuntimeException recusa = null;
		for (BancoDasAssinaturas.Cobranca c : falta) {
			try {
				provedor.devolver(a.referencias(), c.referencia());
			}
			catch (RuntimeException e) {
				recusa = recusa == null ? e : recusa;
			}
		}
		if (recusa != null) {
			throw recusa;
		}
		return !falta.isEmpty();
	}

	// ------------------------------------------------------------------ as rotinas

	/** Pergunta ao provedor pelas que venceram, atrasaram, ainda não foram pagas ou esperam uma devolução. */
	void conferirAsQuePedem() {
		Instant agora = clock.instant();
		conferirTodas(banco.paraConferir(agora, agora.minus(Duration.ofMinutes(55)), 200));
	}

	/**
	 * A conferência da madrugada: um aviso pode se perder. Um cancelamento ou uma devolução feitos no provedor aparecem aqui, e também o
	 * pagamento que caiu numa assinatura que já tinha acabado.
	 */
	void conferirTodasDeMadrugada() {
		Instant agora = clock.instant();
		conferirTodas(banco.semConferir(agora.minus(Duration.ofHours(20)), agora.minus(DE_OLHO_NAS_QUE_ACABARAM)));
	}

	private void conferirTodas(List<Long> ids) {
		for (Long id : ids) {
			try {
				conferir(id);
			}
			catch (RuntimeException e) {
				log.warn("Não deu para conferir a assinatura {}: {}", id, motivo(e));
			}
		}
	}

	/** O que muda só com o passar do tempo: a tolerância que acabou, o período pago que terminou, o pagamento que nunca veio. */
	void passarOTempo(int diasDeTolerancia) {
		for (Long id : banco.vivas()) {
			transacao.executeWithoutResult(t -> {
				Assinatura a = banco.travar(id).orElse(null);
				if (a == null) {
					return;
				}
				Estado antes = a.estado;
				if (antes == Estado.PENDENTE && !emAnalise(id).isEmpty()) {
					// Ela já pagou, e quem demora é o provedor: a página não se fecha antes da resposta dele.
					return;
				}
				Instant agora = clock.instant();
				Mudanca m = a.passarOTempo(agora, diasDeTolerancia);
				if (a.estado == antes) {
					return;
				}
				if (a.desfeita && soAPessoaDesfaz(a)) {
					// A App Store ainda pode conseguir cobrar. Se conseguir, o plano volta.
					a.desfeita = false;
				}
				// A página do pagamento que ninguém pagou pode continuar aberta: sem este pedido, ela começaria a cobrar semanas depois.
				if (a.desfeita || antes == Estado.PENDENTE && provedores.loja(a.provedor).isEmpty()) {
					desfazerDepois(a, false, agora);
				}
				banco.salvar(a);
				if (m != null) {
					contar(a, List.of(m), agora);
				}
			});
		}
	}

	/** Um pedido, ou um aviso, que falhou tantas vezes está parado há quase 3 horas: a equipe recebe um e-mail ({@link AvisosAEquipe}). */
	static final int PARADO = 5;

	/** 1 minuto, 5, 30, 2 horas, 6 e, daí em diante, uma vez por dia. */
	static Duration espera(int tentativas) {
		return switch (tentativas) {
			case 0 -> Duration.ofMinutes(1);
			case 1 -> Duration.ofMinutes(5);
			case 2 -> Duration.ofMinutes(30);
			case 3 -> Duration.ofHours(2);
			case 4 -> Duration.ofHours(6);
			default -> Duration.ofDays(1);
		};
	}

	static String motivo(RuntimeException e) {
		return e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
	}

}
