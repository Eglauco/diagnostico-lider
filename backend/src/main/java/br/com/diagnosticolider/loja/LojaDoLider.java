package br.com.diagnosticolider.loja;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Emails;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.portal.PortalService;

/**
 * A Store para o líder conectado (/api/portal/loja): a vitrine com o estado de cada item para ele, a troca,
 * os pedidos, o extrato, a meta, o "Avise-me" e o endereço guardado.
 *
 * A troca trava a conta (duas trocas ao mesmo tempo não gastam o mesmo saldo) e o item (a última vaga, a
 * última unidade e o último exemplar da tiragem não vão para duas pessoas).
 */
@Service
class LojaDoLider {

	private static final Pattern CEP = Pattern.compile("\\d{5}-?\\d{3}");

	/** O tamanho da pergunta para o mentor (o mesmo da tela). */
	static final int LIMITE_DA_PERGUNTA = 280;

	private static final Set<String> UFS = Set.of("AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
			"PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO");

	/** Quem é a pessoa para a Loja: a conta e os pedidos para ela. */
	private record Contexto(PortalService.Pessoa pessoa, LojaDtos.Trocas trocas,
			List<PedidoDaLoja> valendo, int trocasNoMes, LocalDate hoje, Instant agora) {

		boolean primeiraTroca() {
			return valendo.isEmpty();
		}

	}

	private final ItemDaLojaRepository itens;

	private final FotoDoItemRepository fotos;

	private final OpcaoDoItemRepository opcoes;

	private final PedidoDaLojaRepository pedidos;

	private final EventoDoPedidoRepository eventos;

	private final MovimentoDeCreditosRepository movimentos;

	private final ConfiguracaoDaLojaRepository configuracao;

	private final EnderecoGuardadoRepository enderecos;

	private final ContasDaLoja contas;

	private final CreditosDaLoja creditos;

	private final PedidosDaLoja operacoes;

	private final ArquivosDaLoja arquivos;

	private final NotificacoesDaLoja notificacoes;

	private final EncontrosDaLoja encontros;

	private final Clock clock;

