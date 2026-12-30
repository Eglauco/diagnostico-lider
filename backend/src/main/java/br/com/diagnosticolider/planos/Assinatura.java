package br.com.diagnosticolider.planos;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;

/**
 * Uma assinatura e os passos dela. Não sabe de banco, de tela nem de provedor: quem chama já travou a linha
 * ({@link BancoDasAssinaturas#travar}) e grava depois ({@link BancoDasAssinaturas#salvar}). O que o provedor diz entra só por
 * {@link #acompanhar}.
 */
final class Assinatura {

	/**
	 * A notícia de uma renovação paga pode demorar (a rede, o provedor fora do ar): quem está em dia continua por estes dias, enquanto o
	 * servidor pergunta ao provedor.
	 */
	static final Duration FOLGA = Duration.ofDays(3);

	/** Quem parou de pagar pode voltar com um pagamento por este tempo. Depois, a assinatura acaba, e o provedor para de tentar. */
	static final Duration SUSPENSA_POR = Duration.ofDays(30);

	/** O Pix e o boleto levam um tempo: quem foi para o pagamento e não pagou fica pendente por estes dias. */
	static final Duration PENDENTE_POR = Duration.ofDays(5);

	/** Quanto um primeiro pagamento, já confirmado pelo provedor, espera a assinatura abrir. Depois disto, ele volta para a pessoa. */
	private static final Duration PARA_ABRIR = Duration.ofDays(2);

	/** A cobrança de todo mês pode cair umas horas antes do fim do anterior: um resto menor que este não é um período por usar. */
	private static final Duration UM_DIA = Duration.ofDays(1);

	/** O direito de desistir com o dinheiro de volta (art. 49 do Código de Defesa do Consumidor). O último dia vale inteiro. */
	static final int DIAS_PARA_DESISTIR = 7;

	enum Estado {

		/** Foi para o pagamento e ainda não pagou. */
		PENDENTE,

		ATIVA,

		/** A renovação não passou: o acesso continua pelos dias de tolerância. */
		ATRASADA,

		/** A tolerância acabou, mas um pagamento ainda a traz de volta. */
		SUSPENSA,

		/** Não renova: vale até o fim do que já foi pago. */
		CANCELADA,

		ENCERRADA;

		/** Ocupa o lugar de "a assinatura da pessoa": só pode haver uma assim por conta. */
		boolean valendo() {
			return this != PENDENTE && this != ENCERRADA;
		}

	}

	enum Quem {
		LIDER, EQUIPE, PROVEDOR, SISTEMA
	}

	/** O que aconteceu, para o histórico e para os avisos à pessoa. */
	enum Passo {
		PEDIU, COMECOU, RENOVOU, FALHOU, SUSPENDEU, VOLTOU, CANCELOU, DESFEZ_CANCELAMENTO, ENCERROU, DESISTIU, DEVOLVEU, CONTESTOU, EM_DOBRO,
		PAGOU_DEPOIS, TROCOU_PAGAMENTO,
		/** O provedor segurou o pagamento para análise e recusou. */
		NAO_APROVOU
	}

	/** @param centavos quanto volta para a pessoa, numa devolução (nulo: não é uma) */
	record Mudanca(Passo passo, Quem quem, String texto, Integer centavos) {

		Mudanca(Passo passo, Quem quem, String texto) {
			this(passo, quem, texto, null);
		}

		Mudanca de(int centavos) {
			return new Mudanca(passo, quem, texto, centavos);
		}

	}

	/** A autorização da cobrança: a frase que a pessoa marcou, a versão dos Termos de uso daquele dia e de onde veio. */
	record Aceite(String frase, String termos, String ip, String navegador) {
	}

	// O que não muda depois de abrir (a conta sai se a pessoa a excluir).
	long id;
	UUID codigo;
	Long contaId;
	boolean teste;
	long planoId;
	long precoId;
	int centavos;
	Periodo periodo;
	String provedor;
	String veioDe;
	Aceite aceite;
	Instant criadaEm;

