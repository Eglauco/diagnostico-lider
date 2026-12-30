package br.com.diagnosticolider.planos;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiFunction;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.pagamentos.Checkout;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.PedidoDeAssinatura;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.Motivo;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.NaSessao;
import br.com.diagnosticolider.planos.Assinatura.Aceite;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.BancoDosPlanos.Plano;
import br.com.diagnosticolider.planos.BancoDosPlanos.Preco;
import br.com.diagnosticolider.planos.PlanosDtos.Assinar;
import br.com.diagnosticolider.planos.PlanosDtos.Contagem;
import br.com.diagnosticolider.planos.PlanosDtos.Feito;
import br.com.diagnosticolider.planos.PlanosDtos.Ida;
import br.com.diagnosticolider.planos.PlanosDtos.MeuPlano;
import br.com.diagnosticolider.planos.PlanosDtos.MinhaAssinatura;
import br.com.diagnosticolider.planos.PlanosDtos.NaLoja;
import br.com.diagnosticolider.planos.PlanosDtos.Pagina;
import br.com.diagnosticolider.planos.PlanosDtos.Volta;
import br.com.diagnosticolider.portal.PortalService;
import br.com.diagnosticolider.portal.TermosDeUso;

/**
 * O que a pessoa faz com o plano dela: conhece, assina, cancela, volta atrás, desiste e troca a forma de pagamento. Cancelar e desistir valem
 * na hora, mesmo com o provedor fora do ar: o pedido a ele fica anotado e se repete ({@link AcompanhamentoDasAssinaturas}).
 */
@Service
class AssinaturasDoLider {

	private static final Logger log = LoggerFactory.getLogger(AssinaturasDoLider.class);

	/** Quanto a tela espera antes de perguntar de novo ao provedor. */
	private static final Duration ENTRE_CONFERENCIAS = Duration.ofSeconds(4);

	/** Quem abre a tela do plano com um pagamento a confirmar: de quanto em quanto tempo se pergunta por ele. */
	private static final Duration ENTRE_TELAS = Duration.ofSeconds(30);

	/** Nos últimos dias de uma cortesia já dá para assinar, sem ficar um dia sem o plano. */
	static final Duration FIM_DA_CORTESIA = Duration.ofDays(7);

	/** Tentou abrir um conteúdo pago neste tempo: quem entra no site agora veio por causa dele. */
	private static final Duration HA_POUCO = Duration.ofMinutes(30);

	private final AcessoAosExclusivos acesso;

	private final VendaDosPlanos venda;

	private final Provedores provedores;

	private final BancoDosPlanos planos;

	private final BancoDasAssinaturas assinaturas;

	private final AcompanhamentoDasAssinaturas acompanhamento;

	private final NotificacoesDosPlanos notificacoes;

	private final JdbcClient banco;

	private final TransactionTemplate transacao;

	private final Clock clock;

	private final String urlPublica;

	AssinaturasDoLider(AcessoAosExclusivos acesso, VendaDosPlanos venda, Provedores provedores, BancoDosPlanos planos, BancoDasAssinaturas assinaturas,
			AcompanhamentoDasAssinaturas acompanhamento, NotificacoesDosPlanos notificacoes, JdbcClient banco, TransactionTemplate transacao, Clock clock,
			AppProperties propriedades) {
		this.acesso = acesso;
		this.venda = venda;
		this.provedores = provedores;
		this.planos = planos;
		this.assinaturas = assinaturas;
		this.acompanhamento = acompanhamento;
		this.notificacoes = notificacoes;
		this.banco = banco;
		this.transacao = transacao;
		this.clock = clock;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
	}

	// ------------------------------------------------------------------ ver

	/** loja: a de aplicativos do aparelho, quando quem pergunta é o app (nula: o site). */
	Pagina pagina(PortalService.Pessoa p, String loja) {
		Plano pago = planos.pago();
		LojaDeAplicativos noApp = venda.loja(loja).orElse(null);
		String quem = loja == null ? venda.quemVende().map(ProvedorDePagamentos::nome).orElse(null) : noApp == null ? null : noApp.nome();
		MeuPlano meu = meu(p, loja);
		String queria = meu.completo() ? null : planos.procurouDesde(p.contaId(), clock.instant().minus(HA_POUCO));
		if (!meu.completo()) {
			acompanhamento.conferirDepoisAQueEspera(p.contaId(), ENTRE_TELAS);
		}
		return new Pagina(venda.situacao(loja), dto(planos.gratuito()), dto(pago), venda.precos().stream().map(preco -> dto(pago, preco, noApp)).toList(),
				contagem(), meu, planos.querSaber(p.contaId()), quem, venda.noApp(), queria);
	}

