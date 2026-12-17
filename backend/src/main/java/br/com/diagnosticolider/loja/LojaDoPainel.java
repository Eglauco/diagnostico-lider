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

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.acesso.UsuarioLogado;
import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.portal.ContasDosPontos;

/**
 * A Store no painel do administrador: a chave geral, a fila de pedidos (aprovar, recusar, avançar as etapas,
 * o rastreio, a previsão, as notas e o cancelamento), o cadastro dos itens com as fotos e as opções (as turmas
 * e os horários), o estoque, e os créditos de cada conta com os ajustes da equipe. Tudo o que a equipe faz entra no
 * histórico do pedido (ou no extrato) com o nome de quem fez.
 */
@Service
class LojaDoPainel {

	private static final Pattern SLUG = Pattern.compile("[a-z0-9]+(-[a-z0-9]+)*");

	private static final Set<String> ICONES = Set.of("coracao", "microfone", "relogio", "aulas", "arquivo", "envelope", "caderno",
			"livro", "pessoas", "conversa", "curva", "pessoa", "presente", "credito", "trofeu");

	private final ItemDaLojaRepository itens;

	private final FotoDoItemRepository fotos;

	private final OpcaoDoItemRepository opcoes;

	private final PedidoDaLojaRepository pedidos;

	private final EventoDoPedidoRepository eventos;

	private final MovimentoDeCreditosRepository movimentos;

	private final ConfiguracaoDaLojaRepository configuracao;

	private final EmpresaRepository empresas;

	private final ContasDaLoja contas;

	private final CreditosDaLoja creditos;

	private final PedidosDaLoja operacoes;

	private final ArquivosDaLoja arquivos;

	private final NotificacoesDaLoja notificacoes;

	private final LojaDoLider loja;

	private final QuemEsta quem;

	private final Clock clock;