	String clienteRef;
	String assinaturaRef;
	String checkoutRef;
	String checkoutUrl;

	Estado estado;
	String pagamento;
	Instant comecouEm;
	Instant valeAte;
	Instant atrasadaDesde;
	Instant canceladaEm;
	Quem canceladaPor;
	String motivo;
	Instant encerradaEm;

	/** Acabou por decisão daqui: não volta, diga o provedor o que disser. */
	boolean desfeita;
	Instant aDevolverDesde;

	/** Quando começou a leitura do provedor que está gravada aqui. Uma leitura mais velha que esta não vale. */
	Instant conferidaEm;
	Instant lembradaEm;

	Referencias referencias() {
		return new Referencias(codigo, checkoutRef, assinaturaRef, clienteRef);
	}

	// ------------------------------------------------------------------ o que ela dá

	/** Até quando abre os exclusivos (nulo: não abre). */
	Instant abreAte(int diasDeTolerancia) {
		return switch (estado) {
			case ATIVA -> valeAte == null ? Instant.MAX : valeAte.plus(FOLGA);
			case ATRASADA -> atrasadaDesde.plus(Duration.ofDays(diasDeTolerancia));
			case CANCELADA -> valeAte;
			case PENDENTE, SUSPENSA, ENCERRADA -> null;
		};
	}

	boolean abre(Instant agora, int diasDeTolerancia) {
		Instant ate = abreAte(diasDeTolerancia);
		return ate != null && ate.isAfter(agora);
	}

	/** Vai ser cobrada de novo. */
	boolean renova() {
		return estado == Estado.ATIVA || estado == Estado.ATRASADA;
	}

	/** Ainda pode sair uma cobrança dela: o provedor segue tentando, por semanas, a de quem parou no pagamento. */
	boolean aindaCobra() {
		return renova() || estado == Estado.SUSPENSA;
	}

	/** Até quando dá para desistir com o dinheiro de volta (nulo: não dá). */
	Instant desisteAte(Instant agora) {
		if (comecouEm == null || !estado.valendo()) {
			return null;
		}
		Instant ate = comecouEm.atZone(Datas.FUSO).toLocalDate().plusDays(DIAS_PARA_DESISTIR + 1L).atStartOfDay(Datas.FUSO).toInstant();
		return ate.isAfter(agora) ? ate.minusSeconds(1) : null;
	}

	/** Quem perde a conta recebe de volta se ainda podia desistir, ou se pagou um período que não vai chegar a começar. */
	boolean devolveAQuemPerdeAConta(Instant agora) {
		return desisteAte(agora) != null || pagouAdiantado(agora);
	}

	/** O último período que ela pagou ainda não começou. */
	boolean pagouAdiantado(Instant agora) {
		if (comecouEm == null || valeAte == null || !estado.valendo()) {
			return false;
		}
		int antes = 0;
		while (maisPeriodos(comecouEm, antes + 1).plus(FOLGA).isBefore(valeAte)) {
			antes++;
		}
		return maisPeriodos(comecouEm, antes).isAfter(agora.plus(UM_DIA));
	}

	/** O período que este pagamento abre ainda não tinha terminado. */
	boolean naoTerminou(Instant venceEm, Instant pagaEm, Instant quando) {
		return comecouEm != null && pagaEm != null && fimDoQuePagou(comecouEm, venceEm, pagaEm).isAfter(quando.plus(UM_DIA));
	}

	/**
	 * Este pagamento volta para a pessoa: caiu depois do fim ou, se ela acabou com o dinheiro de volta, é de um período que ainda não tinha
	 * terminado. O que ela já usou não volta.
	 */
	boolean volta(Instant venceEm, Instant pagaEm) {
		boolean acabouDevolvendo = aDevolverDesde != null && encerradaEm != null && !aDevolverDesde.isAfter(encerradaEm);
		return pagouDepoisDoFim(pagaEm) || acabouDevolvendo && naoTerminou(venceEm, pagaEm, encerradaEm);
	}

	// ------------------------------------------------------------------ o que o provedor conta

