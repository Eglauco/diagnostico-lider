package br.com.diagnosticolider.planos;

import static br.com.diagnosticolider.planos.BancoDasAssinaturas.data;
import static br.com.diagnosticolider.planos.BancoDasAssinaturas.quando;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.BiFunction;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.MundoDoPainel;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.Motivo;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.NaSessao;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.BancoDosPlanos.Chaves;
import br.com.diagnosticolider.planos.BancoDosPlanos.Cortesia;
import br.com.diagnosticolider.planos.BancoDosPlanos.Plano;
import br.com.diagnosticolider.planos.PainelDtos.AssinaturaNoPainel;
import br.com.diagnosticolider.planos.PainelDtos.CobrancaNoPainel;
import br.com.diagnosticolider.planos.PainelDtos.Configuracao;
import br.com.diagnosticolider.planos.PainelDtos.Configurar;
import br.com.diagnosticolider.planos.PainelDtos.ContaAchada;
import br.com.diagnosticolider.planos.PainelDtos.Contestada;
import br.com.diagnosticolider.planos.PainelDtos.CortesiaNoPainel;
import br.com.diagnosticolider.planos.PainelDtos.DadosDoPlano;
import br.com.diagnosticolider.planos.PainelDtos.DarCortesia;
import br.com.diagnosticolider.planos.PainelDtos.Ficha;
import br.com.diagnosticolider.planos.PainelDtos.LojaNoPainel;
import br.com.diagnosticolider.planos.PainelDtos.Numeros;
import br.com.diagnosticolider.planos.PainelDtos.Painel;
import br.com.diagnosticolider.planos.PainelDtos.Passagem;
import br.com.diagnosticolider.planos.PainelDtos.Pendencia;
import br.com.diagnosticolider.planos.PainelDtos.Pendencias;
import br.com.diagnosticolider.planos.PainelDtos.PessoaNaLista;
import br.com.diagnosticolider.planos.PainelDtos.Pessoas;
import br.com.diagnosticolider.planos.PainelDtos.PlanoNoPainel;
import br.com.diagnosticolider.planos.PainelDtos.PrecoNoPainel;
import br.com.diagnosticolider.planos.PainelDtos.Procurado;
import br.com.diagnosticolider.planos.VendaDosPlanos.Situacao;
import br.com.diagnosticolider.portal.PortalService;

/** Os planos no painel: os nomes, os preços, as chaves gerais, quem assina e quem ganhou o acesso. */
@Service
class PlanosDoPainel {

	static final int POR_PAGINA = 50;

	/** De R$ 1,00 a R$ 10.000,00: pega o preço digitado sem a vírgula. */
	static final int MENOR_PRECO = 100;

	static final int MAIOR_PRECO = 1_000_000;

	static final int MAIOR_TOLERANCIA = 30;

	private static final int BENEFICIOS = 8;

	/** O pedido ao provedor já se repetiu tantas vezes: a equipe precisa saber. */
	private static final int SEM_RESPOSTA = 3;

	private static final String COM = "áàâãäéèêëíìîïóòôõöúùûüçñ";

	private static final String SEM = "aaaaaeeeeiiiiooooouuuucn";

	private final BancoDosPlanos planos;

	private final BancoDasAssinaturas assinaturas;

	private final VendaDosPlanos venda;

	private final Provedores provedores;

	private final AcompanhamentoDasAssinaturas acompanhamento;

	private final AvisosDePagamento avisos;

	private final NotificacoesDosPlanos notificacoes;

	private final AcessoAosExclusivos acesso;

	private final PortalService portal;

	private final QuemEsta quem;

	private final JdbcClient banco;

	private final TransactionTemplate transacao;

	private final Clock clock;