	LojaDoLider(ItemDaLojaRepository itens, FotoDoItemRepository fotos, OpcaoDoItemRepository opcoes, PedidoDaLojaRepository pedidos,
			EventoDoPedidoRepository eventos, MovimentoDeCreditosRepository movimentos, ConfiguracaoDaLojaRepository configuracao,
			EnderecoGuardadoRepository enderecos, ContasDaLoja contas, CreditosDaLoja creditos,
			PedidosDaLoja operacoes, ArquivosDaLoja arquivos, NotificacoesDaLoja notificacoes, EncontrosDaLoja encontros, Clock clock) {
		this.itens = itens;
		this.fotos = fotos;
		this.opcoes = opcoes;
		this.pedidos = pedidos;
		this.eventos = eventos;
		this.movimentos = movimentos;
		this.configuracao = configuracao;
		this.enderecos = enderecos;
		this.contas = contas;
		this.creditos = creditos;
		this.operacoes = operacoes;
		this.arquivos = arquivos;
		this.notificacoes = notificacoes;
		this.encontros = encontros;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ ler

	@Transactional
	public LojaDtos.Vitrine vitrine(PortalService.Pessoa pessoa) {
		Contexto c = contexto(pessoa);
		creditos.conferirBoasVindas(pessoa.contaId());
		CreditosDaLoja.Resumo resumo = creditos.resumo(pessoa.contaId());
		List<ItemDaLoja> visiveis = itens.findBySituacaoInOrderByPrecoAscIdAsc(
				List.of(ItemDaLoja.Situacao.PUBLICADO, ItemDaLoja.Situacao.EM_BREVE));
		List<LojaDtos.Item> lista = itensDoPortal(visiveis, c);
		Map<Long, ItemDaLoja> porId = visiveis.stream().collect(Collectors.toMap(ItemDaLoja::getId, Function.identity()));
		Long meta = contas.meta(pessoa.contaId());
		Set<Long> avisos = contas.avisos(pessoa.contaId());
		int reservado = c.valendo().stream().filter(PedidoDaLoja::isAguardaAprovacao).mapToInt(PedidoDaLoja::getPreco).sum();
		int emAndamento = (int) c.valendo().stream().filter(PedidoDaLoja::isAberto).count();
		LojaDtos.Movimento boasVindas = creditos.extrato(pessoa.contaId())
			.stream()
			.filter(m -> m.tipo().equals("boas-vindas") && m.quando().isAfter(c.agora().minus(java.time.Duration.ofDays(14))))
			.findFirst()
			.map(LojaDoLider::movimento)
			.orElse(null);
		LojaDtos.Endereco endereco = enderecos.findById(pessoa.contaId()).map(g -> dto(g.endereco())).orElse(null);
		return new LojaDtos.Vitrine(c.trocas(), resumo.saldo(), reservado, resumo.noMes(), FormatosDaLoja.mes(YearMonth.from(c.hoje())),
				resumo.porSemana(), meta == null || !porId.containsKey(meta) ? null : porId.get(meta).getSlug(), emAndamento, boasVindas,
				endereco, avisos.stream().filter(porId::containsKey).map(id -> porId.get(id).getSlug()).toList(), c.trocasNoMes(),
				RegrasDaLoja.TROCAS_POR_MES, lista, proximoEncontro(c));
	}

	/** O encontro mais perto em que a pessoa tem vaga, até acabar (nulo: nenhum). */
	private LojaDtos.Pedido proximoEncontro(Contexto c) {
		List<PedidoDaLoja> comTurma = c.valendo().stream().filter(p -> p.isAberto() && p.getOpcaoId() != null).toList();
		return comoOLiderVe(comTurma).stream()
			.filter(p -> p.encontro() != null && p.encontro().fim().plus(RegrasDaLoja.SALA_FECHA_DEPOIS).isAfter(c.agora()))
			.min(Comparator.comparing(p -> p.encontro().inicio()))
			.orElse(null);
	}

	@Transactional(readOnly = true)
	public List<LojaDtos.Pedido> pedidos(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		List<PedidoDaLoja> lista = pedidos.findByContaIdOrderByFeitoEmDescIdDesc(pessoa.contaId());
		return comoOLiderVe(lista);
	}

	@Transactional
	public LojaDtos.Extrato extrato(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		creditos.conferirBoasVindas(pessoa.contaId());
		List<CreditosDaLoja.Movimento> lista = new ArrayList<>(creditos.extrato(pessoa.contaId()));
		int saldo = lista.stream().mapToInt(CreditosDaLoja.Movimento::valor).sum();
		lista.sort(Comparator.comparing(CreditosDaLoja.Movimento::quando).thenComparing(CreditosDaLoja.Movimento::id).reversed());
		return new LojaDtos.Extrato(saldo, lista.stream().map(LojaDoLider::movimento).toList());
	}

	// ------------------------------------------------------------------ trocar

	@Transactional
	public LojaDtos.TrocaFeita trocar(PortalService.Pessoa pessoa, LojaDtos.PedidoDeTroca pedido) {
		exigirLider(pessoa);
		contas.travar(pessoa.contaId());
		creditos.conferirBoasVindas(pessoa.contaId());
		Contexto c = contexto(pessoa);
		ItemDaLoja achado = itens.findBySlug(pedido.item() == null ? "" : pedido.item())
			.filter(ItemDaLoja::isVisivelNoPortal)
			.orElseThrow(() -> new NaoEncontradoException("Este item não está mais na Loja."));
		ItemDaLoja item = itens.travar(achado.getId()).orElseThrow();
		if (item.getSituacao() == ItemDaLoja.Situacao.EM_BREVE) {
			throw conflito("em-breve", "Este item ainda não abriu para pedidos.");
		}
		if (!c.trocas().ligadas()) {
			throw conflito("consulta", textoDaConsulta(c.trocas()));
		}

		List<PedidoDaLoja> doItem = c.valendo().stream().filter(p -> p.getItemId().equals(item.getId())).toList();
		String limite = RegrasDaLoja.limite(item.getLimitePeriodo(), doItem, c.hoje());
		if (limite != null) {
			throw conflito("limite", limite);
		}
		String doMes = RegrasDaLoja.limiteDoMes(c.trocasNoMes(), c.hoje());
		if (doMes != null) {
			throw conflito("limite", doMes);
		}
		if (item.getEstoque() != null && item.getEstoque() <= 0) {
			throw conflito("acabou", "O item acabou enquanto você confirmava. Seus créditos não foram usados.");
		}
		Integer exemplar = null;
		if (item.getEdicaoTotal() != null) {
			Instant desde = RegrasDaLoja.inicio(RegrasDaLoja.inicioDaEdicao(item.getEdicaoPeriodo(), c.hoje()));
			exemplar = RegrasDaLoja.exemplarLivre(pedidos.valendoDoItemDesde(item.getId(), desde, pessoa.teste()),
					item.getEdicaoTotal());
			if (exemplar == null) {
				throw conflito("acabou", "A edição deste período acabou enquanto você confirmava. Seus créditos não foram usados.");
			}
		}

		// A escolha: a turma, a pergunta, a dedicatória, a cópia da carta.
		OpcaoDoItem opcao = null;
		String opcaoTexto = null;
		String escolhaTexto = null;
		ItemDaLoja.Escolha escolha = item.getEscolha();
		if (escolha == ItemDaLoja.Escolha.TURMA) {
			Long id = pedido.opcao();
			opcao = id == null ? null : opcoes.findById(id).filter(o -> o.getItemId().equals(item.getId())).orElse(null);
			if (opcao == null || !opcao.isAtiva() || !opcao.isTurma()) {
				throw new RegraNegocioException("Escolha uma das datas.").noCampo("opcao");
			}
			if (!RegrasDaLoja.turmaAberta(opcao, c.agora())) {
				throw conflito("acabou", "Esta data fechou enquanto você confirmava. Escolha outra.");
			}
			if (opcao.getVagas() != null && ocupadas(List.of(opcao.getId()), pessoa.teste()).getOrDefault(opcao.getId(), 0) >= opcao.getVagas()) {
				throw conflito("acabou", "As vagas desta data acabaram enquanto você confirmava. Escolha outra.");
			}
			opcaoTexto = EncontrosDaLoja.escolhida(opcao);
			String levar = limpo(pedido.texto());
			if (levar != null && levar.length() > LIMITE_DA_PERGUNTA) {
				throw new RegraNegocioException("Use até " + LIMITE_DA_PERGUNTA + " letras.").noCampo("texto");
			}
			escolhaTexto = levar == null ? null : EncontrosDaLoja.paraOEncontro(levar);
		}
		else if (escolha == ItemDaLoja.Escolha.PERGUNTA) {
			String texto = limpo(pedido.texto());
			if (texto == null || texto.length() < 10) {
				throw new RegraNegocioException("Escreva a sua pergunta (pelo menos 10 letras).").noCampo("texto");
			}
			if (texto.length() > LIMITE_DA_PERGUNTA) {
				throw new RegraNegocioException("A pergunta pode ter até " + LIMITE_DA_PERGUNTA + " letras.").noCampo("texto");
			}
			escolhaTexto = "Pergunta: “" + texto + "”" + (Boolean.TRUE.equals(pedido.semNome()) ? " (sem o seu nome)" : "");
		}
		else if (escolha == ItemDaLoja.Escolha.DEDICATORIA) {
			if (Boolean.FALSE.equals(pedido.comDedicatoria())) {
				escolhaTexto = "Só o autógrafo";
			}
			else {
				String nome = limpo(pedido.texto());
				if (nome == null || nome.length() < 2) {
					throw new RegraNegocioException("Escreva o nome da dedicatória.").noCampo("texto");
				}
				if (nome.length() > 40) {
					throw new RegraNegocioException("O nome da dedicatória pode ter até 40 letras.").noCampo("texto");
				}
				escolhaTexto = "Dedicatória para " + nome;
			}
		}
		else if (escolha == ItemDaLoja.Escolha.DESTINATARIO) {
			String email = limpo(pedido.texto());
			if (email != null) {
				java.util.Optional<String> problema = Emails.problema(email);
				if (problema.isPresent()) {
					throw new RegraNegocioException(problema.get()).noCampo("texto");
				}
				escolhaTexto = "Para você e " + email.toLowerCase(Locale.ROOT);
			}
			else {
				escolhaTexto = "Para o seu e-mail";
			}
		}

		Endereco endereco = null;
		if (item.isFisico()) {
			endereco = endereco(pedido.endereco());
		}

		int saldo = creditos.saldo(pessoa.contaId());
		if (saldo < item.getPreco()) {
			throw conflito("sem-saldo", "Seu saldo não basta para este item: faltam "
					+ FormatosDaLoja.creditos(item.getPreco() - saldo) + ".");
		}

		// A troca.
		Instant agora = c.agora();
		boolean aprovacao = RegrasDaLoja.pedeAprovacao(item, c.primeiraTroca());
		PedidoDaLoja p = new PedidoDaLoja(pessoa.contaId(), item, aprovacao, agora);
		p.escolher(opcao == null ? null : opcao.getId(), opcaoTexto, escolhaTexto, exemplar);
		if (endereco != null) {
			p.entregarEm(endereco);
		}
		boolean naHora = !aprovacao && item.getEntrega() == ItemDaLoja.Entrega.NA_HORA && item.getLinkDeEntrega() != null;
		if (naHora) {
			p.concluirNaHora(agora);
		}
		else {
			p.prever(previsao(item, opcao, aprovacao, agora));
			// Quem pede de véspera já recebe o link agora: o lembrete de um dia antes diria a mesma coisa.
			if (!aprovacao && opcao != null && !opcao.getInicio().minus(EncontrosDaLoja.VESPERA).isAfter(agora)) {
				p.lembrar(agora);
			}
		}
		p = pedidos.save(p);
		if (!pessoa.teste()) {
			item.baixarEstoque();
		}
		movimentos.save(new MovimentoDeCreditos(pessoa.contaId(), MovimentoDeCreditos.Tipo.TROCA, -item.getPreco(), item.getNome(),
				"Pedido " + p.getNumero(), p.getId(), agora, null, null));
		operacoes.evento(p, EventoDoPedido.Tipo.CRIADO, 0, aprovacao ? "Pedido feito; créditos reservados até a equipe confirmar"
				: "Pedido feito", agora, PedidosDaLoja.Autor.SISTEMA);
		if (naHora) {
			for (int etapa = 1; etapa < p.getEtapas().size(); etapa++) {
				operacoes.evento(p, EventoDoPedido.Tipo.ETAPA, etapa, p.getEtapas().get(etapa), agora, PedidosDaLoja.Autor.SISTEMA);
			}
		}
		if (endereco != null && pedido.guardarEndereco()) {
			EnderecoGuardado g = enderecos.findById(pessoa.contaId()).orElseGet(() -> new EnderecoGuardado(pessoa.contaId()));
			g.guardar(endereco, agora);
			enderecos.save(g);
		}
		contas.cumprirMeta(pessoa.contaId(), item.getId());

		// Os avisos: a troca reservada só no sino; a confirmada também por e-mail.
		ContasDaLoja.Conta conta = contas.conta(pessoa.contaId()).orElse(null);
		if (aprovacao) {
			notificacoes.sino(p, "criado", "Pedido recebido: " + item.getNome(),
					"Seus créditos ficam reservados até a equipe confirmar, até " + FormatosDaLoja.diaEMes(p.getPrevistoEm()) + ".");
		}
		else {
			notificacoes.sino(p, "criado", (opcao == null ? "Pedido feito: " : "Vaga garantida: ") + item.getNome(), proximoPasso(item, p, opcao, agora));
			confirmacao(conta, p, item, opcao, agora);
		}
		Map<Long, OpcaoDoItem> porOpcao = opcao == null ? Map.of() : Map.of(opcao.getId(), opcao);
		LojaDtos.Pedido feito = operacoes.doLider(p, Map.of(item.getId(), item), porOpcao,
				eventos.findByPedidoIdOrderByEmAscIdAsc(p.getId()), agora);
		return new LojaDtos.TrocaFeita(feito, creditos.saldo(pessoa.contaId()));
	}

	/** O e-mail do pedido confirmado (na hora ou quando a equipe aprova). */
	void confirmacao(ContasDaLoja.Conta conta, PedidoDaLoja p, ItemDaLoja item, OpcaoDoItem opcao, Instant agora) {
		if (opcao != null && opcao.isTurma()) {
			String sala = RegrasDaLoja.salaNoAr(opcao.getInicio(), item.getDuracaoMin(), agora) ? opcao.getLinkDaSala() : null;
			List<String> doEncontro = new ArrayList<>();
			doEncontro.add(NotificacoesDaLoja.maiuscula(FormatosDaLoja.diaComHora(opcao.getInicio())));
			doEncontro.add(FormatosDaLoja.creditos(p.getPreco()));
			doEncontro.add(p.getEscolhaTexto());
			notificacoes.email(conta, p, "Vaga garantida: " + item.getNome(), "Sua vaga está garantida",
					"Você tem lugar neste encontro. " + EncontrosDaLoja.daSala(opcao, agora), doEncontro, sala == null ? null : "Entrar na sala", sala,
					encontros.convite(p, item, opcao, agora));
			return;
		}
		boolean comLink = p.getSituacao() == PedidoDaLoja.Situacao.CONCLUIDO && item.getEntrega() == ItemDaLoja.Entrega.NA_HORA
				&& item.getLinkDeEntrega() != null;
		List<String> linhas = new ArrayList<>();
		linhas.add(FormatosDaLoja.creditos(p.getPreco()));
		linhas.add(PedidosDaLoja.detalhe(p));
		linhas.add(item.getQuando());
		notificacoes.email(conta, p, "Pedido confirmado: " + item.getNome(), "Pedido confirmado",
				comLink ? "Seu pedido foi feito e o item já está liberado para você." : "Seu pedido está confirmado. " + proximoPasso(item, p, opcao, agora),
				linhas, comLink ? "Abrir " + item.getNome() : null, comLink ? item.getLinkDeEntrega() : null);
	}

	/** A frase do que vem agora, para o sino e o e-mail. */
	static String proximoPasso(ItemDaLoja item, PedidoDaLoja p, OpcaoDoItem opcao, Instant agora) {
		if (p.getSituacao() == PedidoDaLoja.Situacao.CONCLUIDO) {
			return "Já está liberado em Meus pedidos.";
		}
		return switch (item.getEntrega()) {
			case FISICO -> "Avisamos quando sair para entrega. " + item.getQuando() + ".";
			case AGENDADO -> opcao != null && opcao.isTurma()
					? NotificacoesDaLoja.maiuscula(EncontrosDaLoja.semRotulo(p.getOpcaoTexto())) + ". " + EncontrosDaLoja.daSala(opcao, agora)
					: item.getQuando() + ".";
			case NA_HORA -> "A equipe libera em até 2 dias úteis.";
		};
	}

	/** A previsão da próxima etapa: a confirmação da equipe, a data da turma, a liberação do digital. */
	static Instant previsao(ItemDaLoja item, OpcaoDoItem opcao, boolean aprovacao, Instant agora) {
		if (aprovacao) {
			Instant doisDias = FormatosDaLoja.diasUteis(agora, 2);
			if (opcao == null || opcao.getInicio() == null) {
				return doisDias;
			}
			// A vaga precisa estar confirmada antes da véspera do encontro, quando sai o link da sala.
			Instant vespera = opcao.getInicio().minus(EncontrosDaLoja.VESPERA);
			return vespera.isBefore(doisDias) ? (vespera.isBefore(agora) ? agora : vespera) : doisDias;
		}
		if (opcao != null && opcao.getInicio() != null) {
			return opcao.getInicio();
		}
		if (item.getEntrega() == ItemDaLoja.Entrega.NA_HORA) {
			return FormatosDaLoja.diasUteis(agora, 2);
		}
		return null;
	}

	// ------------------------------------------------------------------ cancelar, meta, avisos, endereço

	@Transactional
	public LojaDtos.TrocaFeita cancelar(PortalService.Pessoa pessoa, Long numero) {
		exigirLider(pessoa);
		pedidos.findByIdAndContaId(numero, pessoa.contaId()).orElseThrow(() -> new NaoEncontradoException("Pedido não encontrado."));
		PedidoDaLoja p = pedidos.travar(numero).orElseThrow();
		ItemDaLoja item = itens.findById(p.getItemId()).orElse(null);
		OpcaoDoItem opcao = p.getOpcaoId() == null ? null : opcoes.findById(p.getOpcaoId()).orElse(null);
		Instant agora = clock.instant();
		if (!PedidosDaLoja.podeCancelar(p, item, opcao, agora)) {
			throw RegraNegocioException.conflito(p.isAberto() && opcao != null && opcao.isTurma() && opcao.getInicio().isAfter(agora)
					? "Faltam menos de 2 dias para o encontro, e a vaga não dá mais para cancelar. Aconteceu alguma coisa? Fale com o Suporte."
					: "Este pedido não dá mais para cancelar.");
		}
		p.cancelar(agora, null);
		operacoes.evento(p, EventoDoPedido.Tipo.CANCELADO, p.getEtapa(), "Cancelado por você; créditos devolvidos", agora,
				PedidosDaLoja.Autor.SISTEMA);
		operacoes.devolver(p, "Pedido " + p.getNumero() + " cancelado", agora, PedidosDaLoja.Autor.SISTEMA);
		pedidos.flush();
		encontros.vagaLivre(item, opcao, pessoa.teste());
		Map<Long, ItemDaLoja> porItem = item == null ? Map.of() : Map.of(item.getId(), item);
		Map<Long, OpcaoDoItem> porOpcao = opcao == null ? Map.of() : Map.of(opcao.getId(), opcao);
		return new LojaDtos.TrocaFeita(operacoes.doLider(p, porItem, porOpcao, eventos.findByPedidoIdOrderByEmAscIdAsc(p.getId()), agora),
				creditos.saldo(pessoa.contaId()));
	}

	@Transactional
	public void meta(PortalService.Pessoa pessoa, String slug) {
		exigirLider(pessoa);
		if (slug == null || slug.isBlank()) {
			contas.mudarMeta(pessoa.contaId(), null);
			return;
		}
		ItemDaLoja item = itens.findBySlug(slug)
			.filter(ItemDaLoja::isVisivelNoPortal)
			.orElseThrow(() -> new NaoEncontradoException("Este item não está mais na Loja."));
		contas.mudarMeta(pessoa.contaId(), item.getId());
	}

	@Transactional
	public void aviso(PortalService.Pessoa pessoa, String slug, boolean ligado) {
		exigirLider(pessoa);
		ItemDaLoja item = itens.findBySlug(slug)
			.filter(ItemDaLoja::isVisivelNoPortal)
			.orElseThrow(() -> new NaoEncontradoException("Este item não está mais na Loja."));
		if (ligado) {
			contas.pedirAviso(pessoa.contaId(), item.getId(), clock.instant());
		}
		else {
			contas.tirarAviso(pessoa.contaId(), item.getId());
		}
	}

	@Transactional
	public void esquecerEndereco(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		enderecos.findById(pessoa.contaId()).ifPresent(enderecos::delete);
	}

	// ------------------------------------------------------------------ o catálogo para a pessoa

	private Contexto contexto(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		Instant agora = clock.instant();
		LocalDate hoje = RegrasDaLoja.dia(agora);
		// A Loja é uma só para todos, sem empresa (nem no pedido) desde 20/12/2026.
		boolean geral = configuracao.findById(ConfiguracaoDaLoja.UNICA).map(ConfiguracaoDaLoja::isTrocasLigadas).orElse(false);
		LojaDtos.Trocas trocas;
		if (pessoa.equipe() || contas.daEquipe(pessoa.email())) {
			trocas = new LojaDtos.Trocas(false, "equipe");
		}
		else if (pessoa.mentor() && !pessoa.lider()) {
			trocas = new LojaDtos.Trocas(false, "mentor");
		}
		else if (!geral) {
			trocas = new LojaDtos.Trocas(false, "geral");
		}
		else {
			trocas = new LojaDtos.Trocas(true, null);
		}
		List<PedidoDaLoja> valendo = pedidos.valendoDaConta(pessoa.contaId());
		Instant inicioDoMes = RegrasDaLoja.inicio(RegrasDaLoja.inicioDoMes(hoje));
		int noMes = (int) valendo.stream().filter(p -> !p.getFeitoEm().isBefore(inicioDoMes)).count();
		return new Contexto(pessoa, trocas, valendo, noMes, hoje, agora);
	}

	private static String textoDaConsulta(LojaDtos.Trocas t) {
		return switch (t.motivo() == null ? "" : t.motivo()) {
			case "equipe" -> "Contas da equipe do painel só consultam a Loja.";
			case "mentor" -> "Contas de mentor só consultam a Loja.";
			default -> "Os pedidos ainda não abriram. Seus créditos ficam guardados até lá.";
		};
	}

	private List<LojaDtos.Item> itensDoPortal(List<ItemDaLoja> lista, Contexto c) {
		List<Long> ids = lista.stream().map(ItemDaLoja::getId).toList();
		Map<Long, List<FotoDoItem>> fotosPorItem = ids.isEmpty() ? Map.of()
				: fotos.findByItemIdInAndChaveIsNotNullOrderByOrdemAscIdAsc(ids).stream().collect(Collectors.groupingBy(FotoDoItem::getItemId));
		Map<Long, List<OpcaoDoItem>> opcoesPorItem = ids.isEmpty() ? Map.of()
				: opcoes.findByItemIdInOrderByOrdemAscInicioAscIdAsc(ids)
					.stream()
					.collect(Collectors.groupingBy(OpcaoDoItem::getItemId));
		Map<Long, Integer> ocupadas = ocupadas(opcoesPorItem.values().stream().flatMap(List::stream).map(OpcaoDoItem::getId).toList(),
				c.pessoa().teste());
		Map<Long, Integer> trocas = new HashMap<>();
		pedidos.trocasPorItem(c.pessoa().teste()).forEach(r -> trocas.put((Long) r[0], ((Number) r[1]).intValue()));

		List<LojaDtos.Item> saida = new ArrayList<>();
		for (ItemDaLoja item : lista) {
			// As opções que ainda valem: as turmas ativas, abertas e com vaga. As que encheram aparecem à parte.
			List<LojaDtos.Opcao> abertas = new ArrayList<>();
			List<LojaDtos.Opcao> esgotadas = new ArrayList<>();
			for (OpcaoDoItem o : opcoesPorItem.getOrDefault(item.getId(), List.of())) {
				if (!o.isAtiva() || !o.isTurma() || !RegrasDaLoja.turmaAberta(o, c.agora())) {
					continue;
				}
				Integer restam = o.getVagas() == null ? null : o.getVagas() - ocupadas.getOrDefault(o.getId(), 0);
				boolean cheia = restam != null && restam <= 0;
				(cheia ? esgotadas : abertas).add(new LojaDtos.Opcao(String.valueOf(o.getId()), FormatosDaLoja.diaComHora(o.getInicio()),
						cheia ? "Vagas esgotadas" : RegrasDaLoja.vagas(restam), cheia ? Integer.valueOf(0) : restam != null && restam <= 5 ? restam : null, o.getInicio(),
						RegrasDaLoja.fim(o.getInicio(), item.getDuracaoMin()), !RegrasDaLoja.cancelaAVaga(o.getInicio(), false, c.agora())));
			}
			// As turmas entram na ordem em que a equipe cadastrou; a pessoa lê da mais perto para a mais longe.
			abertas.sort(Comparator.comparing(LojaDtos.Opcao::inicio));
			esgotadas.sort(Comparator.comparing(LojaDtos.Opcao::inicio));
			LojaDtos.Edicao edicao = null;
			if (item.getEdicaoTotal() != null) {
				Instant desde = RegrasDaLoja.inicio(RegrasDaLoja.inicioDaEdicao(item.getEdicaoPeriodo(), c.hoje()));
				int usados = pedidos.valendoDoItemDesde(item.getId(), desde, c.pessoa().teste()).size();
				edicao = new LojaDtos.Edicao(item.getEdicaoTotal(), Math.max(0, item.getEdicaoTotal() - usados),
						RegrasDaLoja.periodoDaEdicao(item.getEdicaoPeriodo()));
			}
			List<LojaDtos.Foto> imagens = fotosPorItem.getOrDefault(item.getId(), List.of())
				.stream()
				.map(f -> foto(item.getId(), f))
				.toList();
			boolean novo = item.getNovoAte() != null && !item.getNovoAte().isBefore(c.hoje());
			saida.add(new LojaDtos.Item(item.getSlug(), item.getNome(), item.getResumo(), item.getPreco(), item.getIcone(), item.getEntrega().name().toLowerCase().replace('_', '-'), item.getRecebe(),
					item.getQuando(), item.getQuem(), item.getLimiteTexto(), item.getCancelamento(), item.getEtapas(),
					item.getCancelaAte(), RegrasDaLoja.pedeAprovacao(item, c.primeiraTroca()),
					item.getEscolha() == null ? null : item.getEscolha().name().toLowerCase(), abertas, novo, imagens, edicao,
					trocas.getOrDefault(item.getId(), 0), bloqueio(item, c, abertas, esgotadas, edicao), item.isEncontro() ? item.getDuracaoMin() : null,
					esgotadas, minhaVaga(item, c, opcoesPorItem.getOrDefault(item.getId(), List.of()))));
		}
		return saida;
	}

	/** Quando é o encontro deste item em que a pessoa já tem vaga (nulo: nenhum). */
	private static Instant minhaVaga(ItemDaLoja item, Contexto c, List<OpcaoDoItem> turmas) {
		if (!item.isEncontro()) {
			return null;
		}
		Set<Long> minhas = c.valendo()
			.stream()
			.filter(p -> p.isAberto() && p.getItemId().equals(item.getId()))
			.map(PedidoDaLoja::getOpcaoId)
			.collect(Collectors.toSet());
		return turmas.stream()
			.filter(o -> o.isTurma() && minhas.contains(o.getId()))
			.map(OpcaoDoItem::getInicio)
			.min(Comparator.naturalOrder())
			.orElse(null);
	}

	LojaDtos.Foto foto(Long itemId, FotoDoItem f) {
		return new LojaDtos.Foto(f.getLegenda(), arquivos.url(itemId, f.getChave(), ArquivosDaLoja.LARGURAS.getFirst()),
				arquivos.srcset(itemId, f.getChave()));
	}

	/**
	 * Por que o item não dá para trocar agora, na ordem do que a pessoa precisa saber primeiro. Com os pedidos fechados, a tiragem e os
	 * limites não importam. Nenhum texto promete uma data que não existe.
	 */
	private static LojaDtos.Bloqueio bloqueio(ItemDaLoja item, Contexto c, List<LojaDtos.Opcao> abertas, List<LojaDtos.Opcao> esgotadas,
			LojaDtos.Edicao edicao) {
		if (item.getSituacao() == ItemDaLoja.Situacao.EM_BREVE) {
			return new LojaDtos.Bloqueio("em-breve", "Em breve",
					item.getAbreEm() == null ? "Este item ainda não abriu." : "Abre em " + FormatosDaLoja.diaEMes(item.getAbreEm()) + ".");
		}
		if (!c.trocas().ligadas()) {
			return new LojaDtos.Bloqueio("consulta", "Só para consulta", textoDaConsulta(c.trocas()));
		}
		if (item.getEstoque() != null && item.getEstoque() <= 0) {
			return new LojaDtos.Bloqueio("esgotado", "Esgotado", "Sem unidades no momento.");
		}
		if (edicao != null && edicao.restam() <= 0) {
			return new LojaDtos.Bloqueio("esgotado", "Esgotado", "A edição deste período acabou. A próxima abre em "
					+ FormatosDaLoja.diaEMes(RegrasDaLoja.proximaEdicao(item.getEdicaoPeriodo(), c.hoje())) + ".");
		}
		List<PedidoDaLoja> doItem = c.valendo().stream().filter(p -> p.getItemId().equals(item.getId())).toList();
		// Quem já tem vaga lê a data dela, mesmo com as outras turmas cheias.
		PedidoDaLoja vaga = !item.isEncontro() || item.getLimitePeriodo() == null ? null
				: doItem.stream().filter(p -> p.isAberto() && p.getOpcaoTexto() != null).findFirst().orElse(null);
		if (vaga != null) {
			return new LojaDtos.Bloqueio("limite", vaga.isAguardaAprovacao() ? "Sua vaga está reservada" : "Sua vaga está garantida",
					NotificacoesDaLoja.maiuscula(EncontrosDaLoja.semRotulo(vaga.getOpcaoTexto())) + ".");
		}
		if (item.isEncontro() && abertas.isEmpty()) {
			return esgotadas.isEmpty()
					? new LojaDtos.Bloqueio("esgotado", "Sem datas abertas", "Sem datas no momento. Quando uma abrir, ela aparece aqui.")
					: new LojaDtos.Bloqueio("esgotado", "Vagas esgotadas", "As próximas datas já encheram. Se alguém cancelar, a vaga volta para cá.");
		}
		String limite = RegrasDaLoja.limite(item.getLimitePeriodo(), doItem, c.hoje());
		if (limite != null) {
			return new LojaDtos.Bloqueio("limite", "Limite atingido", limite);
		}
		String doMes = RegrasDaLoja.limiteDoMes(c.trocasNoMes(), c.hoje());
		if (doMes != null) {
			return new LojaDtos.Bloqueio("limite", "Limite do mês", doMes);
		}
		return null;
	}

	private Map<Long, Integer> ocupadas(List<Long> idsDasOpcoes, boolean teste) {
		Map<Long, Integer> mapa = new HashMap<>();
		if (idsDasOpcoes.isEmpty()) {
			return mapa;
		}
		pedidos.ocupadas(idsDasOpcoes, teste).forEach(r -> mapa.put((Long) r[0], ((Number) r[1]).intValue()));
		return mapa;
	}

	private List<LojaDtos.Pedido> comoOLiderVe(List<PedidoDaLoja> lista) {
		if (lista.isEmpty()) {
			return List.of();
		}
		Instant agora = clock.instant();
		Map<Long, ItemDaLoja> porItem = itens.findAllById(lista.stream().map(PedidoDaLoja::getItemId).distinct().toList())
			.stream()
			.collect(Collectors.toMap(ItemDaLoja::getId, Function.identity()));
		Map<Long, OpcaoDoItem> porOpcao = opcoes.findAllById(lista.stream().map(PedidoDaLoja::getOpcaoId).filter(Objects::nonNull).distinct().toList())
			.stream()
			.collect(Collectors.toMap(OpcaoDoItem::getId, Function.identity()));
		Map<Long, List<EventoDoPedido>> porPedido = eventos.findByPedidoIdInOrderByEmAscIdAsc(lista.stream().map(PedidoDaLoja::getId).toList())
			.stream()
			.collect(Collectors.groupingBy(EventoDoPedido::getPedidoId));
		return lista.stream().map(p -> operacoes.doLider(p, porItem, porOpcao, porPedido.getOrDefault(p.getId(), List.of()), agora)).toList();
	}

	// ------------------------------------------------------------------ apoio

	/** A Store é dos líderes; a equipe do painel consulta (as trocas ficam desligadas para ela). */
	private static void exigirLider(PortalService.Pessoa pessoa) {
		if (!pessoa.lider() && !pessoa.equipe()) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "A Loja é dos líderes.");
		}
	}

	private static RegraNegocioException conflito(String codigo, String detalhe) {
		RegraNegocioException e = RegraNegocioException.conflito(detalhe);
		e.getBody().setProperty("codigo", codigo);
		return e;
	}

	private static String limpo(String texto) {
		if (texto == null) {
			return null;
		}
		String t = texto.strip().replaceAll("\\s+", " ");
		return t.isEmpty() ? null : t;
	}

	/** Confere o endereço do item físico (os campos obrigatórios, o CEP e a UF). */
	static Endereco endereco(LojaDtos.Endereco e) {
		if (e == null) {
			throw new RegraNegocioException("Informe o endereço de entrega.").noCampo("rua");
		}
		String nome = obrigatorio(e.nome(), "nome", "Informe quem recebe.", 120);
		String cep = limpo(e.cep());
		if (cep == null || !CEP.matcher(cep).matches()) {
			throw new RegraNegocioException("Informe o CEP com 8 números.").noCampo("cep");
		}
		String digitos = cep.replace("-", "");
		cep = digitos.substring(0, 5) + "-" + digitos.substring(5);
		String rua = obrigatorio(e.rua(), "rua", "Informe a rua.", 160);
		String numero = obrigatorio(e.numero(), "numero", "Informe o número (ou \"s/n\").", 20);
		String complemento = limpo(e.complemento());
		if (complemento != null && complemento.length() > 80) {
			throw new RegraNegocioException("O complemento pode ter até 80 letras.").noCampo("complemento");
		}
		String bairro = obrigatorio(e.bairro(), "bairro", "Informe o bairro.", 80);
		String cidade = obrigatorio(e.cidade(), "cidade", "Informe a cidade.", 80);
		String uf = limpo(e.uf());
		if (uf == null || !UFS.contains(uf.toUpperCase(Locale.ROOT))) {
			throw new RegraNegocioException("Escolha o estado.").noCampo("uf");
		}
		return new Endereco(nome, cep, rua, numero, complemento, bairro, cidade, uf.toUpperCase(Locale.ROOT));
	}

	private static String obrigatorio(String valor, String campo, String mensagem, int maximo) {
		String v = limpo(valor);
		if (v == null) {
			throw new RegraNegocioException(mensagem).noCampo(campo);
		}
		if (v.length() > maximo) {
			throw new RegraNegocioException("Use até " + maximo + " letras.").noCampo(campo);
		}
		return v;
	}

	static LojaDtos.Endereco dto(Endereco e) {
		return e == null ? null
				: new LojaDtos.Endereco(e.nome(), e.cep(), e.rua(), e.numero(), e.complemento(), e.bairro(), e.cidade(), e.uf());
	}

	static LojaDtos.Movimento movimento(CreditosDaLoja.Movimento m) {
		return new LojaDtos.Movimento(m.id(), m.quando(), m.tipo(), m.valor(), m.titulo(), m.detalhe(), m.pedido());
	}

}