	/** Fica como o provedor a vê. Devolve o que mudou, na ordem: nada, quando o aviso era repetido. */
	List<Mudanca> acompanhar(Retrato r, Instant agora) {
		if (desfeita) {
			// Nada mais muda. Só os códigos dele entram: sem eles, não daria para parar uma cobrança nem devolver um pagamento que chegue depois.
			assinaturaRef = assinaturaRef == null ? r.assinatura() : assinaturaRef;
			clienteRef = clienteRef == null ? r.cliente() : clienteRef;
			return List.of();
		}
		List<Mudanca> mudou = new ArrayList<>();
		assinaturaRef = r.assinatura() == null ? assinaturaRef : r.assinatura();
		clienteRef = r.cliente() == null ? clienteRef : r.cliente();
		centavos = r.centavos() == null ? centavos : r.centavos();
		teste = teste || r.deTeste();
		if (r.pagamento() != null && !r.pagamento().equals(pagamento)) {
			if (pagamento != null && comecouEm != null) {
				mudou.add(new Mudanca(Passo.TROCOU_PAGAMENTO, Quem.PROVEDOR, r.pagamento()));
			}
			pagamento = r.pagamento();
		}
		if (r.situacao() != Retrato.Situacao.AGUARDANDO && (comecouEm != null || nadaFicouPago(r)) && dinheiroVoltou(r.cobrancas(), agora, mudou)) {
			return mudou;
		}
		switch (r.situacao()) {
			case AGUARDANDO -> {
				// Ainda não pagou: continua como estava.
			}
			case EM_DIA -> emDia(r, fimDoPago(r, agora), agora, mudou);
			case ATRASADA -> {
				// Quem parou e pagou a cobrança mais antiga tem o mês que pagou, mesmo com a seguinte em aberto.
				Instant pago = fimDosPagamentos(r, agora);
				if (pago != null && pago.isAfter(agora)) {
					emDia(r, pago, agora, mudou);
				}
				else {
					atrasou(r, agora, mudou);
				}
			}
			case ENCERRADA -> {
				Instant pago = fimDoPago(r, agora);
				if (pagouPorMais(r, pago, agora)) {
					emDia(r.semRenovar(), pago, agora, mudou);
				}
				else {
					acabouLa(agora, mudou);
				}
			}
		}
		return mudou;
	}

	/**
	 * O provedor já encerrou, mas o último pagamento abre um período que ainda não acabou: ele vale até o fim, sem renovar. É o primeiro pagamento que
	 * caiu depois de pararmos de esperar, ou a renovação que passou pouco antes de a pessoa cancelar por lá. O que cai depois do fim volta para ela.
	 */
	private boolean pagouPorMais(Retrato r, Instant pago, Instant agora) {
		return (estado != Estado.ENCERRADA || comecouEm == null) && ultimoPagamento(r.cobrancas()) == CobrancaNoProvedor.Situacao.PAGA && pago.isAfter(agora)
				&& (valeAte == null || pago.isAfter(valeAte));
	}

	private void emDia(Retrato r, Instant fim, Instant agora, List<Mudanca> mudou) {
		Estado antes = estado;
		boolean parada = antes == Estado.ATRASADA || antes == Estado.SUSPENSA || antes == Estado.ENCERRADA;
		if (comecouEm != null && parada && !fim.isAfter(agora)) {
			// Ele ainda a mostra em dia, mas o período de que fala já passou: sem outro pagamento, nada volta.
			return;
		}
		boolean comecou = comecouEm == null;
		if (comecou) {
			fim = comecar(r, fim, agora);
			mudou.add(new Mudanca(Passo.COMECOU, Quem.PROVEDOR, pagamento));
		}
		else if (parada) {
			mudou.add(new Mudanca(Passo.VOLTOU, Quem.PROVEDOR, pagamento));
		}
		else if (valeAte != null && fim.isAfter(valeAte)) {
			mudou.add(new Mudanca(Passo.RENOVOU, Quem.PROVEDOR, pagamento));
		}
		valeAte = fim;
		atrasadaDesde = null;
		encerradaEm = null;
		if (r.renova()) {
			if (antes == Estado.CANCELADA) {
				mudou.add(new Mudanca(Passo.DESFEZ_CANCELAMENTO, Quem.PROVEDOR, null));
			}
			canceladaEm = null;
			canceladaPor = null;
			motivo = null;
			estado = Estado.ATIVA;
			return;
		}
		// A que já começa sem renovar não foi cancelada por ninguém: a notícia é uma só, a de que começou.
		cancelouLa(agora, comecou ? new ArrayList<>() : mudou);
	}