	private static PlanosDtos.Plano dto(Plano p) {
		return new PlanosDtos.Plano(p.codigo(), p.nome(), p.frase(), p.beneficios());
	}

	private static PlanosDtos.Preco dto(Plano pago, Preco p, LojaDeAplicativos loja) {
		String porMes = p.periodo() == Periodo.ANUAL ? FrasesDosPlanos.preco(Math.ceilDiv(p.centavos(), 12), Periodo.MENSAL) : null;
		return new PlanosDtos.Preco(p.id(), p.periodo(), p.centavos(), FrasesDosPlanos.preco(p.centavos(), p.periodo()), porMes,
				loja == null ? FrasesDosPlanos.autorizacao(pago.nome(), p.centavos(), p.periodo()) : FrasesDosPlanos.renovacaoNaLoja(p.periodo(), loja),
				loja == null ? null : loja.produto(p.periodo()));
	}

	private Contagem contagem() {
		return banco.sql("select count(*) filter (where not exclusivo) as abertos, count(*) filter (where exclusivo) as exclusivos from conteudo where estado = 'PUBLICADO'")
			.query((rs, n) -> new Contagem(rs.getInt("abertos"), rs.getInt("exclusivos")))
			.single();
	}

	private MeuPlano meu(PortalService.Pessoa p) {
		return meu(p, null);
	}

	/** O plano dela hoje. Com a chave desligada, ainda mostra uma assinatura que exista, para dar para cancelar. */
	MeuPlano meu(PortalService.Pessoa p, String loja) {
		Instant agora = clock.instant();
		NaSessao hoje = acesso.naSessao(p).orElse(null);
		Assinatura a = assinaturas.valendo(p.contaId()).orElse(null);
		MinhaAssinatura minha = a == null ? null : dto(a, agora);
		boolean emAnalise = assinaturas.temEmAnalise(p.contaId());
		if (hoje == null) {
			return new MeuPlano(planos.pago().nome(), true, a == null ? Motivo.GRATUITO : Motivo.ASSINATURA, null, false, emAnalise, minha);
		}
		return new MeuPlano(hoje.nome(), hoje.completo(), hoje.motivo(), hoje.ate(),
				a == null && venda.situacao(loja) == VendaDosPlanos.Situacao.VENDENDO && semOPlano(hoje, agora), emAnalise, minha);
	}

	/** Falta o plano, ou vai faltar logo. */
	private static boolean semOPlano(NaSessao hoje, Instant agora) {
		return hoje.motivo() == Motivo.GRATUITO
				|| hoje.motivo() == Motivo.CORTESIA && hoje.ate() != null && hoje.ate().isBefore(agora.plus(FIM_DA_CORTESIA));
	}

