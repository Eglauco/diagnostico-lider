package br.com.diagnosticolider.loja;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.convite.LideresSemEmpresa;
import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.portal.ContasDosPontos;
import br.com.diagnosticolider.portal.RankingDoPortal;
import br.com.diagnosticolider.rh.LojaDosLideres;

/**
 * O ranking e a Loja vistos pelo painel do administrador (o Portal do Gestor não vê mais nada disso desde
 * 19/12/2026). O ranking é um só, de todos os líderes; aqui ele aparece inteiro ou só com os líderes de uma empresa
 * (ou os sem empresa), cada um na posição que tem no ranking de todos. O painel vê o nome de todos, mesmo de quem
 * escondeu o nome dos colegas, e os pedidos de cada líder sem o endereço, a pergunta e a dedicatória.
 */
@Service
class AcompanhamentoDosLideres implements LojaDosLideres {

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private static final List<String> TIPOS = List.of("aula", "conteudo", "avaliacao", "certificado");

	private static final String SEM_EMPRESA = "Líderes sem empresa";

	private static final String TODOS = "Todos os líderes";

	/**
	 * Um líder do grupo: o id na aba Desenvolvimento (nulo quando vem só da conta), a conta (nula: não entrou), o nome,
	 * o e-mail e, na lista de todos, a empresa de onde veio (nula: sem empresa).
	 */
	private record Pessoa(Long lider, Long conta, String nome, String email, String empresa) {

		Pessoa(Long lider, Long conta, String nome, String email) {
			this(lider, conta, nome, email, null);
		}

	}

	private final ParticipacaoService participacao;

	private final RankingDoPortal ranking;

	private final ContasDaLoja contas;

	private final PedidoDaLojaRepository pedidos;

	private final EmpresaRepository empresas;

	private final ConfiguracaoDaLojaRepository configuracao;

	private final Clock clock;