	/** Marca o começo, de onde se contam os períodos, e devolve o fim do que já foi pago. */
	private Instant comecar(Retrato r, Instant fim, Instant agora) {
		comecouEm = r.comecouEm() == null ? primeiroPagamento(r, agora) : r.comecouEm();
		if (r.valeAte() != null) {
			return fim;
		}
		Instant pago = fimDosPagamentos(r, agora);
		if (pago != null && !pago.isAfter(agora)) {
			// Só soubemos do pagamento depois de o mês dele acabar: ela tem um inteiro, a partir de agora.
			comecouEm = agora;
			pago = fimDosPagamentos(r, agora);
		}
		return pago == null ? fim : pago;
	}

	/** De quem só informa o dia, vale a hora de agora ou, se aquele dia já passou, o fim dele: assim o último dia do mês vale inteiro. */
	private static Instant primeiroPagamento(Retrato r, Instant agora) {
		Instant pagou = r.cobrancas()
			.stream()
			.filter(c -> c.situacao() == CobrancaNoProvedor.Situacao.PAGA && c.pagaEm() != null)
			.map(CobrancaNoProvedor::pagaEm)
			.findFirst()
			.orElse(agora);
		if (!soODia(pagou)) {
			return pagou;
		}
		Instant fimDoDia = pagou.plus(Duration.ofDays(1)).minusSeconds(1);
		return fimDoDia.isBefore(agora) ? fimDoDia : agora;
	}

	private void atrasou(Retrato r, Instant agora, List<Mudanca> mudou) {
		// Sem nenhum pagamento ainda, a recusa do cartão é só mais uma tentativa na página do provedor.
		if (comecouEm == null || estado == Estado.ATRASADA || estado == Estado.SUSPENSA || estado == Estado.ENCERRADA) {
			return;
		}
		if (estado == Estado.CANCELADA && !r.renova()) {
			// Quem cancelou não tem o que atualizar: ela acaba no fim do que já foi pago.
			return;
		}
		estado = Estado.ATRASADA;
		atrasadaDesde = agora;
		mudou.add(new Mudanca(Passo.FALHOU, Quem.PROVEDOR, pagamento));
	}

	private void acabouLa(Instant agora, List<Mudanca> mudou) {
		if (estado == Estado.ENCERRADA) {
			return;
		}
		boolean aindaPaga = comecouEm != null && valeAte != null && valeAte.isAfter(agora);
		if (aindaPaga && (estado == Estado.ATIVA || estado == Estado.CANCELADA)) {
			// O provedor encerrou na hora, mas o período já foi pago: quem conta o resto somos nós.
			cancelouLa(agora, mudou);
			return;
		}
		encerrar(agora);
		if (comecouEm != null) {
			mudou.add(new Mudanca(Passo.ENCERROU, Quem.PROVEDOR, null));
		}
	}

	/** Não renova mais. Quem cancelou por aqui já está anotado. */
	private void cancelouLa(Instant agora, List<Mudanca> mudou) {
		if (canceladaEm == null) {
			canceladaEm = agora;
			canceladaPor = Quem.PROVEDOR;
			mudou.add(new Mudanca(Passo.CANCELOU, Quem.PROVEDOR, null));
		}
		estado = Estado.CANCELADA;
	}