	private MinhaAssinatura dto(Assinatura a, Instant agora) {
		int tolerancia = planos.chaves().diasDeTolerancia();
		ProvedorDePagamentos provedor = provedores.doCodigo(a.provedor).orElse(null);
		Set<Recurso> recursos = provedor == null ? Set.of() : provedor.recursos();
		OptionalInt abreAntes = provedor == null ? OptionalInt.empty() : provedor.trocaPagandoAProxima();
		boolean trocaPagando = abreAntes.isPresent();
		LojaDeAplicativos loja = provedores.loja(a.provedor).orElse(null);
		boolean cancelada = a.estado == Estado.CANCELADA;
		var cobrancas = assinaturas.cobrancas(a.id);
		Instant desisteAte = devolveALoja(a) ? null : a.desisteAte(agora);
		return new MinhaAssinatura(a.codigo, a.estado, a.periodo, FrasesDosPlanos.preco(a.centavos, a.periodo), a.pagamento, a.comecouEm, a.valeAte,
				a.estado == Estado.ATIVA ? null : a.abreAte(tolerancia), a.renova(), desisteAte,
				desisteAte == null ? null : FrasesDosPlanos.reais(AcompanhamentoDasAssinaturas.quantoVolta(a, cobrancas, agora)),
				!cancelada && recursos.contains(Recurso.CANCELAR),
				cancelada && recursos.contains(Recurso.DESFAZER_CANCELAMENTO),
				recursos.contains(Recurso.PAGINA_DA_ASSINATURA) && !(cancelada && trocaPagando) || paginaDaQueFalta(cobrancas).isPresent(),
				trocaPagando && a.estado == Estado.ATIVA, trocaDesde(a, abreAntes, agora),
				Integer.toHexString(Objects.hash(a.assinaturaRef, a.pagamento, a.valeAte)),
				cobrancas.stream()
					.map(c -> new PlanosDtos.Cobranca(c.pagaEm() != null ? c.pagaEm() : c.venceEm() != null ? c.venceEm() : c.criadaEm(), c.venceria(),
							FrasesDosPlanos.reais(c.centavos()), c.estado(), c.pagamento(), c.recibo()))
					.toList(),
				loja == null ? null
						: new NaLoja(loja.codigo(), loja.nome(), FrasesDosPlanos.naLoja(loja), loja.gerenciar(a.referencias(), a.periodo),
								loja.pedirDeVolta().orElse(null), loja.produto(a.periodo)));
	}

	/** O dinheiro desta quem devolve é a loja de aplicativos, e só a pessoa pede. */
	private boolean devolveALoja(Assinatura a) {
		return provedores.loja(a.provedor).flatMap(LojaDeAplicativos::pedirDeVolta).isPresent();
	}

	// ------------------------------------------------------------------ assinar

	/** Abre o pagamento na página do provedor. A pessoa marcou a caixa da cobrança automática, com o preço de agora. */
	Ida assinar(PortalService.Pessoa p, Assinar pedido, String ip, String navegador) {
		ProvedorDePagamentos provedor = venda.quemVende().orElseThrow(() -> RegraNegocioException.conflito("Ainda não dá para assinar. Tente mais tarde."));
		exigirOsTermos(p);
		if (pedido.aceite() == null || pedido.aceite().isBlank()) {
			throw new RegraNegocioException("Marque a caixa que autoriza a cobrança para continuar.").noCampo("aceite");
		}
		Plano plano = planos.pago();
		Preco preco = (pedido.preco() == null ? Optional.<Preco>empty() : planos.precoAVenda(pedido.preco())).filter(x -> x.planoId() == plano.id())
			.filter(x -> FrasesDosPlanos.autorizacao(plano.nome(), x.centavos(), x.periodo()).equals(pedido.aceite()))
			.orElseThrow(() -> RegraNegocioException.conflito("O preço mudou. Confira o novo valor antes de assinar."));
		exigirQueFalteOPlano(p);
		Assinatura a = transacao.execute(t -> abrir(p, plano, preco, provedor, pedido.aceite(), pedido.conteudo(), ip, navegador));
		return a.checkoutUrl == null ? irParaOPagamento(p, a, plano, preco, provedor) : new Ida(a.checkoutUrl, a.codigo);
	}