	PlanosDoPainel(BancoDosPlanos planos, BancoDasAssinaturas assinaturas, VendaDosPlanos venda, Provedores provedores,
			AcompanhamentoDasAssinaturas acompanhamento, AvisosDePagamento avisos, NotificacoesDosPlanos notificacoes, AcessoAosExclusivos acesso,
			PortalService portal, QuemEsta quem, JdbcClient banco, TransactionTemplate transacao, Clock clock) {
		this.planos = planos;
		this.assinaturas = assinaturas;
		this.venda = venda;
		this.provedores = provedores;
		this.acompanhamento = acompanhamento;
		this.avisos = avisos;
		this.notificacoes = notificacoes;
		this.acesso = acesso;
		this.portal = portal;
		this.quem = quem;
		this.banco = banco;
		this.transacao = transacao;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ a visão geral

	Painel painel() {
		Chaves c = planos.chaves();
		Optional<ProvedorDePagamentos> provedor = provedores.quemVende();
		return new Painel(venda.emAlgumLugar(), new Configuracao(c.exclusivosValem(), c.vendasAbertas(), c.diasDeTolerancia(), c.alteradaEm(), c.alteradaPor()),
				provedor.map(ProvedorDePagamentos::nome).orElse(null), provedor.map(ProvedorDePagamentos::deMentira).orElse(false), lojas(),
				planos.planos().stream().map(this::noPainel).toList(), numeros(),
				new Pendencias(contestadas(), pendencias("a.a_devolver_desde is not null"), pendencias("d.tentativas >= " + SEM_RESPOSTA), avisos.comErro()),
				procurados(), levaram());
	}

	private List<LojaNoPainel> lojas() {
		return Provedores.LOJAS.entrySet().stream().map(l -> {
			Optional<LojaDeAplicativos> ligada = provedores.loja(l.getKey());
			return new LojaNoPainel(l.getKey(), l.getValue(), ligada.isPresent(), ligada.map(x -> x.produto(Periodo.MENSAL)).orElse(null));
		}).toList();
	}

	private PlanoNoPainel noPainel(Plano p) {
		return new PlanoNoPainel(p.codigo(), p.nome(), p.frase(), p.beneficios(), p.abreExclusivos(), p.atualizadoEm(), p.atualizadoPor(),
				planos.precos(p.id())
					.stream()
					.map(x -> new PrecoNoPainel(x.periodo(), x.centavos(), FrasesDosPlanos.preco(x.centavos(), x.periodo()), x.criadoEm(), x.criadoPor()))
					.toList());
	}

	private Numeros numeros() {
		Instant agora = clock.instant();
		return banco.sql("""
				select count(*) filter (where a.estado = 'ATIVA') as assinando,
				       count(*) filter (where a.estado in ('ATRASADA', 'SUSPENSA')) as atraso,
				       count(*) filter (where a.estado = 'CANCELADA') as cancelando,
				       count(*) filter (where a.comecou_em >= :mes) as comecaram,
				       count(*) filter (where a.cancelada_em >= :mes and a.comecou_em is not null) as cancelaram,
				       coalesce(round(sum(case a.periodo when 'ANUAL' then a.centavos / 12.0 else a.centavos end)
				                filter (where a.estado in ('ATIVA', 'ATRASADA'))), 0) as receita,
				       (select count(*) from assinatura a where a.teste = :teste and %s) as encerradas,
				       (select count(*) from assinatura a where a.teste = :teste and %s) as nao_pagaram,
				       (select count(*) from plano_cortesia k join portal_conta c on c.id = k.conta_id where c.teste = :teste and %s) as cortesias,
				       (select count(*) from plano_interesse i join portal_conta c on c.id = i.conta_id
				         where c.teste = :teste and i.avisada_em is null) as interessados,
				       (select count(*) from conteudo where estado = 'PUBLICADO' and not exclusivo) as abertos,
				       (select count(*) from conteudo where estado = 'PUBLICADO' and exclusivo) as exclusivos
				  from assinatura a where a.teste = :teste
				""".formatted(ENCERRADAS, NAO_PAGARAM, CORTESIAS))
			.param("teste", MundoDoPainel.teste())
			.param("agora", data(agora))
			.param("mes", data(agora.atZone(Datas.FUSO).toLocalDate().withDayOfMonth(1).atStartOfDay(Datas.FUSO).toInstant()))
			.query((rs, n) -> new Numeros(rs.getInt("assinando"), rs.getInt("atraso"), rs.getInt("cancelando"), rs.getInt("encerradas"),
					rs.getInt("nao_pagaram"), rs.getInt("cortesias"), rs.getInt("interessados"), FrasesDosPlanos.reais(rs.getInt("receita")),
					rs.getInt("comecaram"), rs.getInt("cancelaram"), rs.getInt("abertos"), rs.getInt("exclusivos")))
			.single();
	}

	/** Saem daqui quando a empresa responde ou quando o prazo passa: não há mais o que fazer. */
	private List<Contestada> contestadas() {
		Instant agora = clock.instant();
		return banco.sql("""
				select a.id, a.conta_id, p.nome, a.teste, c.centavos, c.responder_ate, a.provedor, c.cobranca_ref
				  from assinatura_cobranca c join assinatura a on a.id = c.assinatura_id left join portal_conta p on p.id = a.conta_id
				 where c.estado = 'CONTESTADA' and c.responder_ate > :agora order by c.responder_ate, c.id limit 50
				""")
			.param("agora", data(agora))
			.query((rs, n) -> new Contestada(rs.getLong("id"), rs.getObject("conta_id", Long.class), rs.getString("nome"), rs.getBoolean("teste"),
					FrasesDosPlanos.reais(rs.getInt("centavos")), Datas.porExtenso(BancoDasAssinaturas.quando(rs, "responder_ate"), agora),
					nomeDo(rs.getString("provedor")), rs.getString("cobranca_ref")))
			.list();
	}

	private List<Pendencia> pendencias(String quais) {
		record Linha(Assinatura a, String nome, int tentativas, String falhou) {
		}
		return banco.sql("""
				select a.*, c.nome, d.tentativas, d.erro as falhou
				  from assinatura a left join portal_conta c on c.id = a.conta_id left join assinatura_a_desfazer d on d.assinatura_id = a.id
				 where %s order by a.a_devolver_desde nulls last, a.id limit 50
				""".formatted(quais))
			.query((rs, n) -> new Linha(BancoDasAssinaturas.ler(rs, n), rs.getString("nome"), rs.getInt("tentativas"), rs.getString("falhou")))
			.list()
			.stream()
			.map(l -> {
				Assinatura a = l.a();
				Set<Recurso> recursos = provedores.doCodigo(a.provedor).map(ProvedorDePagamentos::recursos).orElse(Set.of());
				int centavos = a.aDevolverDesde == null ? a.centavos : acompanhamento.quantoFaltaVoltar(a);
				return new Pendencia(a.id, a.contaId, l.nome(), a.teste, FrasesDosPlanos.reais(centavos),
						a.aDevolverDesde == null ? a.canceladaEm : a.aDevolverDesde, nomeDo(a.provedor), a.assinaturaRef == null ? a.checkoutRef : a.assinaturaRef,
						!recursos.contains(Recurso.DEVOLVER), l.tentativas(), l.falhou());
			})
			.toList();
	}

	/** O nome do provedor (o código, se ele já não está neste servidor). */
	private String nomeDo(String provedor) {
		return provedores.doCodigo(provedor).map(ProvedorDePagamentos::nome).orElse(provedor);
	}

	private List<Procurado> procurados() {
		return banco.sql("""
				select o.nome, count(*) as pessoas
				  from exclusivo_procurado p join conteudo o on o.slug = p.conteudo join portal_conta c on c.id = p.conta_id
				 where c.teste = :teste group by o.nome order by pessoas desc, o.nome limit 5
				""").param("teste", MundoDoPainel.teste()).query((rs, n) -> new Procurado(rs.getString("nome"), rs.getInt("pessoas"))).list();
	}

	private List<Procurado> levaram() {
		return banco.sql("""
				select o.nome, count(distinct a.conta_id) as pessoas from assinatura a join conteudo o on o.slug = a.veio_de
				 where a.teste = :teste and a.comecou_em is not null group by o.nome order by pessoas desc, o.nome limit 5
				""").param("teste", MundoDoPainel.teste()).query((rs, n) -> new Procurado(rs.getString("nome"), rs.getInt("pessoas"))).list();
	}

	// ------------------------------------------------------------------ os planos, os preços e as chaves

	@Transactional
	public Painel salvar(String codigo, DadosDoPlano d) {
		Plano p = plano(codigo);
		String nome = texto(d.nome(), 1, 40, "nome", "Dê um nome ao plano, com até 40 caracteres.");
		String frase = texto(d.frase(), 0, 200, "frase", "Use até 200 caracteres na frase.");
		List<String> beneficios = d.beneficios() == null ? List.of()
				: d.beneficios().stream().filter(Objects::nonNull).map(PlanosDoPainel::numaLinha).filter(b -> !b.isEmpty()).toList();
		if (beneficios.size() > BENEFICIOS || beneficios.stream().anyMatch(b -> b.length() > 90)) {
			throw new RegraNegocioException("Use até " + BENEFICIOS + " linhas, com até 90 caracteres em cada uma.").noCampo("beneficios");
		}
		planos.salvar(p.id(), nome, frase, beneficios, quem.nome(), clock.instant());
		return painel();
	}

	/** O preço novo vale para quem assinar daqui em diante: quem já assina continua no que aceitou. */
	@Transactional
	public Painel mudarPreco(String codigo, Periodo periodo, Integer centavos) {
		Plano p = pago(codigo);
		if (centavos == null || centavos < MENOR_PRECO || centavos > MAIOR_PRECO) {
			throw new RegraNegocioException("Use um valor entre " + FrasesDosPlanos.reais(MENOR_PRECO) + " e " + FrasesDosPlanos.reais(MAIOR_PRECO) + ".")
				.noCampo("centavos");
		}
		if (planos.precos(p.id()).stream().noneMatch(x -> x.periodo() == periodo && x.centavos() == centavos)) {
			planos.mudarPreco(p.id(), periodo, centavos, quem.nome(), clock.instant());
		}
		return painel();
	}

	@Transactional
	public Painel tirarPreco(String codigo, Periodo periodo) {
		Plano p = pago(codigo);
		if (planos.chaves().vendasAbertas() && planos.precos(p.id()).stream().allMatch(x -> x.periodo() == periodo)) {
			throw RegraNegocioException.conflito("As vendas estão abertas, e este é o único preço. Feche as vendas antes de tirar.");
		}
		planos.tirarPreco(p.id(), periodo, clock.instant());
		return painel();
	}

	@Transactional
	public Painel configurar(Configurar pedido) {
		Chaves antes = planos.chaves();
		boolean valem = pedido.exclusivosValem() == null ? antes.exclusivosValem() : pedido.exclusivosValem();
		boolean vendas = pedido.vendasAbertas() == null ? antes.vendasAbertas() : pedido.vendasAbertas();
		int dias = pedido.diasDeTolerancia() == null ? antes.diasDeTolerancia() : pedido.diasDeTolerancia();
		if (dias < 0 || dias > MAIOR_TOLERANCIA) {
			throw new RegraNegocioException("Use de 0 a " + MAIOR_TOLERANCIA + " dias.").noCampo("diasDeTolerancia");
		}
		if (vendas && !antes.vendasAbertas()) {
			if (!valem) {
				throw RegraNegocioException.conflito("Antes de abrir as vendas, ligue os conteúdos exclusivos.");
			}
			if (!provedores.alguemVende()) {
				throw RegraNegocioException.conflito("Para abrir as vendas, falta ligar no servidor um provedor de pagamentos ou uma loja de aplicativos.");
			}
			if (venda.precos().isEmpty()) {
				throw RegraNegocioException.conflito("Para abrir as vendas, falta o preço do plano.");
			}
		}
		planos.salvar(valem, vendas, dias, quem.nome(), clock.instant());
		return painel();
	}

	private Plano plano(String codigo) {
		return planos.plano(codigo).orElseThrow(() -> new NaoEncontradoException("Este plano não existe."));
	}

	private Plano pago(String codigo) {
		Plano p = plano(codigo);
		if (!p.abreExclusivos()) {
			throw RegraNegocioException.conflito("O plano gratuito não tem preço.");
		}
		return p;
	}

	private static String texto(String bruto, int minimo, int maximo, String campo, String erro) {
		String t = numaLinha(bruto);
		if (t.length() < minimo || t.length() > maximo) {
			throw new RegraNegocioException(erro).noCampo(campo);
		}
		return t;
	}

	private static String numaLinha(String bruto) {
		return bruto == null ? "" : bruto.strip().replaceAll("\\s+", " ");
	}

	// ------------------------------------------------------------------ as pessoas

	private static final String ENCERRADAS = """
			a.estado = 'ENCERRADA' and a.comecou_em is not null and a.conta_id is not null and not exists (
			  select 1 from assinatura b where b.conta_id = a.conta_id
			     and (b.estado in ('ATIVA', 'ATRASADA', 'SUSPENSA', 'CANCELADA') or b.comecou_em is not null and b.id > a.id))""";

	private static final String NAO_PAGARAM = """
			a.comecou_em is null and a.conta_id is not null and a.criada_em > cast(:agora as timestamptz) - interval '90 days' and not exists (
			  select 1 from assinatura b where b.conta_id = a.conta_id and (b.id > a.id or b.estado in ('ATIVA', 'ATRASADA', 'SUSPENSA', 'CANCELADA')))""";

	private static final String CORTESIAS = "k.encerrada_em is null and (k.ate is null or k.ate > :agora)";

	/** O que cada filtro da lista mostra das assinaturas. */
	private static final Map<String, String> FILTROS = Map.of("assinando", "a.estado = 'ATIVA'", "em-atraso", "a.estado in ('ATRASADA', 'SUSPENSA')",
			"cancelando", "a.estado = 'CANCELADA'", "encerradas", ENCERRADAS, "nao-pagaram", NAO_PAGARAM);

	Pessoas pessoas(String filtro, String busca, int pagina) {
		return switch (filtro) {
			case "cortesias" -> lista("""
					select k.conta_id, c.nome, c.email, null as estado, k.motivo as detalhe, k.desde, k.ate, count(*) over () as total
					  from plano_cortesia k join portal_conta c on c.id = k.conta_id
					 where c.teste = :teste and\s""" + CORTESIAS, "k.desde desc, k.id desc", busca, pagina);
			case "interessados" -> lista("""
					select i.conta_id, c.nome, c.email, null as estado, o.nome as detalhe, i.desde, null::timestamptz as ate, count(*) over () as total
					  from plano_interesse i join portal_conta c on c.id = i.conta_id left join conteudo o on o.slug = i.conteudo
					 where c.teste = :teste and i.avisada_em is null""", "i.desde desc, i.conta_id", busca, pagina);
			default -> lista("""
					select a.conta_id, c.nome, c.email, a.estado, a.centavos, a.periodo, a.motivo as detalhe, coalesce(a.comecou_em, a.criada_em) as desde,
					       case a.estado when 'ENCERRADA' then a.encerrada_em else a.vale_ate end as ate, count(*) over () as total
					  from assinatura a left join portal_conta c on c.id = a.conta_id
					 where a.teste = :teste and\s""" + Optional.ofNullable(FILTROS.get(filtro))
				.orElseThrow(() -> new NaoEncontradoException("Este filtro não existe.")), "coalesce(a.comecou_em, a.criada_em) desc, a.id desc", busca,
					pagina);
		};
	}

	private Pessoas lista(String sql, String ordem, String busca, int pagina) {
		String procura = procura(busca);
		record Linha(PessoaNaLista pessoa, int total) {
		}
		var consulta = banco.sql(sql + (procura == null ? "" : ACHA) + " order by " + ordem + " limit :quantas offset :pular")
			.param("teste", MundoDoPainel.teste())
			.param("agora", data(clock.instant()))
			.param("quantas", POR_PAGINA)
			.param("pular", Math.max(0, pagina) * POR_PAGINA);
		List<Linha> linhas = (procura == null ? consulta : consulta.param("busca", procura))
			.query((rs, n) -> new Linha(naLista(rs), rs.getInt("total")))
			.list();
		return new Pessoas(linhas.stream().map(Linha::pessoa).toList(), linhas.isEmpty() ? 0 : linhas.getFirst().total());
	}

	private static PessoaNaLista naLista(ResultSet rs) throws SQLException {
		String estado = rs.getString("estado");
		return new PessoaNaLista(rs.getObject("conta_id", Long.class), rs.getString("nome"), rs.getString("email"), estado == null ? null : Estado.valueOf(estado),
				estado == null ? null : FrasesDosPlanos.preco(rs.getInt("centavos"), Periodo.valueOf(rs.getString("periodo"))), rs.getString("detalhe"),
				quando(rs, "desde"), quando(rs, "ate"));
	}

	/** As contas para dar uma cortesia, enquanto a equipe digita. */
	List<ContaAchada> contas(String busca) {
		String procura = procura(busca);
		return procura == null ? List.of()
				: banco.sql("select c.id, c.nome, c.email from portal_conta c where c.teste = :teste and c.ativa" + ACHA + " order by c.nome, c.id limit 8")
					.param("teste", MundoDoPainel.teste())
					.param("busca", procura)
					.query((rs, n) -> new ContaAchada(rs.getLong("id"), rs.getString("nome"), rs.getString("email")))
					.list();
	}

	/** Pelo nome, sem ligar para acentos e maiúsculas, ou pelo e-mail. */
	private static final String ACHA = " and (translate(lower(c.nome), '" + COM + "', '" + SEM + "') like :busca or c.email like :busca)";

	private static String procura(String busca) {
		String b = Normalizer.normalize(numaLinha(busca).toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
		return b.isEmpty() ? null : "%" + b.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
	}

	Ficha ficha(long conta) {
		PortalService.Pessoa p = pessoa(conta);
		NaSessao hoje = acesso.naSessao(p).orElse(null);
		Instant agora = clock.instant();
		return banco.sql("select email, nome, teste, criada_em from portal_conta where id = :id")
			.param("id", conta)
			.query((rs, n) -> new Ficha(conta, rs.getString("nome"), rs.getString("email"), rs.getBoolean("teste"), quando(rs, "criada_em"),
					hoje == null ? null : hoje.nome(), hoje == null || hoje.completo(), hoje == null ? null : hoje.motivo(), hoje == null ? null : hoje.ate(),
					planos.cortesia(conta)
						.filter(k -> k.vale(agora))
						.map(k -> new CortesiaNoPainel(k.id(), k.motivo(), k.desde(), k.ate(), k.dadaPor()))
						.orElse(null),
					assinaturas.daConta(conta).stream().map(this::noPainel).toList()))
			.single();
	}

	private PortalService.Pessoa pessoa(long conta) {
		return portal.pessoaDaConta(conta).orElseThrow(() -> new NaoEncontradoException("Esta conta não existe mais."));
	}

	private AssinaturaNoPainel noPainel(Assinatura a) {
		Set<Recurso> recursos = provedores.doCodigo(a.provedor).map(ProvedorDePagamentos::recursos).orElse(Set.of());
		var cobrancas = assinaturas.cobrancas(a.id);
		boolean devolve = haOQueDevolver(a, cobrancas) && !acompanhamento.soAPessoaDesfaz(a);
		return new AssinaturaNoPainel(a.id, a.codigo, a.estado, FrasesDosPlanos.preco(a.centavos, a.periodo), a.pagamento, nomeDo(a.provedor),
				a.assinaturaRef == null ? a.checkoutRef : a.assinaturaRef, nomeDoConteudo(a.veioDe), a.criadaEm, a.comecouEm, a.valeAte, a.canceladaEm,
				a.canceladaPor, a.motivo, a.encerradaEm, a.aDevolverDesde,
				cobrancas.stream().anyMatch(c -> c.estado() == CobrancaNoProvedor.Situacao.EM_ANALISE), a.comecouEm == null && assinaturas.naoAprovada(a.id),
				a.conferidaEm, a.aceite.frase(), a.aceite.termos(),
				a.aindaCobra() && recursos.contains(Recurso.CANCELAR),
				devolve ? FrasesDosPlanos.reais(AcompanhamentoDasAssinaturas.quantoVolta(a, cobrancas, clock.instant())) : null,
				acompanhamento.soAPessoaDesfaz(a) ? nomeDo(a.provedor) : null,
				cobrancas.stream()
					.map(c -> new CobrancaNoPainel(c.pagaEm() != null ? c.pagaEm() : c.venceEm() != null ? c.venceEm() : c.criadaEm(), c.venceria(),
							FrasesDosPlanos.reais(c.centavos()), c.estado(), c.pagamento(), c.recibo(), c.referencia()))
					.toList(),
				assinaturas.eventos(a.id).stream().map(e -> new Passagem(e.em(), e.tipo(), e.quem(), e.nome(), e.texto())).toList());
	}

	private String nomeDoConteudo(String slug) {
		return slug == null ? null : banco.sql("select nome from conteudo where slug = :slug").param("slug", slug).query(String.class).optional().orElse(null);
	}

	// ------------------------------------------------------------------ as cortesias

	/** Abre tudo para uma pessoa, sem cobrança. O motivo fica só no painel. */
	Ficha darCortesia(DarCortesia pedido) {
		if (pedido.conta() == null) {
			throw new RegraNegocioException("Escolha a pessoa.").noCampo("conta");
		}
		PortalService.Pessoa p = pessoa(pedido.conta());
		String motivo = texto(pedido.motivo(), 1, 200, "motivo", "Conte o motivo, com até 200 caracteres.");
		Instant agora = clock.instant();
		LocalDate hoje = agora.atZone(Datas.FUSO).toLocalDate();
		if (pedido.ate() != null && !pedido.ate().isAfter(hoje)) {
			throw new RegraNegocioException("O último dia precisa ser depois de hoje.").noCampo("ate");
		}
		// O último dia vale inteiro.
		Instant ate = pedido.ate() == null ? null : pedido.ate().plusDays(1).atStartOfDay(Datas.FUSO).toInstant().minusSeconds(1);
		if (p.equipe() || p.mentor()) {
			throw RegraNegocioException.conflito("Esta pessoa já assiste a tudo, porque é " + (p.equipe() ? "da equipe." : "mentora na plataforma."));
		}
		if (assinaturas.valendo(p.contaId()).filter(Assinatura::aindaCobra).isPresent()) {
			throw RegraNegocioException.conflito("Esta pessoa paga a assinatura. Cancele a renovação antes, para ela não pagar pelo que ganhou.");
		}
		transacao.executeWithoutResult(t -> {
			long nova = planos.darCortesia(p.contaId(), planos.pago().id(), motivo, ate, quem.id(), quem.nome(), agora);
			if (planos.chaves().exclusivosValem()) {
				notificacoes.ganhouCortesia(p.contaId(), nova, ate, agora);
			}
		});
		return ficha(p.contaId());
	}

	Ficha encerrarCortesia(long id) {
		Cortesia k = planos.cortesiaDoId(id).orElseThrow(() -> new NaoEncontradoException("Esta cortesia não existe."));
		transacao.executeWithoutResult(t -> {
			if (planos.encerrarCortesia(id, quem.nome(), clock.instant()) && planos.chaves().exclusivosValem()) {
				notificacoes.cortesiaAcabou(k.contaId(), id);
			}
		});
		return ficha(k.contaId());
	}

	// ------------------------------------------------------------------ as assinaturas

	/** Pergunta ao provedor como ela está agora. */
	Ficha conferir(long id) {
		try {
			return depois(acompanhamento.conferir(id));
		}
		catch (FalhaNoProvedor e) {
			throw RegraNegocioException.comStatus(HttpStatus.SERVICE_UNAVAILABLE, "O provedor não respondeu: " + e.getMessage());
		}
	}

	/** Para de renovar, a pedido da pessoa. Ela recebe o protocolo por e-mail. */
	Ficha cancelar(long id, String motivo) {
		String porque = texto(motivo, 1, 300, "motivo", "Conte o motivo, com até 300 caracteres.");
		return depois(fazer(id, (a, agora) -> {
			if (!a.aindaCobra()) {
				throw RegraNegocioException.conflito("Esta assinatura já não renova.");
			}
			exigirQueDePorAqui(a);
			Mudanca m = a.cancelar(Quem.EQUIPE, porque, agora);
			acompanhamento.desfazerDepois(a, false, agora);
			return m;
		}));
	}

	/** O último pagamento continua com a gente, e ninguém pediu ainda para devolver. */
	private static boolean haOQueDevolver(Assinatura a, List<BancoDasAssinaturas.Cobranca> cobrancas) {
		return a.aDevolverDesde == null && cobrancas.stream()
			.filter(c -> c.estado().foiPaga())
			.findFirst()
			.filter(c -> c.estado() == CobrancaNoProvedor.Situacao.PAGA)
			.isPresent();
	}

	/** Devolve o que a pessoa não chegou a usar, com o mês de agora inteiro, e encerra na hora. */
	Ficha devolver(long id, String motivo) {
		String porque = texto(motivo, 1, 300, "motivo", "Conte o motivo, com até 300 caracteres.");
		return depois(fazer(id, (a, agora) -> {
			if (!haOQueDevolver(a, assinaturas.cobrancas(a.id))) {
				throw RegraNegocioException.conflito("Não há um pagamento para devolver.");
			}
			exigirQueDePorAqui(a);
			a.desfazer(Quem.EQUIPE, porque, agora);
			a.aDevolverDesde = agora;
			acompanhamento.desfazerDepois(a, true, agora);
			return new Mudanca(Passo.ENCERROU, Quem.EQUIPE, porque);
		}));
	}

	private void exigirQueDePorAqui(Assinatura a) {
		if (acompanhamento.soAPessoaDesfaz(a)) {
			throw RegraNegocioException.conflito("Na App Store, só a própria pessoa cancela e pede o dinheiro de volta.");
		}
	}

	private Assinatura fazer(long id, BiFunction<Assinatura, Instant, Mudanca> passo) {
		return transacao.execute(t -> {
			Assinatura a = assinaturas.travar(id).orElseThrow(() -> new NaoEncontradoException("Esta assinatura não existe."));
			Instant agora = clock.instant();
			Mudanca m = passo.apply(a, agora);
			assinaturas.salvar(a);
			notificacoes.aconteceu(a, m, assinaturas.anotar(a, m, quem.id(), quem.nome(), agora), agora);
			return a;
		});
	}

	/** A pessoa como ficou (nulo: a conta já saiu, e ficou só a assinatura). */
	private Ficha depois(Assinatura a) {
		return a.contaId == null ? null : ficha(a.contaId);
	}

	/** Pede de novo ao provedor, agora, tudo o que ele ainda não fez. */
	Painel pedirDeNovo() {
		banco.sql("update assinatura_a_desfazer set tentar_em = :agora").param("agora", data(clock.instant())).update();
		acompanhamento.desfazerOQueFalta();
		return painel();
	}

	Painel repetirAviso(long id) {
		avisos.repetir(id);
		return painel();
	}

}