	/**
	 * O pagamento do período de agora voltou para a pessoa: devolvido no painel do provedor ou contestado no banco. Acaba na hora, e quem
	 * chama pede ao provedor que não cobre mais. A devolução de um período antigo não muda nada, e a de um que ela pagou adiantado só o tira.
	 */
	private boolean dinheiroVoltou(List<CobrancaNoProvedor> cobrancas, Instant agora, List<Mudanca> mudou) {
		CobrancaNoProvedor ultima = ultimaPaga(cobrancas);
		if (ultima == null || ultima.situacao() == CobrancaNoProvedor.Situacao.PAGA) {
			return false;
		}
		boolean contestada = ultima.situacao() == CobrancaNoProvedor.Situacao.CONTESTADA;
		if (!contestada && cobrancas.stream().anyMatch(c -> c.situacao() == CobrancaNoProvedor.Situacao.PAGA && naoTerminou(c.venceEm(), c.pagaEm(), agora))) {
			return false;
		}
		desfazer(Quem.PROVEDOR, contestada ? "O pagamento foi contestado no banco." : "O pagamento foi devolvido.", agora);
		mudou.add(contestada ? new Mudanca(Passo.CONTESTOU, Quem.PROVEDOR, null) : new Mudanca(Passo.DEVOLVEU, Quem.PROVEDOR, null, ultima.centavos()));
		return true;
	}

	/** Ele a mostra em dia, e o que ela pagou já voltou antes de este servidor saber: a análise recusou, ou alguém devolveu no painel dele. Ela não começa. */
	private static boolean nadaFicouPago(Retrato r) {
		return r.situacao() == Retrato.Situacao.EM_DIA && r.cobrancas().stream().noneMatch(c -> c.situacao() == CobrancaNoProvedor.Situacao.PAGA);
	}

	/** Como está o pagamento do período mais novo (nulo: nenhum). */
	static CobrancaNoProvedor.Situacao ultimoPagamento(List<CobrancaNoProvedor> cobrancas) {
		CobrancaNoProvedor ultima = ultimaPaga(cobrancas);
		return ultima == null ? null : ultima.situacao();
	}

	/** A cobrança do período mais novo, das que chegaram a ser pagas. Elas vêm na ordem em que venceram. */
	private static CobrancaNoProvedor ultimaPaga(List<CobrancaNoProvedor> cobrancas) {
		return cobrancas.stream().filter(c -> c.situacao().foiPaga()).reduce((antes, depois) -> depois).orElse(null);
	}

	/** O fim do que já foi pago: o que o provedor diz ou, sem isso, o que sai dos pagamentos. */
	private Instant fimDoPago(Retrato r, Instant agora) {
		Instant pagamentos = fimDosPagamentos(r, agora);
		if (r.valeAte() != null) {
			return pagamentos != null && pagamentos.isAfter(r.valeAte()) ? pagamentos : r.valeAte();
		}
		return pagamentos != null ? pagamentos : valeAte != null ? valeAte : fimDoPeriodo(primeira(r, agora), agora);
	}

	/**
	 * Até quando valem os pagamentos que contamos aqui (nulo: nenhum). Se o provedor diz a data, a conta é dele, com uma exceção: o de uma cobrança
	 * tão antiga que o período dela já tinha acabado. Para ele não vale mais nada, e para a pessoa vale o mês que ela pagou.
	 */
	private Instant fimDosPagamentos(Retrato r, Instant agora) {
		Instant fim = null;
		for (CobrancaNoProvedor c : r.cobrancas()) {
			if (c.situacao() != CobrancaNoProvedor.Situacao.PAGA || c.pagaEm() == null) {
				continue;
			}
			Instant primeira = primeira(r, c.pagaEm());
			if (r.valeAte() == null || pagouTarde(primeira, c.venceEm(), c.pagaEm())) {
				Instant ate = fimDoQuePagou(primeira, c.venceEm(), c.pagaEm());
				fim = fim == null || ate.isAfter(fim) ? ate : fim;
			}
		}
		return fim;
	}