	AcompanhamentoDosLideres(ParticipacaoService participacao, RankingDoPortal ranking, ContasDaLoja contas, PedidoDaLojaRepository pedidos,
			EmpresaRepository empresas, ConfiguracaoDaLojaRepository configuracao, Clock clock) {
		this.participacao = participacao;
		this.ranking = ranking;
		this.contas = contas;
		this.pedidos = pedidos;
		this.empresas = empresas;
		this.configuracao = configuracao;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ o ranking do grupo

	/**
	 * Os líderes de uma empresa (empresa > 0), os sem empresa (0) ou todos (nulo) no ranking do mês pedido (aaaa-mm;
	 * vazio: o atual). Nos sem empresa e em todos vêm só os que pontuaram (a Loja do painel, que abre o líder pela conta).
	 */
	@Transactional(readOnly = true)
	public LojaDtos.RankingDoGrupo doGrupo(Long empresaId, String mesPedido, boolean comOpcoes) {
		return doGrupo(empresaId, mesPedido, comOpcoes, false);
	}

	/**
	 * O ranking dos líderes sem empresa na aba Desenvolvimento do Diagnóstico Geral: todos os que fizeram o diagnóstico,
	 * com o número de cada um (como os líderes de uma empresa), também os que ainda não pontuaram.
	 */
	@Transactional(readOnly = true)
	public LojaDtos.RankingDoGrupo semEmpresa(String mesPedido) {
		return doGrupo(LideresSemEmpresa.GRUPO, mesPedido, true, true);
	}

	/**
	 * O ranking no Desenvolvimento do painel: todos os líderes que fizeram o diagnóstico (das empresas e os sem empresa),
	 * com o id de cada um na lista de todos e a empresa de onde veio, também os que ainda não pontuaram.
	 */
	@Transactional(readOnly = true)
	public LojaDtos.RankingDoGrupo deTodos(String mesPedido) {
		return doGrupo(null, mesPedido, true, true);
	}

	private LojaDtos.RankingDoGrupo doGrupo(Long empresaId, String mesPedido, boolean comOpcoes, boolean todosSemEmpresa) {
		YearMonth mes = mes(mesPedido);
		boolean todos = empresaId == null;
		Empresa empresa = todos || empresaId == LideresSemEmpresa.GRUPO ? null : empresa(empresaId);
		List<RankingDoPortal.Colocacao> doMes = ranking.colocacoes(mes);
		List<RankingDoPortal.Colocacao> colocacoes = todos ? doMes : doMes.stream().filter(c -> c.grupo() == empresaId).toList();
		Map<Long, RankingDoPortal.Colocacao> porConta = colocacoes.stream()
			.collect(Collectors.toMap(RankingDoPortal.Colocacao::contaId, Function.identity(), (a, b) -> a));
		List<Pessoa> pessoas = empresa == null && !todosSemEmpresa ? colocacoes.stream()
			.map(c -> new Pessoa(null, c.contaId(), c.nome(), c.email()))
			.toList() : daEmpresa(empresaId);

		List<Long> idsDasContas = pessoas.stream().map(Pessoa::conta).filter(Objects::nonNull).toList();
		Map<Long, ContasDaLoja.Saldos> saldos = contas.saldosDasContas(idsDasContas, ContasDosPontos.PONTOS_POR_CREDITO);
		Map<Long, Map<String, Integer>> porTipo = contas.pontosPorTipo(idsDasContas, inicio(mes), inicio(mes.plusMonths(1)));
		Map<Long, Integer> trocas = new HashMap<>();
		List<PedidoDaLoja> valendo = todos ? pedidos.findAllByOrderByFeitoEmDescIdDesc()
				: empresa == null ? pedidos.findByEmpresaIdIsNullOrderByFeitoEmDescIdDesc()
						: pedidos.findByEmpresaIdOrderByFeitoEmDescIdDesc(empresaId);
		valendo.stream().filter(p -> !p.isDesfeito()).forEach(p -> trocas.merge(p.getContaId(), 1, Integer::sum));

		List<LojaDtos.LiderNoRanking> lista = new ArrayList<>();
		Map<String, Integer> doGrupo = new LinkedHashMap<>();
		TIPOS.forEach(t -> doGrupo.put(t, 0));
		for (Pessoa p : pessoas) {
			RankingDoPortal.Colocacao c = p.conta() == null ? null : porConta.get(p.conta());
			Map<String, Integer> tipos = tipos(p.conta() == null ? Map.of() : porTipo.getOrDefault(p.conta(), Map.of()));
			tipos.forEach((t, v) -> doGrupo.merge(t, v, Integer::sum));
			int pontos = c != null ? c.pontos() : tipos.values().stream().mapToInt(Integer::intValue).sum();
			ContasDaLoja.Saldos s = p.conta() == null ? null : saldos.get(p.conta());
			lista.add(new LojaDtos.LiderNoRanking(p.lider(), p.conta(), p.nome(), p.email(), c == null ? null : c.posicao(),
					c != null && c.nomeNoRanking(), pontos, tipos, s == null ? 0 : s.saldo(),
					p.conta() == null ? 0 : trocas.getOrDefault(p.conta(), 0),
					c != null ? c.empresa() : empresa != null ? empresa.getNome() : p.empresa()));
		}
		lista.sort(Comparator.comparing((LojaDtos.LiderNoRanking l) -> l.posicao() == null ? Integer.MAX_VALUE : l.posicao())
			.thenComparing(l -> l.conta() == null)
			.thenComparing(LojaDtos.LiderNoRanking::nome, String.CASE_INSENSITIVE_ORDER));

		int pontuaram = colocacoes.size();
		int pontos = colocacoes.stream().mapToInt(RankingDoPortal.Colocacao::pontos).sum();
		Integer corte = corte(doMes);
		boolean geral = configuracao.findById(ConfiguracaoDaLoja.UNICA).map(ConfiguracaoDaLoja::isTrocasLigadas).orElse(false);
		return new LojaDtos.RankingDoGrupo(todos ? TODOS : empresa == null ? SEM_EMPRESA : empresa.getNome(), empresaId, mes.toString(),
				nomeDoMes(mes), comOpcoes ? meses() : List.of(), geral, doMes.size(), pessoas.size(),
				(int) pessoas.stream().filter(p -> p.conta() != null).count(), pontuaram, pontos,
				pontuaram == 0 ? null : Math.round((float) pontos / pontuaram), corte, doGrupo, List.copyOf(lista));
	}

	// ------------------------------------------------------------------ um líder

	/**
	 * Um líder de uma empresa pelo id do convite (o mesmo da aba Desenvolvimento); com empresaId nulo, um líder da lista
	 * de todos (o grupo é a empresa de onde veio).
	 */
	@Transactional(readOnly = true)
	public LojaDtos.RankingDoLider doLiderDaEmpresa(Long empresaId, Long lider, String mesPedido) {
		Pessoa p = daEmpresa(empresaId).stream()
			.filter(x -> x.lider().equals(lider))
			.findFirst()
			.orElseThrow(() -> new NaoEncontradoException("Líder não encontrado."));
		String grupo = empresaId == null ? (p.empresa() == null ? SEM_EMPRESA : p.empresa())
				: empresaId == LideresSemEmpresa.GRUPO ? SEM_EMPRESA : empresa(empresaId).getNome();
		return detalhe(p, grupo, mes(mesPedido));
	}

	/** Um líder pela conta do portal (o painel, em qualquer grupo). */
	@Transactional(readOnly = true)
	public LojaDtos.RankingDoLider daConta(Long conta, String mesPedido) {
		ContasDaLoja.Conta c = contas.conta(conta).orElseThrow(() -> new NaoEncontradoException("Conta não encontrada."));
		Long empresaId = contas.empresaDoEmail(c.email());
		String grupo = empresaId == null ? "Líderes sem empresa" : empresa(empresaId).getNome();
		return detalhe(new Pessoa(null, c.id(), c.nome(), c.email()), grupo, mes(mesPedido));
	}

	private LojaDtos.RankingDoLider detalhe(Pessoa p, String grupo, YearMonth mes) {
		List<LojaDtos.MesDoRanking> meses = meses();
		YearMonth atual = YearMonth.from(clock.instant().atZone(Datas.FUSO));
		LocalDate hoje = clock.instant().atZone(Datas.FUSO).toLocalDate();
		int dias = mes.equals(atual) ? hoje.getDayOfMonth() : mes.lengthOfMonth();
		if (p.conta() == null) {
			List<Integer> zeros = new ArrayList<>();
			for (int d = 0; d < dias; d++) {
				zeros.add(0);
			}
			return new LojaDtos.RankingDoLider(p.lider(), null, p.nome(), p.email(), grupo, mes.toString(), nomeDoMes(mes), meses, null,
					ranking.colocacoes(mes).size(), false, 0, tipos(Map.of()), List.of(), zeros, mes.lengthOfMonth(), List.of(),
					new LojaDtos.CreditosETrocas(0, 0, 0, 0, List.of()), corte(ranking.colocacoes(mes)));
		}

		// O mês pedido, dia a dia.
		List<ContasDaLoja.Ponto> todos = contas.pontos(p.conta());
		Instant inicio = inicio(mes);
		Instant fim = inicio(mes.plusMonths(1));
		List<ContasDaLoja.Ponto> doMes = todos.stream().filter(x -> !x.ganhoEm().isBefore(inicio) && x.ganhoEm().isBefore(fim)).toList();
		List<LojaDtos.LancamentoDoLider> lancamentos = doMes.stream()
			.map(x -> new LojaDtos.LancamentoDoLider(x.ganhoEm().atZone(Datas.FUSO).getDayOfMonth(), x.tipo().toLowerCase(Locale.ROOT),
					x.titulo(), x.detalhe(), x.pontos()))
			.toList();
		List<Integer> acumulado = new ArrayList<>();
		int soma = 0;
		for (int dia = 1; dia <= dias; dia++) {
			int d = dia;
			soma += lancamentos.stream().filter(l -> l.dia() == d).mapToInt(LojaDtos.LancamentoDoLider::pontos).sum();
			acumulado.add(soma);
		}
		Map<String, Integer> porTipo = new LinkedHashMap<>();
		TIPOS.forEach(t -> porTipo.put(t, 0));
		doMes.forEach(x -> porTipo.merge(x.tipo().toLowerCase(Locale.ROOT), x.pontos(), Integer::sum));

		// Cada mês: os pontos e a posição no ranking de todos.
		List<LojaDtos.MesDoLider> historico = new ArrayList<>();
		Integer posicao = null;
		int participantes = 0;
		boolean nomeVisivel = false;
		Integer corte = null;
		for (LojaDtos.MesDoRanking m : meses) {
			YearMonth ym = YearMonth.parse(m.mes());
			List<RankingDoPortal.Colocacao> doGrupo = ranking.colocacoes(ym);
			RankingDoPortal.Colocacao minha = doGrupo.stream().filter(c -> c.contaId() == p.conta()).findFirst().orElse(null);
			Instant i = inicio(ym);
			Instant f = inicio(ym.plusMonths(1));
			int pontos = minha != null ? minha.pontos()
					: todos.stream().filter(x -> !x.ganhoEm().isBefore(i) && x.ganhoEm().isBefore(f)).mapToInt(ContasDaLoja.Ponto::pontos).sum();
			historico.add(new LojaDtos.MesDoLider(m.mes(), m.nome(), pontos, minha == null ? null : minha.posicao(), doGrupo.size()));
			if (ym.equals(mes)) {
				posicao = minha == null ? null : minha.posicao();
				participantes = doGrupo.size();
				nomeVisivel = minha != null && minha.nomeNoRanking();
				corte = corte(doGrupo);
			}
		}

		return new LojaDtos.RankingDoLider(p.lider(), p.conta(), p.nome(), p.email(), grupo, mes.toString(), nomeDoMes(mes), meses, posicao,
				participantes, nomeVisivel, doMes.stream().mapToInt(ContasDaLoja.Ponto::pontos).sum(), porTipo, lancamentos,
				List.copyOf(acumulado), mes.lengthOfMonth(), List.copyOf(historico), creditosETrocas(p.conta()), corte);
	}

	/** Os pontos do 10º lugar (nulo com menos de 10 pontuando). */
	private static Integer corte(List<RankingDoPortal.Colocacao> colocacoes) {
		return colocacoes.size() >= 10 ? colocacoes.get(9).pontos() : null;
	}

	/** Os créditos e os pedidos de uma conta. */
	LojaDtos.CreditosETrocas creditosETrocas(Long conta) {
		ContasDaLoja.Saldos s = contas.saldosDasContas(List.of(conta), ContasDosPontos.PONTOS_POR_CREDITO).get(conta);
		List<PedidoDaLoja> lista = pedidos.findByContaIdOrderByFeitoEmDescIdDesc(conta);
		int reservado = lista.stream().filter(p -> p.isAberto() && p.isAguardaAprovacao()).mapToInt(PedidoDaLoja::getPreco).sum();
		return new LojaDtos.CreditosETrocas(s == null ? 0 : s.saldo(), s == null ? 0 : s.ganhos(), s == null ? 0 : s.trocados(), reservado,
				lista.stream().map(AcompanhamentoDosLideres::troca).toList());
	}

	// ------------------------------------------------------------------ a Store da empresa

	/** A Loja num grupo: uma empresa, os sem empresa (0) ou, com nulo, todos os líderes (o Desenvolvimento do painel). */
	@Transactional(readOnly = true)
	public LojaDtos.LojaDaEmpresa lojaDaEmpresa(Long empresaId) {
		boolean todos = empresaId == null;
		Empresa empresa = todos || empresaId == LideresSemEmpresa.GRUPO ? null : empresa(empresaId);
		List<Pessoa> pessoas = daEmpresa(empresaId);
		Map<Long, Pessoa> porConta = new HashMap<>();
		pessoas.stream().filter(p -> p.conta() != null).forEach(p -> porConta.putIfAbsent(p.conta(), p));
		List<PedidoDaLoja> lista = todos ? pedidos.findAllByOrderByFeitoEmDescIdDesc()
				: empresa == null ? pedidos.findByEmpresaIdIsNullOrderByFeitoEmDescIdDesc()
						: pedidos.findByEmpresaIdOrderByFeitoEmDescIdDesc(empresaId);

		// Quem pediu e já não está na lista (mudou de empresa) entra pelo nome da conta.
		List<Long> semPessoa = lista.stream().map(PedidoDaLoja::getContaId).filter(c -> !porConta.containsKey(c)).distinct().toList();
		contas.contas(semPessoa).values().forEach(c -> porConta.put(c.id(), new Pessoa(null, c.id(), c.nome(), c.email())));

		List<Long> idsDasContas = List.copyOf(porConta.keySet());
		Map<Long, ContasDaLoja.Saldos> saldos = contas.saldosDasContas(idsDasContas, ContasDosPontos.PONTOS_POR_CREDITO);
		Map<Long, List<PedidoDaLoja>> porLider = lista.stream().collect(Collectors.groupingBy(PedidoDaLoja::getContaId));

		List<LojaDtos.LiderNaLoja> lideres = new ArrayList<>();
		for (Pessoa p : porConta.values()) {
			ContasDasLojaSoma soma = ContasDasLojaSoma.de(saldos.get(p.conta()));
			List<PedidoDaLoja> dele = porLider.getOrDefault(p.conta(), List.of());
			List<PedidoDaLoja> valendo = dele.stream().filter(x -> !x.isDesfeito()).toList();
			if (soma.ganhos() == 0 && dele.isEmpty()) {
				continue;
			}
			lideres.add(new LojaDtos.LiderNaLoja(p.lider(), p.nome(), p.email(), soma.saldo(), soma.ganhos(), soma.trocados(), valendo.size(),
					(int) dele.stream().filter(PedidoDaLoja::isAberto).count(),
					valendo.stream().map(PedidoDaLoja::getFeitoEm).max(Comparator.naturalOrder()).orElse(null)));
		}
		lideres.sort(Comparator.comparing(LojaDtos.LiderNaLoja::trocados).reversed()
			.thenComparing(LojaDtos.LiderNaLoja::saldo, Comparator.reverseOrder())
			.thenComparing(LojaDtos.LiderNaLoja::nome, String.CASE_INSENSITIVE_ORDER));

		List<PedidoDaLoja> valendo = lista.stream().filter(p -> !p.isDesfeito()).toList();
		Map<String, int[]> porNome = new LinkedHashMap<>();
		for (PedidoDaLoja p : valendo) {
			int[] t = porNome.computeIfAbsent(p.getItemNome(), k -> new int[2]);
			t[0]++;
			t[1] += p.getPreco();
		}
		List<LojaDtos.ItemMaisTrocado> maisTrocados = porNome.entrySet()
			.stream()
			.sorted(Comparator.comparing((Map.Entry<String, int[]> e) -> e.getValue()[0]).reversed())
			.limit(5)
			.map(e -> new LojaDtos.ItemMaisTrocado(e.getKey(), e.getValue()[0], e.getValue()[1]))
			.toList();
		List<LojaDtos.TrocaNaEmpresa> trocas = lista.stream()
			.limit(300)
			.map(p -> {
				Pessoa dono = porConta.get(p.getContaId());
				return new LojaDtos.TrocaNaEmpresa(dono == null ? null : dono.lider(), dono == null ? "Conta apagada" : dono.nome(),
						troca(p));
			})
			.toList();

		boolean geral = configuracao.findById(ConfiguracaoDaLoja.UNICA).map(ConfiguracaoDaLoja::isTrocasLigadas).orElse(false);
		long ganhos = saldos.values().stream().mapToLong(ContasDaLoja.Saldos::ganhos).sum();
		long saldoEmAberto = saldos.values().stream().mapToLong(ContasDaLoja.Saldos::saldo).sum();
		return new LojaDtos.LojaDaEmpresa(geral,
				(int) saldos.values().stream().filter(s -> s.ganhos() > 0).count(),
				(int) valendo.stream().map(PedidoDaLoja::getContaId).distinct().count(), ganhos,
				valendo.stream().mapToLong(PedidoDaLoja::getPreco).sum(), saldoEmAberto,
				(int) lista.stream().filter(PedidoDaLoja::isAberto).count(),
				(int) lista.stream().filter(p -> p.getSituacao() == PedidoDaLoja.Situacao.CONCLUIDO).count(), maisTrocados,
				List.copyOf(lideres), trocas);
	}

	/** O saldo e os pedidos de cada líder da empresa que já criou o acesso ao portal (a aba Líderes do painel). */
	@Override
	@Transactional(readOnly = true)
	public Map<Long, LojaDosLideres.Creditos> creditosDosLideres(long empresaId) {
		Map<Long, Long> contaDoLider = new HashMap<>();
		daEmpresa(empresaId).stream()
			.filter(p -> p.conta() != null && p.lider() != null)
			.forEach(p -> contaDoLider.putIfAbsent(p.lider(), p.conta()));
		if (contaDoLider.isEmpty()) {
			return Map.of();
		}
		Map<Long, ContasDaLoja.Saldos> saldos = contas.saldosDasContas(contaDoLider.values().stream().distinct().toList(),
				ContasDosPontos.PONTOS_POR_CREDITO);
		Map<Long, Long> pedidosDaConta = pedidos.findByEmpresaIdOrderByFeitoEmDescIdDesc(empresaId).stream()
			.filter(p -> !p.isDesfeito())
			.collect(Collectors.groupingBy(PedidoDaLoja::getContaId, Collectors.counting()));
		Map<Long, LojaDosLideres.Creditos> resultado = new HashMap<>();
		contaDoLider.forEach((lider, conta) -> resultado.put(lider, new LojaDosLideres.Creditos(
				ContasDasLojaSoma.de(saldos.get(conta)).saldo(), pedidosDaConta.getOrDefault(conta, 0L).intValue())));
		return resultado;
	}

	/** Os créditos de uma conta, com zero quando a conta não tem pontos nem movimentos. */
	private record ContasDasLojaSoma(int saldo, int ganhos, int trocados) {

		static ContasDasLojaSoma de(ContasDaLoja.Saldos s) {
			return s == null ? new ContasDasLojaSoma(0, 0, 0) : new ContasDasLojaSoma(s.saldo(), s.ganhos(), s.trocados());
		}

	}

	// ------------------------------------------------------------------ apoio

	/**
	 * Quem respondeu o diagnóstico na empresa (0: os sem empresa; nulo: todos os líderes, com a empresa de onde cada um
	 * veio), um por e-mail, com a conta do portal (se já entrou).
	 */
	private List<Pessoa> daEmpresa(Long empresaId) {
		Map<String, ParticipacaoService.Respondeu> porEmail = new LinkedHashMap<>();
		for (ParticipacaoService.Respondeu r : participacao.responderam(empresaId)) {
			if (r.email() != null) {
				porEmail.putIfAbsent(r.email().toLowerCase(Locale.ROOT), r);
			}
		}
		Map<String, Long> contasPorEmail = contas.contasDosEmails(porEmail.keySet());
		Map<Long, ContasDaLoja.Conta> dados = contas.contas(contasPorEmail.values());
		List<Pessoa> lista = new ArrayList<>();
		porEmail.forEach((email, r) -> {
			Long conta = contasPorEmail.get(email);
			ContasDaLoja.Conta c = conta == null ? null : dados.get(conta);
			String nome = c != null && c.nome() != null && !c.nome().isBlank() ? c.nome() : r.diagnostico().getRespondente().getNome();
			lista.add(new Pessoa(r.id(), conta, nome, email, r.empresa()));
		});
		return lista;
	}

	private static LojaDtos.TrocaDoLider troca(PedidoDaLoja p) {
		String situacao = p.isAberto() && p.isAguardaAprovacao() ? "aguardando" : PedidosDaLoja.situacao(p);
		List<String> etapas = p.getEtapas();
		String etapa = etapas.isEmpty() ? null : etapas.get(Math.min(p.getEtapa(), etapas.size() - 1));
		return new LojaDtos.TrocaDoLider(p.getNumero(), p.getFeitoEm(), p.getItemNome(), p.getPreco(), situacao, etapa,
				p.getOpcaoTexto());
	}

	private static Map<String, Integer> tipos(Map<String, Integer> doBanco) {
		Map<String, Integer> mapa = new LinkedHashMap<>();
		TIPOS.forEach(t -> mapa.put(t, 0));
		doBanco.forEach((t, v) -> mapa.merge(t.toLowerCase(Locale.ROOT), v, Integer::sum));
		return mapa;
	}

	private Empresa empresa(long id) {
		return empresas.findById(id).orElseThrow(() -> new NaoEncontradoException("Empresa não encontrada."));
	}

	/** O mês pedido, entre o primeiro mês do ranking e o atual (fora disso ou inválido: o atual). */
	YearMonth mes(String pedido) {
		YearMonth atual = YearMonth.from(clock.instant().atZone(Datas.FUSO));
		if (pedido == null || pedido.isBlank()) {
			return atual;
		}
		try {
			YearMonth m = YearMonth.parse(pedido.strip());
			return m.isAfter(atual) || m.isBefore(RankingDoPortal.primeiroMes()) ? atual : m;
		}
		catch (DateTimeParseException e) {
			return atual;
		}
	}

	/** Os meses do ranking, do atual ao primeiro. */
	List<LojaDtos.MesDoRanking> meses() {
		YearMonth atual = YearMonth.from(clock.instant().atZone(Datas.FUSO));
		List<LojaDtos.MesDoRanking> lista = new ArrayList<>();
		for (YearMonth m = atual; !m.isBefore(RankingDoPortal.primeiroMes()); m = m.minusMonths(1)) {
			lista.add(new LojaDtos.MesDoRanking(m.toString(), nomeDoMes(m)));
		}
		return List.copyOf(lista);
	}

	static String nomeDoMes(YearMonth m) {
		return m.getMonth().getDisplayName(TextStyle.FULL, PT_BR) + " de " + m.getYear();
	}

	private static Instant inicio(YearMonth m) {
		return m.atDay(1).atStartOfDay(Datas.FUSO).toInstant();
	}

}