	LojaDoPainel(ItemDaLojaRepository itens, FotoDoItemRepository fotos, OpcaoDoItemRepository opcoes, PedidoDaLojaRepository pedidos,
			EventoDoPedidoRepository eventos, MovimentoDeCreditosRepository movimentos, ConfiguracaoDaLojaRepository configuracao,
			EmpresaRepository empresas, ContasDaLoja contas, CreditosDaLoja creditos, PedidosDaLoja operacoes, ArquivosDaLoja arquivos,
			NotificacoesDaLoja notificacoes, LojaDoLider loja, QuemEsta quem, Clock clock) {
		this.itens = itens;
		this.fotos = fotos;
		this.opcoes = opcoes;
		this.pedidos = pedidos;
		this.eventos = eventos;
		this.movimentos = movimentos;
		this.configuracao = configuracao;
		this.empresas = empresas;
		this.contas = contas;
		this.creditos = creditos;
		this.operacoes = operacoes;
		this.arquivos = arquivos;
		this.notificacoes = notificacoes;
		this.loja = loja;
		this.quem = quem;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ o resumo e a chave geral

	@Transactional
	public LojaDtos.Resumo resumo() {
		movimentos.darBoasVindas(null, CreditosDaLoja.BOAS_VINDAS);
		ConfiguracaoDaLoja c = configuracao.findById(ConfiguracaoDaLoja.UNICA).orElseThrow();
		List<PedidoDaLoja> todos = pedidos.findAllByOrderByFeitoEmDescIdDesc();
		Instant inicioDoMes = RegrasDaLoja.inicio(RegrasDaLoja.inicioDoMes(RegrasDaLoja.dia(clock.instant())));
		int aguardando = (int) todos.stream().filter(p -> p.isAberto() && p.isAguardaAprovacao()).count();
		int andamento = (int) todos.stream().filter(p -> p.isAberto() && !p.isAguardaAprovacao()).count();
		int concluidos = (int) todos.stream()
			.filter(p -> p.getConcluidoEm() != null && !p.getConcluidoEm().isBefore(inicioDoMes))
			.count();
		long trocadosNoMes = todos.stream()
			.filter(p -> !p.isDesfeito() && !p.getFeitoEm().isBefore(inicioDoMes))
			.mapToLong(PedidoDaLoja::getPreco)
			.sum();
		long passivo = movimentos.creditosDosPontos(ContasDosPontos.PONTOS_POR_CREDITO) + movimentos.somaDeTodos();
		List<ItemDaLoja> lista = itens.findAllByOrderByPrecoAscIdAsc();
		int publicados = (int) lista.stream().filter(i -> i.getSituacao() == ItemDaLoja.Situacao.PUBLICADO).count();
		int esgotados = (int) lista.stream()
			.filter(i -> i.getSituacao() == ItemDaLoja.Situacao.PUBLICADO && i.getEstoque() != null && i.getEstoque() <= 0)
			.count();
		return new LojaDtos.Resumo(c.isTrocasLigadas(), c.getAlteradaEm(), c.getAlteradaPor(), aguardando, andamento, concluidos,
				passivo, trocadosNoMes, publicados, esgotados);
	}

	@Transactional
	public LojaDtos.Resumo ligarTrocas(boolean ligadas) {
		configuracao.findById(ConfiguracaoDaLoja.UNICA).orElseThrow().ligarTrocas(ligadas, clock.instant(), quem.nome());
		return resumo();
	}

	// ------------------------------------------------------------------ os pedidos

	/**
	 * A fila. situacao: aguardando (a equipe precisa aprovar), andamento (aprovados e abertos), concluidos,
	 * desfeitos (cancelados e recusados) ou todos. busca: o número, o líder, o e-mail ou o item.
	 */
	@Transactional(readOnly = true)
	public List<LojaDtos.PedidoNaFila> fila(String situacao, String busca, Long item, Long empresa) {
		List<PedidoDaLoja> lista = pedidos.findAllByOrderByFeitoEmDescIdDesc()
			.stream()
			.filter(p -> switch (situacao == null ? "todos" : situacao) {
				case "aguardando" -> p.isAberto() && p.isAguardaAprovacao();
				case "andamento" -> p.isAberto() && !p.isAguardaAprovacao();
				case "concluidos" -> p.getSituacao() == PedidoDaLoja.Situacao.CONCLUIDO;
				case "desfeitos" -> p.isDesfeito();
				case "abertos" -> p.isAberto();
				default -> true;
			})
			.filter(p -> item == null || p.getItemId().equals(item))
			.filter(p -> empresa == null || (empresa == 0 ? p.getEmpresaId() == null : empresa.equals(p.getEmpresaId())))
			.toList();
		List<LojaDtos.PedidoNaFila> fila = naFila(lista);
		String b = busca == null ? "" : busca.strip().toLowerCase(Locale.ROOT);
		if (b.isEmpty()) {
			return fila;
		}
		return fila.stream()
			.filter(f -> f.numero().equals(b.replace("#", "")) || contem(f.lider(), b) || contem(f.email(), b) || contem(f.item(), b)
					|| contem(f.empresa(), b))
			.toList();
	}

	private static boolean contem(String texto, String busca) {
		return texto != null && texto.toLowerCase(Locale.ROOT).contains(busca);
	}

	List<LojaDtos.PedidoNaFila> naFila(List<PedidoDaLoja> lista) {
		if (lista.isEmpty()) {
			return List.of();
		}
		Map<Long, ItemDaLoja> porItem = itens.findAllById(lista.stream().map(PedidoDaLoja::getItemId).distinct().toList())
			.stream()
			.collect(Collectors.toMap(ItemDaLoja::getId, Function.identity()));
		Map<Long, ContasDaLoja.Conta> porConta = contas.contas(lista.stream().map(PedidoDaLoja::getContaId).distinct().toList());
		Map<Long, String> porEmpresa = new HashMap<>();
		empresas.findAllById(lista.stream().map(PedidoDaLoja::getEmpresaId).filter(Objects::nonNull).distinct().toList())
			.forEach(e -> porEmpresa.put(e.getId(), e.getNome()));
		return lista.stream().map(p -> {
			ItemDaLoja i = porItem.get(p.getItemId());
			ContasDaLoja.Conta c = porConta.get(p.getContaId());
			return new LojaDtos.PedidoNaFila(p.getNumero(), p.getFeitoEm(), p.getItemId(), p.getItemNome(), i == null ? "presente" : i.getIcone(),
					p.getPreco(), PedidosDaLoja.situacao(p), p.isAguardaAprovacao(),
					p.getEtapa(), p.getEtapas(), c == null ? "Conta apagada" : c.nome(), c == null ? null : c.email(), p.getContaId(),
					p.getEmpresaId() == null ? null : porEmpresa.get(p.getEmpresaId()), p.getEmpresaId(), escolha(p),
					p.getEnderecoCidade() == null ? null : p.getEnderecoCidade() + ", " + p.getEnderecoUf(), p.getRastreio(), p.getPrevistoEm(),
					i != null && i.isFisico());
		}).toList();
	}

	/** A escolha numa linha (a turma, a dedicatória, a pergunta), sem o endereço. */
	private static String escolha(PedidoDaLoja p) {
		List<String> partes = new ArrayList<>();
		if (p.getOpcaoTexto() != null) {
			partes.add(p.getOpcaoTexto());
		}
		if (p.getEscolhaTexto() != null) {
			partes.add(p.getEscolhaTexto());
		}
		if (p.getExemplar() != null) {
			partes.add("Exemplar nº " + p.getExemplar());
		}
		return partes.isEmpty() ? null : String.join(" · ", partes);
	}

	@Transactional(readOnly = true)
	public LojaDtos.PedidoNoPainel pedido(Long id) {
		PedidoDaLoja p = pedidos.findById(id).orElseThrow(() -> new NaoEncontradoException("Pedido não encontrado."));
		return noPainel(p);
	}

	private LojaDtos.PedidoNoPainel noPainel(PedidoDaLoja p) {
		LojaDtos.PedidoNaFila resumo = naFila(List.of(p)).getFirst();
		OpcaoDoItem opcao = p.getOpcaoId() == null ? null : opcoes.findById(p.getOpcaoId()).orElse(null);
		List<LojaDtos.Evento> historico = eventos.findByPedidoIdOrderByEmAscIdAsc(p.getId())
			.stream()
			.map(e -> new LojaDtos.Evento(e.getTipo().name().toLowerCase(), e.getEtapa(), e.getTexto(), e.getEm(), e.getUsuarioNome()))
			.toList();
		boolean aberto = p.isAberto();
		String proxima = aberto && !p.isAguardaAprovacao() && p.getEtapa() < p.ultimaEtapa() ? p.getEtapas().get(p.getEtapa() + 1) : null;
		return new LojaDtos.PedidoNoPainel(resumo, LojaDoLider.dto(p.getEndereco()), p.getEnderecoApagadoEm(), p.getOpcaoTexto(),
				opcao == null ? null : opcao.getLinkDaSala(), p.getExemplar(), p.getMotivo(), historico, creditos.saldo(p.getContaId()),
				aberto && p.isAguardaAprovacao(), aberto && p.isAguardaAprovacao(), proxima != null, proxima, aberto);
	}

	@Transactional
	public LojaDtos.PedidoNoPainel aprovar(Long id) {
		PedidoDaLoja p = travar(id);
		if (!p.isAberto() || !p.isAguardaAprovacao()) {
			throw RegraNegocioException.conflito("Este pedido não está esperando aprovação.");
		}
		Instant agora = clock.instant();
		ItemDaLoja item = itens.findById(p.getItemId()).orElseThrow();
		p.aprovar();
		operacoes.evento(p, EventoDoPedido.Tipo.APROVADO, p.getEtapa(), "Troca aprovada", agora, autor());
		OpcaoDoItem opcao = p.getOpcaoId() == null ? null : opcoes.findById(p.getOpcaoId()).orElse(null);
		if (item.getEntrega() == ItemDaLoja.Entrega.NA_HORA && item.getLinkDeEntrega() != null) {
			p.concluirNaHora(agora);
			for (int etapa = 1; etapa < p.getEtapas().size(); etapa++) {
				operacoes.evento(p, EventoDoPedido.Tipo.ETAPA, etapa, p.getEtapas().get(etapa), agora, autor());
			}
		}
		else {
			p.prever(LojaDoLider.previsao(item, opcao, false, agora));
		}
		notificacoes.sino(p, "aprovado", "Troca confirmada: " + p.getItemNome(), LojaDoLider.proximoPasso(item, p));
		loja.confirmacao(contas.conta(p.getContaId()).orElse(null), p, item);
		return noPainel(p);
	}

	@Transactional
	public LojaDtos.PedidoNoPainel recusar(Long id, String motivo) {
		String m = motivo(motivo);
		PedidoDaLoja p = travar(id);
		if (!p.isAberto() || !p.isAguardaAprovacao()) {
			throw RegraNegocioException.conflito("Só dá para recusar um pedido que espera aprovação. Para os outros, cancele.");
		}
		Instant agora = clock.instant();
		p.recusar(agora, m);
		operacoes.evento(p, EventoDoPedido.Tipo.RECUSADO, p.getEtapa(), m, agora, autor());
		operacoes.devolver(p, "Pedido " + p.getNumero() + " recusado", agora, autor());
		notificacoes.sino(p, "recusado", "Pedido recusado: " + p.getItemNome(), "Seus créditos voltaram. " + m);
		notificacoes.email(contas.conta(p.getContaId()).orElse(null), p, "Pedido recusado: " + p.getItemNome(), "Pedido recusado",
				"A equipe não pôde confirmar esta troca, e os seus " + FormatosDaLoja.creditos(p.getPreco()) + " já voltaram para o seu saldo.",
				List.of("Motivo: " + m), "Ver a Store", "/portal-lider/store");
		return noPainel(p);
	}

	/** Passa o pedido para a etapa seguinte. Saindo para entrega (a penúltima etapa de um físico), avisa por e-mail. */
	@Transactional
	public LojaDtos.PedidoNoPainel avancar(Long id, String rastreio, LocalDate previsto) {
		PedidoDaLoja p = travar(id);
		if (!p.isAberto() || p.isAguardaAprovacao()) {
			throw RegraNegocioException.conflito(p.isAguardaAprovacao() ? "Aprove o pedido antes de avançar." : "Este pedido já terminou.");
		}
		Instant agora = clock.instant();
		ItemDaLoja item = itens.findById(p.getItemId()).orElseThrow();
		String codigo = limpo(rastreio);
		if (codigo != null) {
			mudarRastreio(p, codigo, agora);
		}
		p.avancar(agora);
		String etapa = p.getEtapas().get(p.getEtapa());
		operacoes.evento(p, EventoDoPedido.Tipo.ETAPA, p.getEtapa(), etapa, agora, autor());
		if (p.isAberto()) {
			p.prever(previsto == null ? null : previsto.atTime(18, 0).atZone(Datas.FUSO).toInstant());
		}
		boolean saiu = item.isFisico() && p.getEtapa() == p.ultimaEtapa() - 1;
		String texto = p.getSituacao() == PedidoDaLoja.Situacao.CONCLUIDO ? "Pedido " + p.getNumero() + " concluído."
				: saiu && p.getRastreio() != null ? "Código de rastreio: " + p.getRastreio() + "." : "Pedido " + p.getNumero() + ".";
		notificacoes.sino(p, "etapa:" + p.getEtapa(), etapa + ": " + p.getItemNome(), texto);
		if (saiu) {
			List<String> linhas = new ArrayList<>();
			if (p.getRastreio() != null) {
				linhas.add("Código de rastreio: " + p.getRastreio());
			}
			if (p.getPrevistoEm() != null) {
				linhas.add("Previsão de entrega: " + FormatosDaLoja.diaEMes(p.getPrevistoEm()));
			}
			linhas.add(item.getQuando());
			notificacoes.email(contas.conta(p.getContaId()).orElse(null), p, "Saiu para entrega: " + p.getItemNome(), "Seu pedido saiu para entrega",
					"O seu pedido já está a caminho do endereço que você informou.", linhas, null, null);
		}
		return noPainel(p);
	}

	@Transactional
	public LojaDtos.PedidoNoPainel rastreio(Long id, String rastreio) {
		PedidoDaLoja p = travar(id);
		mudarRastreio(p, limpo(rastreio), clock.instant());
		return noPainel(p);
	}

	private void mudarRastreio(PedidoDaLoja p, String codigo, Instant agora) {
		if (codigo != null && codigo.length() > 60) {
			throw new RegraNegocioException("O código de rastreio pode ter até 60 letras.").noCampo("rastreio");
		}
		if (Objects.equals(codigo, p.getRastreio())) {
			return;
		}
		p.mudarRastreio(codigo == null ? null : codigo.toUpperCase(Locale.ROOT));
		operacoes.evento(p, EventoDoPedido.Tipo.RASTREIO, p.getEtapa(), codigo == null ? "Rastreio removido" : "Rastreio: " + p.getRastreio(),
				agora, autor());
	}

	@Transactional
	public LojaDtos.PedidoNoPainel previsao(Long id, LocalDate previsto) {
		PedidoDaLoja p = travar(id);
		if (!p.isAberto()) {
			throw RegraNegocioException.conflito("Este pedido já terminou.");
		}
		Instant quando = previsto == null ? null : previsto.atTime(18, 0).atZone(Datas.FUSO).toInstant();
		p.prever(quando);
		operacoes.evento(p, EventoDoPedido.Tipo.PREVISAO, p.getEtapa(),
				quando == null ? "Previsão removida" : "Previsão: " + FormatosDaLoja.diaEMes(previsto), clock.instant(), autor());
		return noPainel(p);
	}

	@Transactional
	public LojaDtos.PedidoNoPainel nota(Long id, String texto) {
		String t = limpo(texto);
		if (t == null) {
			throw new RegraNegocioException("Escreva a nota.").noCampo("texto");
		}
		if (t.length() > 500) {
			throw new RegraNegocioException("A nota pode ter até 500 letras.").noCampo("texto");
		}
		PedidoDaLoja p = travar(id);
		operacoes.evento(p, EventoDoPedido.Tipo.NOTA, p.getEtapa(), t, clock.instant(), autor());
		return noPainel(p);
	}

	@Transactional
	public LojaDtos.PedidoNoPainel cancelar(Long id, String motivo) {
		String m = motivo(motivo);
		PedidoDaLoja p = travar(id);
		if (!p.isAberto()) {
			throw RegraNegocioException.conflito("Este pedido já terminou.");
		}
		Instant agora = clock.instant();
		p.cancelar(agora, m);
		operacoes.evento(p, EventoDoPedido.Tipo.CANCELADO, p.getEtapa(), m, agora, autor());
		operacoes.devolver(p, "Pedido " + p.getNumero() + " cancelado pela equipe", agora, autor());
		notificacoes.sino(p, "cancelado", "Pedido cancelado: " + p.getItemNome(), "Seus créditos voltaram. " + m);
		notificacoes.email(contas.conta(p.getContaId()).orElse(null), p, "Pedido cancelado: " + p.getItemNome(), "Pedido cancelado",
				"A equipe cancelou este pedido, e os seus " + FormatosDaLoja.creditos(p.getPreco()) + " já voltaram para o seu saldo.",
				List.of("Motivo: " + m), "Ver a Store", "/portal-lider/store");
		return noPainel(p);
	}

	private PedidoDaLoja travar(Long id) {
		return pedidos.travar(id).orElseThrow(() -> new NaoEncontradoException("Pedido não encontrado."));
	}

	private static String motivo(String motivo) {
		String m = limpo(motivo);
		if (m == null || m.length() < 5) {
			throw new RegraNegocioException("Escreva o motivo: o líder recebe o que você escrever.").noCampo("motivo");
		}
		if (m.length() > 300) {
			throw new RegraNegocioException("O motivo pode ter até 300 letras.").noCampo("motivo");
		}
		return m;
	}

	// ------------------------------------------------------------------ os itens

	@Transactional(readOnly = true)
	public List<LojaDtos.ItemNaLista> itens() {
		List<ItemDaLoja> lista = itens.findAllByOrderByPrecoAscIdAsc();
		Map<Long, Integer> trocas = new HashMap<>();
		pedidos.trocasPorItem().forEach(r -> trocas.put((Long) r[0], ((Number) r[1]).intValue()));
		Map<Long, Integer> abertos = new HashMap<>();
		pedidos.findAllByOrderByFeitoEmDescIdDesc().stream().filter(PedidoDaLoja::isAberto).forEach(p -> abertos.merge(p.getItemId(), 1, Integer::sum));
		Map<Long, Integer> avisos = contas.avisosPorItem();
		Map<Long, FotoDoItem> primeiras = new HashMap<>();
		if (!lista.isEmpty()) {
			fotos.findByItemIdInAndChaveIsNotNullOrderByOrdemAscIdAsc(lista.stream().map(ItemDaLoja::getId).toList())
				.forEach(f -> primeiras.putIfAbsent(f.getItemId(), f));
		}
		LocalDate hoje = RegrasDaLoja.dia(clock.instant());
		return lista.stream().map(i -> {
			Integer restam = null;
			if (i.getEdicaoTotal() != null) {
				Instant desde = RegrasDaLoja.inicio(RegrasDaLoja.inicioDaEdicao(i.getEdicaoPeriodo(), hoje));
				restam = Math.max(0, i.getEdicaoTotal() - pedidos.valendoDoItemDesde(i.getId(), desde).size());
			}
			FotoDoItem f = primeiras.get(i.getId());
			return new LojaDtos.ItemNaLista(i.getId(), i.getSlug(), i.getNome(), i.getPreco(),
					i.getIcone(), i.getEntrega().name().toLowerCase().replace('_', '-'), i.getSituacao().name().toLowerCase().replace('_', '-'),
					i.getEstoque(), i.getEdicaoTotal(), restam,
					i.getEdicaoPeriodo() == null ? null : RegrasDaLoja.periodoDaEdicao(i.getEdicaoPeriodo()), trocas.getOrDefault(i.getId(), 0),
					abertos.getOrDefault(i.getId(), 0), avisos.getOrDefault(i.getId(), 0),
					f == null ? null : arquivos.url(i.getId(), f.getChave(), ArquivosDaLoja.LARGURAS.getFirst()));
		}).toList();
	}

	@Transactional(readOnly = true)
	public LojaDtos.ItemNoPainel item(Long id) {
		return noPainel(itens.findById(id).orElseThrow(() -> new NaoEncontradoException("Item não encontrado.")));
	}

	private LojaDtos.ItemNoPainel noPainel(ItemDaLoja i) {
		List<OpcaoDoItem> doItem = opcoes.findByItemIdOrderByOrdemAscInicioAscIdAsc(i.getId());
		Map<Long, Integer> ocupadas = new HashMap<>();
		if (!doItem.isEmpty()) {
			pedidos.ocupadas(doItem.stream().map(OpcaoDoItem::getId).toList()).forEach(r -> ocupadas.put((Long) r[0], ((Number) r[1]).intValue()));
		}
		int trocas = pedidos.trocasPorItem().stream().filter(r -> i.getId().equals(r[0])).mapToInt(r -> ((Number) r[1]).intValue()).sum();
		List<LojaDtos.FotoNoPainel> imagens = fotos.findByItemIdAndChaveIsNotNullOrderByOrdemAscIdAsc(i.getId())
			.stream()
			.map(f -> new LojaDtos.FotoNoPainel(f.getId(), f.getLegenda(),
					arquivos.url(i.getId(), f.getChave(), ArquivosDaLoja.LARGURAS.getFirst()), arquivos.srcset(i.getId(), f.getChave())))
			.toList();
		List<LojaDtos.OpcaoNoPainel> lista = doItem.stream()
			.map(o -> new LojaDtos.OpcaoNoPainel(o.getId(), o.getOrdem(), o.getRotulo(), o.getDetalhe(), o.getInicio(), o.getVagas(),
					o.getLinkDaSala(), o.isAtiva(), ocupadas.getOrDefault(o.getId(), 0),
					o.isTurma() ? FormatosDaLoja.diaComHora(o.getInicio()) : o.getRotulo()))
			.toList();
		return new LojaDtos.ItemNoPainel(i.getId(), i.getSlug(), i.getNome(), i.getResumo(), i.getPreco(), i.getIcone(), i.getEntrega().name().toLowerCase().replace('_', '-'), i.getRecebe(), i.getQuando(), i.getQuem(),
				i.getLimitePeriodo() == null ? null : i.getLimitePeriodo().name().toLowerCase(), i.getLimiteTexto(), i.getCancelamento(),
				i.getEtapas(), i.getCancelaAte(), i.isAprovacao(), i.getEscolha() == null ? null : i.getEscolha().name().toLowerCase(),
				i.getEstoque(), i.getEdicaoTotal(), i.getEdicaoPeriodo() == null ? null : i.getEdicaoPeriodo().name().toLowerCase(),
				i.getSituacao().name().toLowerCase().replace('_', '-'), i.getAbreEm(), i.getNovoAte(), i.getLinkDeEntrega(), imagens, lista,
				trocas, contas.avisosPorItem().getOrDefault(i.getId(), 0), i.getAtualizadoEm());
	}

	/** Um item novo nasce como rascunho: só o painel vê até publicar. */
	@Transactional
	public LojaDtos.ItemNoPainel criar(LojaDtos.CadastroDoItem c) {
		String slug = limpo(c.slug());
		if (slug == null || slug.length() > 80 || !SLUG.matcher(slug).matches()) {
			throw new RegraNegocioException("Use só letras minúsculas, números e hífens (ex.: livro-do-mentor).").noCampo("slug");
		}
		if (itens.existsBySlug(slug)) {
			throw new RegraNegocioException("Já existe um item com este endereço.").noCampo("slug");
		}
		Instant agora = clock.instant();
		ItemDaLoja item = new ItemDaLoja(slug, agora);
		item.atualizar(cadastro(c), agora);
		return noPainel(itens.save(item));
	}

	@Transactional
	public LojaDtos.ItemNoPainel atualizar(Long id, LojaDtos.CadastroDoItem c) {
		ItemDaLoja item = itens.travar(id).orElseThrow(() -> new NaoEncontradoException("Item não encontrado."));
		item.atualizar(cadastro(c), clock.instant());
		return noPainel(item);
	}

	/** Publicar, deixar em breve, voltar a rascunho ou arquivar. Publicar avisa quem pediu "Avise-me". */
	@Transactional
	public LojaDtos.ItemNoPainel situacao(Long id, String situacao) {
		ItemDaLoja item = itens.travar(id).orElseThrow(() -> new NaoEncontradoException("Item não encontrado."));
		ItemDaLoja.Situacao nova = enumDe(ItemDaLoja.Situacao.class, situacao, "situacao", "Escolha a situação.");
		if (nova == ItemDaLoja.Situacao.PUBLICADO && item.getSituacao() != ItemDaLoja.Situacao.PUBLICADO) {
			conferirParaPublicar(item);
		}
		ItemDaLoja.Situacao antes = item.getSituacao();
		item.mudarSituacao(nova, clock.instant());
		if (nova == ItemDaLoja.Situacao.PUBLICADO && antes != ItemDaLoja.Situacao.PUBLICADO) {
			avisarQuemPediu(item, "publicado:" + RegrasDaLoja.dia(clock.instant()));
		}
		return noPainel(item);
	}

	/** O estoque (vazio: sem controle). Voltar a ter estoque avisa quem pediu "Avise-me". */
	@Transactional
	public LojaDtos.ItemNoPainel estoque(Long id, Integer estoque) {
		if (estoque != null && (estoque < 0 || estoque > 100_000)) {
			throw new RegraNegocioException("O estoque vai de 0 a 100.000 (vazio: sem controle).").noCampo("estoque");
		}
		ItemDaLoja item = itens.travar(id).orElseThrow(() -> new NaoEncontradoException("Item não encontrado."));
		boolean estavaEsgotado = item.getEstoque() != null && item.getEstoque() <= 0;
		item.mudarEstoque(estoque, clock.instant());
		if (estavaEsgotado && (estoque == null || estoque > 0) && item.getSituacao() == ItemDaLoja.Situacao.PUBLICADO) {
			avisarQuemPediu(item, "estoque:" + clock.instant().toEpochMilli());
		}
		return noPainel(item);
	}

	private void avisarQuemPediu(ItemDaLoja item, String quando) {
		for (Long conta : contas.esvaziarAvisos(item.getId())) {
			notificacoes.itemAbriu(conta, item, quando);
		}
	}

	private void conferirParaPublicar(ItemDaLoja item) {
		if (item.getEntrega() == ItemDaLoja.Entrega.NA_HORA && item.getLinkDeEntrega() == null) {
			throw new RegraNegocioException(
					"Um item que abre na hora precisa do link de entrega. Sem ele, a equipe entrega à mão: mude a entrega para \"Com data\".")
				.noCampo("linkDeEntrega");
		}
	}

	private ItemDaLoja.Cadastro cadastro(LojaDtos.CadastroDoItem c) {
		String nome = texto(c.nome(), "nome", "Dê um nome ao item.", 120);
		String resumo = texto(c.resumo(), "resumo", "Escreva o resumo (uma linha, para o cartão).", 240);
		if (c.preco() == null || c.preco() < 1 || c.preco() > 100_000) {
			throw new RegraNegocioException("O preço vai de 1 a 100.000 créditos.").noCampo("preco");
		}
		String icone = limpo(c.icone());
		if (icone == null || !ICONES.contains(icone)) {
			throw new RegraNegocioException("Escolha o ícone.").noCampo("icone");
		}
		ItemDaLoja.Entrega entrega = enumDe(ItemDaLoja.Entrega.class, c.entrega(), "entrega", "Escolha como o item chega.");
		List<String> recebe = linhas(c.recebe());
		if (recebe.isEmpty()) {
			throw new RegraNegocioException("Diga o que a pessoa recebe (uma frase por linha).").noCampo("recebe");
		}
		String quando = texto(c.quando(), "quando", "Diga quando chega.", 240);
		String quem = texto(c.quem(), "quem", "Diga quem entrega.", 160);
		ItemDaLoja.Periodo periodo = c.limitePeriodo() == null || c.limitePeriodo().isBlank() ? null
				: enumDe(ItemDaLoja.Periodo.class, c.limitePeriodo(), "limitePeriodo", "Escolha o limite por pessoa.");
		String limiteTexto = limpo(c.limiteTexto());
		if (periodo != null && limiteTexto == null) {
			throw new RegraNegocioException("Escreva o limite como a pessoa lê (ex.: 1 por trimestre).").noCampo("limiteTexto");
		}
		if (limiteTexto != null && limiteTexto.length() > 120) {
			throw new RegraNegocioException("Use até 120 letras.").noCampo("limiteTexto");
		}
		String cancelamento = texto(c.cancelamento(), "cancelamento", "Diga até quando dá para cancelar.", 240);
		List<String> etapas = linhas(c.etapas());
		if (etapas.size() < 2 || etapas.size() > 6) {
			throw new RegraNegocioException("O pedido tem de 2 a 6 etapas, da troca à entrega (uma por linha).").noCampo("etapas");
		}
		int cancelaAte = c.cancelaAte() == null ? 0 : c.cancelaAte();
		if (cancelaAte < -1 || cancelaAte >= etapas.size() - 1) {
			throw new RegraNegocioException("Escolha até que etapa dá para cancelar.").noCampo("cancelaAte");
		}
		ItemDaLoja.Escolha escolha = c.escolha() == null || c.escolha().isBlank() ? null
				: enumDe(ItemDaLoja.Escolha.class, c.escolha(), "escolha", "Escolha o que a pessoa escolhe na troca.");
		Integer edicao = c.edicaoTotal();
		ItemDaLoja.PeriodoDaEdicao periodoDaEdicao = null;
		if (edicao != null) {
			if (edicao < 1 || edicao > 100_000) {
				throw new RegraNegocioException("A tiragem vai de 1 a 100.000.").noCampo("edicaoTotal");
			}
			periodoDaEdicao = enumDe(ItemDaLoja.PeriodoDaEdicao.class, c.edicaoPeriodo(), "edicaoPeriodo", "Escolha o período da tiragem.");
		}
		String link = limpo(c.linkDeEntrega());
		if (link != null && (link.length() > 500 || !(link.startsWith("https://") || link.startsWith("/portal-lider/")))) {
			throw new RegraNegocioException("Use um link https:// ou um caminho do portal (/portal-lider/…).").noCampo("linkDeEntrega");
		}
		return new ItemDaLoja.Cadastro(nome, resumo, c.preco(), icone, entrega, recebe, quando, quem, periodo, limiteTexto,
				cancelamento, etapas, cancelaAte, Boolean.TRUE.equals(c.aprovacao()), escolha, edicao, periodoDaEdicao, c.abreEm(), c.novoAte(),
				link);
	}

	// ------------------------------------------------------------------ as fotos

	@Transactional
	public LojaDtos.ItemNoPainel enviarFoto(Long id, Map<Integer, byte[]> tamanhos, String legenda) {
		ItemDaLoja item = itens.travar(id).orElseThrow(() -> new NaoEncontradoException("Item não encontrado."));
		if (fotos.countByItemId(id) >= ArquivosDaLoja.MAXIMO_DE_FOTOS) {
			throw new RegraNegocioException("Cada item tem até " + ArquivosDaLoja.MAXIMO_DE_FOTOS + " fotos. Remova uma para enviar outra.");
		}
		String l = texto(legenda, "legenda", "Escreva o que a foto mostra (vira o texto para quem não enxerga).", 160);
		String chave = arquivos.gravar(id, tamanhos);
		int ordem = fotos.findByItemIdAndChaveIsNotNullOrderByOrdemAscIdAsc(id).stream().mapToInt(FotoDoItem::getOrdem).max().orElse(-1) + 1;
		fotos.save(new FotoDoItem(id, ordem, l, chave));
		item.mudarSituacao(item.getSituacao(), clock.instant());
		return noPainel(item);
	}

	@Transactional
	public LojaDtos.ItemNoPainel legenda(Long id, Long fotoId, String legenda) {
		FotoDoItem f = foto(id, fotoId);
		f.mudarLegenda(texto(legenda, "legenda", "Escreva o que a foto mostra.", 160));
		return item(id);
	}

	@Transactional
	public LojaDtos.ItemNoPainel ordenar(Long id, List<Long> ids) {
		List<FotoDoItem> doItem = fotos.findByItemIdAndChaveIsNotNullOrderByOrdemAscIdAsc(id);
		if (ids == null || ids.size() != doItem.size() || !doItem.stream().map(FotoDoItem::getId).collect(Collectors.toSet()).containsAll(ids)) {
			throw new RegraNegocioException("A lista de fotos mudou. Recarregue a página.");
		}
		Map<Long, FotoDoItem> porId = doItem.stream().collect(Collectors.toMap(FotoDoItem::getId, Function.identity()));
		for (int i = 0; i < ids.size(); i++) {
			porId.get(ids.get(i)).mudarOrdem(i);
		}
		return item(id);
	}

	@Transactional
	public LojaDtos.ItemNoPainel removerFoto(Long id, Long fotoId) {
		FotoDoItem f = foto(id, fotoId);
		fotos.delete(f);
		if (f.getChave() != null) {
			arquivos.apagarDepoisDoCommit(id, f.getChave());
		}
		return item(id);
	}

	private FotoDoItem foto(Long itemId, Long fotoId) {
		return fotos.findById(fotoId)
			.filter(f -> f.getItemId().equals(itemId))
			.orElseThrow(() -> new NaoEncontradoException("Foto não encontrada."));
	}

	// ------------------------------------------------------------------ as opções (as turmas e os horários)

	@Transactional
	public LojaDtos.ItemNoPainel criarOpcao(Long id, LojaDtos.CadastroDaOpcao c) {
		ItemDaLoja item = itens.findById(id).orElseThrow(() -> new NaoEncontradoException("Item não encontrado."));
		int ordem = opcoes.findByItemIdOrderByOrdemAscInicioAscIdAsc(id).stream().mapToInt(OpcaoDoItem::getOrdem).max().orElse(-1) + 1;
		OpcaoDoItem o = new OpcaoDoItem(id, ordem);
		preencher(o, item, c);
		opcoes.save(o);
		if (o.isTurma() && o.isAtiva() && item.getSituacao() == ItemDaLoja.Situacao.PUBLICADO) {
			avisarQuemPediu(item, "turma:" + o.getId());
		}
		return noPainel(item);
	}

	@Transactional
	public LojaDtos.ItemNoPainel atualizarOpcao(Long id, Long opcaoId, LojaDtos.CadastroDaOpcao c) {
		ItemDaLoja item = itens.findById(id).orElseThrow(() -> new NaoEncontradoException("Item não encontrado."));
		OpcaoDoItem o = opcao(id, opcaoId);
		preencher(o, item, c);
		return noPainel(item);
	}

	/** Sem pedidos, a opção sai; com pedidos, fica inativa (os pedidos continuam mostrando a turma). */
	@Transactional
	public LojaDtos.ItemNoPainel removerOpcao(Long id, Long opcaoId) {
		ItemDaLoja item = itens.findById(id).orElseThrow(() -> new NaoEncontradoException("Item não encontrado."));
		OpcaoDoItem o = opcao(id, opcaoId);
		boolean temPedidos = pedidos.findAllByOrderByFeitoEmDescIdDesc().stream().anyMatch(p -> opcaoId.equals(p.getOpcaoId()));
		if (temPedidos) {
			o.atualizar(o.getRotulo(), o.getDetalhe(), o.getInicio(), o.getVagas(), o.getLinkDaSala(), false);
		}
		else {
			opcoes.delete(o);
		}
		return noPainel(item);
	}

	private OpcaoDoItem opcao(Long itemId, Long opcaoId) {
		return opcoes.findById(opcaoId)
			.filter(o -> o.getItemId().equals(itemId))
			.orElseThrow(() -> new NaoEncontradoException("Opção não encontrada."));
	}

	private void preencher(OpcaoDoItem o, ItemDaLoja item, LojaDtos.CadastroDaOpcao c) {
		if (item.getEscolha() != ItemDaLoja.Escolha.TURMA) {
			throw new RegraNegocioException("Este item não tem opções: mude o que a pessoa escolhe para \"Turma\".");
		}
		if (c.inicio() == null) {
			throw new RegraNegocioException("Escolha o dia e a hora.").noCampo("inicio");
		}
		if (c.vagas() != null && (c.vagas() < 1 || c.vagas() > 10_000)) {
			throw new RegraNegocioException("As vagas vão de 1 a 10.000 (vazio: sem limite).").noCampo("vagas");
		}
		String link = limpo(c.linkDaSala());
		if (link != null && (link.length() > 500 || !link.startsWith("https://"))) {
			throw new RegraNegocioException("Use um link https:// para a sala.").noCampo("linkDaSala");
		}
		o.atualizar(null, limpo(c.detalhe()), c.inicio(), c.vagas(), link, c.ativa() == null || c.ativa());
	}

	// ------------------------------------------------------------------ os créditos

	@Transactional
	public List<LojaDtos.SaldoDaConta> saldos(String busca) {
		movimentos.darBoasVindas(null, CreditosDaLoja.BOAS_VINDAS);
		String b = busca == null ? "" : busca.strip();
		return contas.saldos(b, ContasDosPontos.PONTOS_POR_CREDITO, 200)
			.stream()
			.map(s -> new LojaDtos.SaldoDaConta(s.contaId(), s.nome(), s.email(), s.saldo(), s.ganhos(), s.trocados()))
			.toList();
	}

	@Transactional
	public LojaDtos.CreditosDaConta creditosDaConta(Long contaId) {
		ContasDaLoja.Conta conta = contas.conta(contaId).orElseThrow(() -> new NaoEncontradoException("Conta não encontrada."));
		creditos.conferirBoasVindas(contaId);
		CreditosDaLoja.Resumo resumo = creditos.resumo(contaId);
		List<CreditosDaLoja.Movimento> lista = new ArrayList<>(creditos.extrato(contaId));
		lista.sort(Comparator.comparing(CreditosDaLoja.Movimento::quando).thenComparing(CreditosDaLoja.Movimento::id).reversed());
		Long empresaId = contas.empresaDoEmail(conta.email());
		String empresa = empresaId == null ? null : empresas.findById(empresaId).map(Empresa::getNome).orElse(null);
		return new LojaDtos.CreditosDaConta(contaId, conta.nome(), conta.email(), empresa, resumo.saldo(), resumo.ganhos(), resumo.trocados(),
				lista.stream().map(LojaDoLider::movimento).toList(), naFila(pedidos.findByContaIdOrderByFeitoEmDescIdDesc(contaId)));
	}

	/** Um ajuste da equipe: entra no extrato com o motivo (o líder vê) e quem fez. */
	@Transactional
	public LojaDtos.CreditosDaConta ajustar(Long contaId, Integer valor, String motivo) {
		contas.conta(contaId).orElseThrow(() -> new NaoEncontradoException("Conta não encontrada."));
		if (valor == null || valor == 0 || Math.abs(valor) > 100_000) {
			throw new RegraNegocioException("Informe quantos créditos (de -100.000 a 100.000, sem zero).").noCampo("valor");
		}
		String m = motivo(motivo);
		contas.travar(contaId);
		if (valor < 0 && creditos.saldo(contaId) + valor < 0) {
			throw new RegraNegocioException("O saldo não pode ficar negativo: a conta tem " + FormatosDaLoja.creditos(creditos.saldo(contaId)) + ".")
				.noCampo("valor");
		}
		PedidosDaLoja.Autor a = autor();
		movimentos.save(new MovimentoDeCreditos(contaId, MovimentoDeCreditos.Tipo.AJUSTE, valor, "Ajuste da equipe", m, null, clock.instant(),
				a.id(), a.nome()));
		return creditosDaConta(contaId);
	}

	// ------------------------------------------------------------------ apoio

	private PedidosDaLoja.Autor autor() {
		Authentication a = SecurityContextHolder.getContext().getAuthentication();
		Long id = a != null && a.getPrincipal() instanceof UsuarioLogado u ? u.getId() : null;
		return new PedidosDaLoja.Autor(id, quem.nome());
	}

	private static String limpo(String texto) {
		if (texto == null) {
			return null;
		}
		String t = texto.strip();
		return t.isEmpty() ? null : t;
	}

	private static String texto(String valor, String campo, String mensagem, int maximo) {
		String v = limpo(valor);
		if (v == null) {
			throw new RegraNegocioException(mensagem).noCampo(campo);
		}
		if (v.length() > maximo) {
			throw new RegraNegocioException("Use até " + maximo + " letras.").noCampo(campo);
		}
		return v;
	}

	private static List<String> linhas(List<String> lista) {
		return lista == null ? List.of() : lista.stream().map(LojaDoPainel::limpo).filter(Objects::nonNull).toList();
	}

	private static <E extends Enum<E>> E enumDe(Class<E> tipo, String valor, String campo, String mensagem) {
		if (valor == null || valor.isBlank()) {
			throw new RegraNegocioException(mensagem).noCampo(campo);
		}
		try {
			return Enum.valueOf(tipo, valor.strip().toUpperCase(Locale.ROOT).replace('-', '_'));
		}
		catch (IllegalArgumentException e) {
			throw new RegraNegocioException(mensagem).noCampo(campo);
		}
	}

	/** O mês de agora, para o resumo (em Brasília). */
	YearMonth mesAtual() {
		return YearMonth.from(clock.instant().atZone(Datas.FUSO));
	}

}