	/** O fim do período que este pagamento abre. Quem paga antes do vencimento, ou com uns dias de atraso, não muda a data da próxima cobrança. */
	private Instant fimDoQuePagou(Instant primeira, Instant venceEm, Instant pagaEm) {
		return fimDoPeriodo(primeira, venceEm == null || pagouTarde(primeira, venceEm, pagaEm) ? pagaEm : venceEm);
	}

	/** Pagou uma cobrança tão antiga que o período dela já tinha acabado. */
	private boolean pagouTarde(Instant primeira, Instant venceEm, Instant pagaEm) {
		return venceEm != null && !fimDoPeriodo(primeira, venceEm).isAfter(pagaEm);
	}

	/** De quando se contam os períodos. */
	private Instant primeira(Retrato r, Instant semSaber) {
		return comecouEm != null ? comecouEm : r.comecouEm() != null ? r.comecouEm() : semSaber;
	}

	/**
	 * O fim do período deste pagamento, contado sempre do dia em que a assinatura começou: quem assinou no dia 31 paga no último dia de
	 * fevereiro e, depois, no dia 31 de março. Um pagamento pode cair uns dias antes ou depois da data: vale o fim mais perto de um período
	 * depois dele.
	 */
	private Instant fimDoPeriodo(Instant primeira, Instant pagou) {
		Instant alvo = maisPeriodos(pagou, 1);
		int n = 1;
		while (distancia(maisPeriodos(primeira, n + 1), alvo).compareTo(distancia(maisPeriodos(primeira, n), alvo)) <= 0) {
			n++;
		}
		return maisPeriodos(primeira, n);
	}

	private Instant maisPeriodos(Instant de, int quantos) {
		ZonedDateTime dia = de.atZone(Datas.FUSO);
		return (periodo == Periodo.ANUAL ? dia.plusYears(quantos) : dia.plusMonths(quantos)).toInstant();
	}

	private static Duration distancia(Instant a, Instant b) {
		return Duration.between(a, b).abs();
	}

	/**
	 * Ela já acabou, e há um pagamento que não serviu à pessoa: feito do dia do fim em diante, ou de um período que ela não chegou a abrir. A que nunca
	 * começou ainda pode abrir com ele: há provedor que confirma o pagamento antes de abrir a assinatura, e por isso ela espera.
	 *
	 * @param novas as cobranças pagas que este servidor ainda não conhecia
	 */
	boolean sobrouPagamento(Retrato r, List<CobrancaNoProvedor> novas, Instant agora) {
		if (comecouEm == null && !desfeita) {
			return r.cobrancas().stream().anyMatch(c -> c.situacao() == CobrancaNoProvedor.Situacao.PAGA && c.pagaEm() != null && c.pagaEm().plus(PARA_ABRIR).isBefore(agora));
		}
		return !novas.isEmpty() && (comecouEm == null || valeAte == null || fimDoPago(r, agora).isAfter(valeAte)
				|| novas.stream().anyMatch(c -> pagaDesde(c.pagaEm(), encerradaEm)));
	}

	/** Paga depois de ela acabar. Se o provedor só conta o dia, o do fim vale inteiro. */
	boolean pagouDepoisDoFim(Instant pagaEm) {
		if (encerradaEm == null || pagaEm == null) {
			return false;
		}
		return pagaEm.isAfter(encerradaEm) || soODia(pagaEm) && pagaDesde(pagaEm, encerradaEm);
	}

	/** Um provedor que não informa a hora: a data chega aqui como a meia-noite de Brasília. */
	private static boolean soODia(Instant pagaEm) {
		return pagaEm.atZone(Datas.FUSO).toLocalTime().equals(LocalTime.MIDNIGHT);
	}

	/** Paga no dia de "quando" ou depois. O dia vale inteiro, porque há provedor que só conta a data. */
	static boolean pagaDesde(Instant pagaEm, Instant quando) {
		return quando == null || pagaEm == null || !pagaEm.atZone(Datas.FUSO).toLocalDate().isBefore(quando.atZone(Datas.FUSO).toLocalDate());
	}

	// ------------------------------------------------------------------ o que as pessoas fazem