	static void exigirOsTermos(PortalService.Pessoa p) {
		if (p.aceitarTermos()) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, TermosDeUso.FALTA_ACEITAR);
		}
	}

	/** Antes de abrir outro pagamento, pergunta pelo que ela já abriu: quem pagou e não voltou nunca paga duas vezes. */
	void exigirQueFalteOPlano(PortalService.Pessoa p) {
		acompanhamento.conferirAQueEspera(p.contaId(), ENTRE_CONFERENCIAS);
		if (!semOPlano(acesso.naSessao(p).orElseThrow(), clock.instant())) {
			throw RegraNegocioException.conflito(assinaturas.valendo(p.contaId()).isPresent() ? "Você já tem uma assinatura. Ela está em Meu plano."
					: "Você já tem acesso a todos os conteúdos.");
		}
	}

	/**
	 * Numa transação: a assinatura que ainda vai ser paga. Quem abriu uma igual hoje e não pagou continua nela: não nasce outra cobrança. Já quem teve o
	 * pagamento recusado numa análise ganha uma página nova.
	 */
	Assinatura abrir(PortalService.Pessoa p, Plano plano, Preco preco, ProvedorDePagamentos provedor, String aceite, String veioDe, String ip,
			String navegador) {
		Instant agora = clock.instant();
		String termos = assinaturas.travarConta(p.contaId()).orElseThrow(() -> new NaoEncontradoException("Esta conta não existe mais."));
		if (assinaturas.valendo(p.contaId()).isPresent()) {
			throw RegraNegocioException.conflito("Você já tem uma assinatura. Ela está em Meu plano.");
		}
		// Na loja de aplicativos não há página: basta que nenhuma compra tenha chegado.
		boolean naLoja = provedor instanceof LojaDeAplicativos;
		List<Assinatura> dela = assinaturas.daConta(p.contaId());
		Optional<Assinatura> deAntes = dela.stream()
			.filter(a -> a.estado == Estado.PENDENTE && a.precoId == preco.id() && a.provedor.equals(provedor.codigo())
					&& a.aceite.frase().equals(aceite) && dia(a.criadaEm).equals(dia(agora)))
			.filter(a -> naLoja ? a.assinaturaRef == null : a.checkoutUrl != null && !assinaturas.naoAprovada(a.id))
			.findFirst();
		if (deAntes.isPresent()) {
			return deAntes.get();
		}
		var a = new Assinatura();
		a.codigo = UUID.randomUUID();
		a.contaId = p.contaId();
		a.teste = p.teste();
		a.planoId = plano.id();
		a.precoId = preco.id();
		a.centavos = preco.centavos();
		a.periodo = preco.periodo();
		a.provedor = provedor.codigo();
		a.clienteRef = cadastroDeQuemPagou(dela, provedor.codigo());
		a.estado = Estado.PENDENTE;
		a.veioDe = conteudo(veioDe);
		a.aceite = new Aceite(aceite, termos, ip, navegador);
		a.criadaEm = agora;
		assinaturas.abrir(a);
		assinaturas.anotar(a, new Mudanca(Passo.PEDIU, Quem.LIDER, FrasesDosPlanos.preco(a.centavos, a.periodo)), agora);
		return a;
	}

	/**
	 * O cadastro da pessoa neste provedor, se ela já pagou por ele. O de uma página que ninguém pagou é apagado lá quando ela se fecha, e isso pode
	 * cair no mesmo segundo em que a pessoa volta: a assinatura nova ficaria num cadastro que não existe, sem a cobrança do mês seguinte.
	 */
	private static String cadastroDeQuemPagou(List<Assinatura> dela, String provedor) {
		return dela.stream()
			.filter(a -> a.provedor.equals(provedor) && a.comecouEm != null && a.clienteRef != null)
			.map(a -> a.clienteRef)
			.findFirst()
			.orElse(null);
	}

	private static LocalDate dia(Instant quando) {
		return quando.atZone(Datas.FUSO).toLocalDate();
	}

	private Ida irParaOPagamento(PortalService.Pessoa p, Assinatura a, Plano plano, Preco preco, ProvedorDePagamentos provedor) {
		String volta = urlPublica + "/portal-lider/meu-plano?assinatura=" + a.codigo;
		String desiste = urlPublica + "/portal-lider/planos" + (a.veioDe == null ? "" : "?conteudo=" + a.veioDe);
		try {
			Checkout c = provedor.iniciar(new PedidoDeAssinatura(a.codigo, p.email(), p.nome(), "Plano " + plano.nome(), a.periodo, a.centavos,
					planos.precoNoProvedor(preco.id(), provedor.codigo()).orElse(null), a.clienteRef, volta, desiste));
			if (!Boolean.TRUE.equals(transacao.execute(t -> guardar(p.contaId(), a.id, c)))) {
				throw RegraNegocioException.conflito("O pagamento foi aberto em outra janela. Tente de novo.");
			}
			return new Ida(c.endereco(), a.codigo);
		}
		catch (FalhaNoProvedor e) {
			log.warn("O provedor {} não abriu o pagamento da assinatura {}: {}", provedor.codigo(), a.id, e.getMessage());
			transacao.executeWithoutResult(t -> assinaturas.travar(a.id).ifPresent(agora -> {
				Instant quando = clock.instant();
				agora.desfazer(Quem.SISTEMA, "O provedor não abriu o pagamento.", quando);
				assinaturas.salvar(agora);
				// Sem a resposta, não dá para saber se ele chegou a abrir: se abriu, não pode ficar cobrando.
				acompanhamento.desfazerDepois(agora, false, quando);
			}));
			throw foraDoAr();
		}
	}

	/**
	 * Numa transação: guarda a página que o provedor abriu e fecha as que a pessoa tinha aberto antes, para ela não pagar duas. Falso: enquanto ele
	 * abria, ela abriu outra mais nova ou perdeu a conta, e a que se fecha é esta.
	 */
	private boolean guardar(long conta, long id, Checkout c) {
		assinaturas.travarConta(conta);
		Instant agora = clock.instant();
		Assinatura a = assinaturas.travar(id).orElseThrow();
		a.checkoutRef = c.referencia();
		a.clienteRef = c.cliente() == null ? a.clienteRef : c.cliente();
		boolean vale = a.estado == Estado.PENDENTE;
		if (vale) {
			a.checkoutUrl = c.endereco();
			assinaturas.daConta(conta)
				.stream()
				.filter(x -> x.id < id && x.estado == Estado.PENDENTE && provedores.loja(x.provedor).isEmpty())
				.forEach(x -> fechar(x.id, agora));
		}
		else {
			acompanhamento.desfazerDepois(a, false, agora);
		}
		assinaturas.salvar(a);
		return vale;
	}

	private void fechar(long id, Instant agora) {
		Assinatura a = assinaturas.travar(id).filter(x -> x.estado == Estado.PENDENTE).orElse(null);
		if (a != null) {
			a.desfazer(Quem.SISTEMA, "Abriu outra página de pagamento.", agora);
			acompanhamento.desfazerDepois(a, false, agora);
			assinaturas.salvar(a);
		}
	}

	/** Só um conteúdo que existe: o que veio no endereço da página não vai para o banco sem conferir. */
	private String conteudo(String slug) {
		return slug == null || slug.isBlank() ? null
				: banco.sql("select slug from conteudo where slug = :slug").param("slug", slug).query(String.class).optional().orElse(null);
	}

	/** Ela voltou da página do pagamento: pergunta ao provedor se já deu certo. */
	Volta conferir(PortalService.Pessoa p, UUID codigo) {
		Assinatura a = assinaturas.doCodigo(codigo)
			.filter(x -> p.contaId().equals(x.contaId))
			.orElseThrow(() -> new NaoEncontradoException("Não achamos esta assinatura."));
		Instant agora = clock.instant();
		if (!a.desfeita && (a.conferidaEm == null || a.conferidaEm.isBefore(agora.minus(ENTRE_CONFERENCIAS)))) {
			try {
				a = acompanhamento.conferir(a.id);
			}
			catch (FalhaNoProvedor e) {
				log.warn("Não deu para conferir a assinatura {} na volta do pagamento: {}", a.id, e.getMessage());
			}
		}
		boolean emDobro = a.desfeita && assinaturas.emDobro(a.id) && assinaturas.valendo(p.contaId()).isPresent();
		boolean naoAprovado = a.comecouEm == null && assinaturas.naoAprovada(a.id);
		return new Volta(a.estado, emDobro, naoAprovado, a.veioDe, meu(p));
	}

	// ------------------------------------------------------------------ cancelar, voltar, desistir

	/** Para de renovar. O acesso continua até o fim do que já foi pago. */
	Feito cancelar(PortalService.Pessoa p, String motivo) {
		String porque = motivo == null || motivo.isBlank() ? null : BancoDasAssinaturas.cortar(motivo.strip(), 300);
		return fazer(p, (a, agora) -> {
			if (a.estado == Estado.CANCELADA) {
				throw RegraNegocioException.conflito("Esta assinatura já está cancelada.");
			}
			if (!acompanhamento.provedorDe(a).recursos().contains(Recurso.CANCELAR)) {
				throw RegraNegocioException.conflito("Esta assinatura se cancela onde foi feita" + naLoja(a) + ".");
			}
			Mudanca m = a.cancelar(Quem.LIDER, porque, agora);
			acompanhamento.desfazerDepois(a, false, agora);
			return m;
		});
	}

	/** Desiste nos primeiros 7 dias: o dinheiro volta inteiro, e o acesso acaba na hora. */
	Feito desistir(PortalService.Pessoa p) {
		return fazer(p, (a, agora) -> {
			if (devolveALoja(a)) {
				throw RegraNegocioException.conflito("Quem devolve o dinheiro desta assinatura é a Apple. Peça em reportaproblem.apple.com.");
			}
			if (a.desisteAte(agora) == null) {
				throw RegraNegocioException.conflito("O prazo de 7 dias para desistir já passou. Você ainda pode cancelar a assinatura.");
			}
			int volta = AcompanhamentoDasAssinaturas.quantoVolta(a, assinaturas.cobrancas(a.id), agora);
			Mudanca m = a.desistir(Quem.LIDER, agora).de(volta);
			acompanhamento.desfazerDepois(a, true, agora);
			return m;
		});
	}

	/** ": na App Store", ou nada quando ela é do site. */
	private String naLoja(Assinatura a) {
		return provedores.loja(a.provedor).map(loja -> ": " + FrasesDosPlanos.naLoja(loja)).orElse("");
	}

	/** Um pedido da pessoa sobre a assinatura dela, numa transação só, com o protocolo. */
	private Feito fazer(PortalService.Pessoa p, BiFunction<Assinatura, Instant, Mudanca> passo) {
		String protocolo = transacao.execute(t -> {
			Assinatura a = travarADela(p);
			Instant agora = clock.instant();
			Mudanca m = passo.apply(a, agora);
			assinaturas.salvar(a);
			long evento = assinaturas.anotar(a, m, agora);
			notificacoes.aconteceu(a, m, evento, agora);
			return FrasesDosPlanos.protocolo(evento, agora);
		});
		return new Feito(protocolo, meu(p));
	}

	private Assinatura travarADela(PortalService.Pessoa p) {
		return assinaturas.valendo(p.contaId())
			.flatMap(a -> assinaturas.travar(a.id))
			.filter(a -> a.estado.valendo())
			.orElseThrow(() -> new NaoEncontradoException("Você não tem uma assinatura agora."));
	}

	/** Desfaz o cancelamento: a assinatura volta a renovar. Aqui o provedor vem primeiro: sem ele, ela não renovaria. */
	MeuPlano voltar(PortalService.Pessoa p) {
		Assinatura a = assinaturas.valendo(p.contaId()).orElseThrow(() -> new NaoEncontradoException("Você não tem uma assinatura agora."));
		if (a.estado != Estado.CANCELADA) {
			return meu(p);
		}
		if (assinaturas.vaiDesfazer(a.id)) {
			throw RegraNegocioException.conflito("Ainda estamos registrando o cancelamento. Tente de novo em um minuto.");
		}
		ProvedorDePagamentos provedor = acompanhamento.provedorDe(a);
		if (!provedor.recursos().contains(Recurso.DESFAZER_CANCELAMENTO)) {
			throw RegraNegocioException.conflito(provedores.loja(a.provedor).isPresent() ? "Para voltar a renovar, abra as suas assinaturas" + naLoja(a).replace(":", "") + "."
					: "Esta assinatura não volta a renovar. Quando ela terminar, você pode assinar de novo.");
		}
		try {
			provedor.desfazerCancelamento(a.referencias());
		}
		catch (FalhaNoProvedor e) {
			log.warn("O provedor {} não desfez o cancelamento da assinatura {}: {}", a.provedor, a.id, e.getMessage());
			throw RegraNegocioException.comStatus(HttpStatus.SERVICE_UNAVAILABLE, "Não deu para reativar agora. Tente de novo em alguns minutos.");
		}
		transacao.executeWithoutResult(t -> {
			Assinatura agora = travarADela(p);
			// O aviso do provedor pode ter chegado antes.
			if (agora.estado == Estado.CANCELADA) {
				Instant quando = clock.instant();
				Mudanca m = agora.desfazerCancelamento(Quem.LIDER);
				// Uma leitura que começou antes disto ainda diz que ela não renova, e não vale mais.
				agora.conferidaEm = quando;
				assinaturas.salvar(agora);
				notificacoes.aconteceu(agora, m, assinaturas.anotar(agora, m, quando), quando);
			}
		});
		return meu(p);
	}

	/** Onde se paga a cobrança que não passou (vazio: não há, ou o provedor não tem a página). */
	private static Optional<String> paginaDaQueFalta(List<BancoDasAssinaturas.Cobranca> cobrancas) {
		return cobrancas.stream()
			.filter(c -> c.estado() == CobrancaNoProvedor.Situacao.FALHOU || c.estado() == CobrancaNoProvedor.Situacao.ABERTA)
			.map(BancoDasAssinaturas.Cobranca::recibo)
			.filter(Objects::nonNull)
			.findFirst();
	}

	/** A página do provedor em que ela troca o cartão ou, onde não há uma, a da cobrança que falta pagar. */
	Ida trocarPagamento(PortalService.Pessoa p) {
		Assinatura a = assinaturas.valendo(p.contaId()).orElseThrow(() -> new NaoEncontradoException("Você não tem uma assinatura agora."));
		if (assinaturas.temEmAnalise(p.contaId())) {
			throw RegraNegocioException.conflito("O seu pagamento está em análise. Não precisa pagar de novo: se ele não for aprovado, avisamos você.");
		}
		try {
			return acompanhamento.provedorDe(a)
				.paginaDaAssinatura(a.referencias(), urlPublica + "/portal-lider/meu-plano?assinatura=" + a.codigo)
				.or(() -> paginaDaQueFalta(assinaturas.cobrancas(a.id)))
				.map(endereco -> new Ida(endereco, a.codigo))
				.orElseThrow(() -> RegraNegocioException.conflito(porQueNaoTroca(a)));
		}
		catch (FalhaNoProvedor e) {
			log.warn("O provedor {} não abriu a página da assinatura {}: {}", a.provedor, a.id, e.getMessage());
			throw foraDoAr();
		}
	}

	private String porQueNaoTroca(Assinatura a) {
		LojaDeAplicativos loja = provedores.loja(a.provedor).orElse(null);
		if (loja != null) {
			return "A forma de pagamento desta assinatura se troca " + FrasesDosPlanos.naLoja(loja) + ".";
		}
		OptionalInt abreAntes = acompanhamento.provedorDe(a).trocaPagandoAProxima();
		if (abreAntes.isEmpty() || a.estado != Estado.ATIVA || a.valeAte == null) {
			return "Para trocar a forma de pagamento, fale com o Suporte.";
		}
		return "O cartão se troca na próxima cobrança, que ainda não abriu. Dá para trocar a partir de "
				+ Objects.requireNonNullElse(trocaDesde(a, abreAntes, clock.instant()), "amanhã") + ".";
	}

	/** Onde trocar o cartão é pagar já a próxima cobrança: o dia em que dá, enquanto ela não abriu (nulo: já dá, ou não se troca assim). */
	private static String trocaDesde(Assinatura a, OptionalInt abreAntes, Instant agora) {
		if (abreAntes.isEmpty() || a.estado != Estado.ATIVA || a.valeAte == null) {
			return null;
		}
		LocalDate hoje = dia(agora);
		LocalDate abre = dia(a.valeAte).minusDays(abreAntes.getAsInt() - 1L);
		if (abre.isAfter(hoje.plusDays(1))) {
			return FrasesDosPlanos.dia(abre.atStartOfDay(Datas.FUSO).toInstant(), agora);
		}
		// A próxima nasce na madrugada seguinte ao primeiro pagamento: no dia em que a pessoa assina, ela ainda não existe.
		return abre.isAfter(hoje) || a.comecouEm != null && !dia(a.comecouEm).isBefore(hoje) ? "amanhã" : null;
	}

	private static RegraNegocioException foraDoAr() {
		return RegraNegocioException.comStatus(HttpStatus.SERVICE_UNAVAILABLE, "Não deu para abrir o pagamento agora. Tente de novo em alguns minutos.");
	}

	// ------------------------------------------------------------------ o interesse

	void querSaber(PortalService.Pessoa p, boolean ligado, String conteudo) {
		if (ligado) {
			planos.querSaber(p.contaId(), conteudo(conteudo), clock.instant());
		}
		else {
			planos.naoQuerSaber(p.contaId());
		}
	}

	/** Tocou num exclusivo sem o plano: mostra à equipe o que dá mais vontade. Quem é da equipe ou mentor não conta. */
	void procurou(PortalService.Pessoa p, String conteudo) {
		if (conteudo != null && !acesso.assiste(p, conteudo)) {
			planos.procurou(p.contaId(), conteudo, clock.instant());
		}
	}

}