	/** Para de renovar. Quem está em dia continua até o fim do que pagou; quem estava em atraso acaba aqui. */
	Mudanca cancelar(Quem quem, String porque, Instant agora) {
		canceladaEm = agora;
		canceladaPor = quem;
		motivo = porque;
		if (estado == Estado.ATIVA && valeAte != null && valeAte.isAfter(agora)) {
			estado = Estado.CANCELADA;
		}
		else {
			encerrar(agora);
		}
		return new Mudanca(Passo.CANCELOU, quem, porque);
	}

	/** Volta a renovar uma assinatura que ia acabar. */
	Mudanca desfazerCancelamento(Quem quem) {
		estado = Estado.ATIVA;
		canceladaEm = null;
		canceladaPor = null;
		motivo = null;
		return new Mudanca(Passo.DESFEZ_CANCELAMENTO, quem, null);
	}

	/** Desiste nos primeiros dias: acaba na hora, com o dinheiro de volta. */
	Mudanca desistir(Quem quem, Instant agora) {
		desfazer(quem, "Desistiu nos primeiros " + DIAS_PARA_DESISTIR + " dias.", agora);
		aDevolverDesde = agora;
		return new Mudanca(Passo.DESISTIU, quem, null);
	}

	/** Acaba por decisão daqui (outra tomou o lugar, a conta foi excluída, o pagamento não veio). */
	void desfazer(Quem quem, String porque, Instant agora) {
		canceladaEm = canceladaEm == null ? agora : canceladaEm;
		canceladaPor = canceladaPor == null ? quem : canceladaPor;
		motivo = porque;
		desfeita = true;
		encerrar(agora);
	}

	/** Um pagamento caiu depois do fim: ele volta inteiro, e nada mais a abre de novo. */
	void devolverOQueSobrou(Instant agora) {
		desfeita = true;
		aDevolverDesde = agora;
	}

	private void encerrar(Instant agora) {
		estado = Estado.ENCERRADA;
		encerradaEm = encerradaEm == null ? agora : encerradaEm;
		checkoutUrl = null;
	}

	// ------------------------------------------------------------------ o que o tempo faz

	/** O que venceu desde a última vez. Devolve o que mudou (nulo: nada que a pessoa precise saber). */
	Mudanca passarOTempo(Instant agora, int diasDeTolerancia) {
		return switch (estado) {
			case PENDENTE -> {
				if (criadaEm.plus(PENDENTE_POR).isBefore(agora)) {
					encerrar(agora);
				}
				yield null;
			}
			case ATIVA -> {
				// Dias depois do fim do período, nenhuma notícia de pagamento: ele não veio.
				if (valeAte == null || valeAte.plus(FOLGA).isAfter(agora)) {
					yield null;
				}
				estado = Estado.ATRASADA;
				atrasadaDesde = agora;
				yield new Mudanca(Passo.FALHOU, Quem.SISTEMA, pagamento);
			}
			case ATRASADA -> {
				if (fimDaTolerancia(diasDeTolerancia).isAfter(agora)) {
					yield null;
				}
				estado = Estado.SUSPENSA;
				yield new Mudanca(Passo.SUSPENDEU, Quem.SISTEMA, null);
			}
			case SUSPENSA -> {
				if (fimDaTolerancia(diasDeTolerancia).plus(SUSPENSA_POR).isAfter(agora)) {
					yield null;
				}
				desfazer(Quem.SISTEMA, "O pagamento não veio.", agora);
				yield new Mudanca(Passo.ENCERROU, Quem.SISTEMA, motivo);
			}
			case CANCELADA -> {
				if (valeAte != null && valeAte.isAfter(agora)) {
					yield null;
				}
				encerrar(agora);
				yield new Mudanca(Passo.ENCERROU, Quem.SISTEMA, null);
			}
			case ENCERRADA -> null;
		};
	}

	private Instant fimDaTolerancia(int dias) {
		return atrasadaDesde.plus(Duration.ofDays(dias));
	}

}
