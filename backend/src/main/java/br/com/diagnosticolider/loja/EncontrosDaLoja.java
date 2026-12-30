package br.com.diagnosticolider.loja;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.MundoDoPainel;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;

/**
 * Os encontros ao vivo da Loja: o que acontece com quem tem vaga quando a equipe muda a data, põe o link da sala ou cancela a turma, os
 * lembretes, o fim do encontro e a agenda da equipe.
 *
 * Quem tem vaga nunca descobre uma mudança sozinho: toda mudança vai para o sino e para o e-mail, com o arquivo de agenda novo. Um encontro
 * que não acontece devolve os créditos na hora, sem ninguém precisar pedir.
 */
@Component
class EncontrosDaLoja {

	/** O pedido é dado como realizado algum tempo depois do fim: o encontro que passa da hora não some de Meus pedidos no meio. */
	static final Duration CONCLUI_DEPOIS = Duration.ofHours(2);

	/** O lembrete da véspera sai um dia antes; o da hora, uma hora antes. */
	static final Duration VESPERA = Duration.ofHours(24);

	static final Duration UMA_HORA = Duration.ofHours(1);

	/** A agenda da equipe mostra os encontros dos últimos dias, além dos próximos. */
	private static final Duration PASSADOS = Duration.ofDays(30);

	private final ItemDaLojaRepository itens;

	private final FotoDoItemRepository fotos;

	private final OpcaoDoItemRepository opcoes;

	private final PedidoDaLojaRepository pedidos;

	private final ContasDaLoja contas;

	private final PedidosDaLoja operacoes;

	private final ArquivosDaLoja arquivos;

	private final NotificacoesDaLoja notificacoes;

	private final AviseMe aviseMe;

	private final Clock clock;

	EncontrosDaLoja(ItemDaLojaRepository itens, FotoDoItemRepository fotos, OpcaoDoItemRepository opcoes, PedidoDaLojaRepository pedidos,
			ContasDaLoja contas, PedidosDaLoja operacoes, ArquivosDaLoja arquivos, NotificacoesDaLoja notificacoes, AviseMe aviseMe,
			Clock clock) {
		this.itens = itens;
		this.fotos = fotos;
		this.opcoes = opcoes;
		this.pedidos = pedidos;
		this.contas = contas;
		this.operacoes = operacoes;
		this.arquivos = arquivos;
		this.notificacoes = notificacoes;
		this.aviseMe = aviseMe;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ os textos

	/** A turma como o pedido guarda: "Turma de quinta, 14 de janeiro, às 19h" (ou "Horário de…", com uma vaga só). */
	static String escolhida(OpcaoDoItem turma) {
		return (turma.isASos() ? "Horário de " : "Turma de ") + FormatosDaLoja.diaComHora(turma.getInicio());
	}

	/** O que a pessoa precisa saber da sala, conforme quanto falta. */
	static String daSala(OpcaoDoItem turma, Instant agora) {
		if (turma.getInicio().minus(RegrasDaLoja.SALA_ABRE_ANTES).isAfter(agora)) {
			return "O link da sala chega um dia antes, por e-mail e em Meus pedidos.";
		}
		return turma.getLinkDaSala() == null ? "A equipe manda o link da sala por aqui, antes do início." : "O link da sala está em Meus pedidos.";
	}

	NotificacoesDaLoja.Convite convite(PedidoDaLoja p, ItemDaLoja item, OpcaoDoItem turma, Instant agora) {
		AgendaDoEncontro agenda = operacoes.agenda(p, item, turma);
		return new NotificacoesDaLoja.Convite(agenda.google(), operacoes.arquivoDaAgenda(p), agenda.ics(agora));
	}

	// ------------------------------------------------------------------ a equipe mexe na turma

	/** A data mudou: cada pessoa com vaga recebe a de antes e a nova, e pode cancelar até a hora do encontro. */
	void remarcar(ItemDaLoja item, OpcaoDoItem turma, PedidosDaLoja.Autor autor) {
		Instant agora = clock.instant();
		String agoraE = FormatosDaLoja.diaComHora(turma.getInicio());
		for (PedidoDaLoja p : comVaga(turma)) {
			String antes = semRotulo(p.getOpcaoTexto());
			p.remarcar(escolhida(turma));
			operacoes.evento(p, EventoDoPedido.Tipo.REMARCADO, p.getEtapa(), "Data mudada: de " + antes + " para " + agoraE, agora, autor);
			if (!p.isAguardaAprovacao()) {
				p.prever(turma.getInicio());
			}
			notificacoes.sino(p, "remarcado:" + p.getRemarcacoes(), "Mudou a data: " + p.getItemNome(),
					"Agora é " + agoraE + ". Antes era " + antes + ". Se não der para você, cancele em Meus pedidos: os créditos voltam na hora.");
			notificacoes.email(contas.conta(p.getContaId()).orElse(null), p, "Mudou a data: " + p.getItemNome(), "O encontro mudou de data",
					"A equipe mudou a data deste encontro, e a sua vaga continua garantida na data nova. Se não der para você, cancele em Meus pedidos até a "
							+ "hora do encontro: os créditos voltam na hora.",
					List.of("Agora: " + agoraE, "Antes: " + antes), null, null, convite(p, item, turma, agora));
		}
	}

	/**
	 * O link da sala chegou ou mudou. Antes da véspera ninguém precisa saber (o lembrete leva o link certo); a partir dela, quem tem vaga
	 * recebe o novo.
	 */
	void salaMudou(OpcaoDoItem turma, boolean primeira) {
		Instant agora = clock.instant();
		Instant inicio = turma.getInicio();
		if (turma.getLinkDaSala() == null || inicio.minus(RegrasDaLoja.SALA_ABRE_ANTES).isAfter(agora) || inicio.isBefore(agora.minus(UMA_HORA))) {
			return;
		}
		String quando = NotificacoesDaLoja.maiuscula(FormatosDaLoja.diaComHora(inicio));
		for (PedidoDaLoja p : comVaga(turma)) {
			if (p.isAguardaAprovacao()) {
				continue;
			}
			String titulo = (primeira ? "O link da sala chegou: " : "O link da sala mudou: ") + p.getItemNome();
			notificacoes.sino(p, "sala:" + agora.getEpochSecond(), titulo, quando + ". Entre por Meus pedidos.");
			notificacoes.email(contas.conta(p.getContaId()).orElse(null), p, titulo, primeira ? "O link da sala chegou" : "O link da sala mudou",
					primeira ? "Na hora marcada, entre pelo botão abaixo." : "Use este no lugar do que você recebeu antes.", List.of(quando),
					"Entrar na sala", turma.getLinkDaSala());
		}
	}

	/** A turma não vai acontecer: os créditos voltam para todo mundo, e cada pessoa recebe o motivo. */
	void cancelar(ItemDaLoja item, OpcaoDoItem turma, String motivo, PedidosDaLoja.Autor autor) {
		Instant agora = clock.instant();
		String quando = FormatosDaLoja.diaComHora(turma.getInicio());
		for (PedidoDaLoja p : comVaga(turma)) {
			desfazer(p, item, motivo, agora, autor, "Encontro cancelado: " + p.getItemNome(), "Seus créditos voltaram. " + motivo, "O encontro foi cancelado",
					"Este encontro não vai acontecer, e os seus " + FormatosDaLoja.creditos(p.getPreco()) + " já voltaram para o seu saldo.",
					List.of("Seria " + quando, "Motivo: " + motivo));
		}
		turma.cancelar(agora, motivo);
	}

	private void desfazer(PedidoDaLoja p, ItemDaLoja item, String motivo, Instant agora, PedidosDaLoja.Autor autor, String titulo, String sino,
			String tituloDoEmail, String texto, List<String> linhas) {
		p.cancelar(agora, motivo);
		operacoes.evento(p, EventoDoPedido.Tipo.CANCELADO, p.getEtapa(), motivo, agora, autor);
		operacoes.devolver(p, "Pedido " + p.getNumero() + " cancelado pela equipe", agora, autor);
		notificacoes.sino(p, "cancelado", titulo, sino);
		notificacoes.email(contas.conta(p.getContaId()).orElse(null), p, titulo, tituloDoEmail, texto, linhas, "Ver outras datas",
				"/portal-lider/loja/" + item.getSlug());
	}

	/** Alguém cancelou a vaga de uma turma que estava cheia: quem pediu "Avise-me" fica sabendo, e continua na lista. */
	void vagaLivre(ItemDaLoja item, OpcaoDoItem turma, boolean teste) {
		Instant agora = clock.instant();
		if (teste || item == null || turma == null || !turma.isTurma() || turma.getVagas() == null || !RegrasDaLoja.turmaAberta(turma, agora)
				|| !aviseMe.pedidosAbertos()) {
			return;
		}
		int ocupadas = pedidos.ocupadas(List.of(turma.getId()), false).stream().mapToInt(r -> ((Number) r[1]).intValue()).sum();
		if (ocupadas == turma.getVagas() - 1) {
			notificacoes.vagaAberta(contas.contas(contas.quemPediuAviso(item.getId())).values(), item, turma, RegrasDaLoja.dia(agora));
		}
	}

	private List<PedidoDaLoja> comVaga(OpcaoDoItem turma) {
		return pedidos.abertosDaOpcao(turma.getId()).stream().map(id -> pedidos.travar(id).orElse(null)).filter(p -> p != null && p.isAberto()).toList();
	}

	/** "Turma de quinta, 14 de janeiro, às 19h" vira "quinta, 14 de janeiro, às 19h". */
	static String semRotulo(String escolhida) {
		return escolhida == null ? "outro dia" : escolhida.replaceFirst("^(Turma|Horário) de ", "");
	}

	// ------------------------------------------------------------------ os lembretes e o fim (AgendadorDaLoja)

	/** Um dia antes: a data, a hora e o link da sala. */
	@Transactional
	public void lembrarDaVespera(Long id) {
		Instant agora = clock.instant();
		comTurma(id).ifPresent(c -> {
			c.pedido().lembrar(agora);
			lembrete(c, "lembrete", FormatosDaLoja.quandoE(c.turma().getInicio(), agora) + ": " + c.pedido().getItemNome(), "Está chegando",
					"Sua vaga está garantida. Guarde o horário e, na hora marcada, entre pelo botão abaixo.", agora);
		});
	}

	/** Uma hora antes. */
	@Transactional
	public void lembrarDaHora(Long id) {
		Instant agora = clock.instant();
		comTurma(id).ifPresent(c -> {
			c.pedido().lembrarDaHora(agora);
			String hora = FormatosDaLoja.hora(c.turma().getInicio());
			lembrete(c, "hora", "Começa " + hora + ": " + c.pedido().getItemNome(), "Falta pouco",
					"O encontro começa " + hora + ". Entre alguns minutos antes para testar o som.", agora);
		});
	}

	private void lembrete(ComTurma c, String evento, String titulo, String tituloDoEmail, String texto, Instant agora) {
		PedidoDaLoja p = c.pedido();
		String quando = NotificacoesDaLoja.maiuscula(FormatosDaLoja.diaComHora(c.turma().getInicio()));
		String link = c.turma().getLinkDaSala();
		// A chave leva a data: a turma remarcada tem os seus próprios lembretes.
		notificacoes.sino(p, evento + ":" + p.getRemarcacoes(), titulo, quando + ". " + daSala(c.turma(), agora));
		List<String> linhas = new ArrayList<>(List.of(quando));
		if (link == null) {
			linhas.add("A equipe manda o link da sala antes do início.");
		}
		notificacoes.email(contas.conta(p.getContaId()).orElse(null), p, titulo, tituloDoEmail,
				link == null ? "Sua vaga está garantida, e o link da sala ainda vai chegar." : texto, linhas, link == null ? null : "Entrar na sala", link,
				convite(p, c.item(), c.turma(), agora));
	}

	/** O encontro acabou: o pedido fica como realizado, sem ninguém da equipe precisar passar um por um. */
	@Transactional
	public void realizar(Long id) {
		Instant agora = clock.instant();
		comTurma(id).ifPresent(c -> {
			if (RegrasDaLoja.fim(c.turma().getInicio(), c.item() == null ? null : c.item().getDuracaoMin()).plus(CONCLUI_DEPOIS).isAfter(agora)) {
				return;
			}
			PedidoDaLoja p = c.pedido();
			p.realizar(agora);
			operacoes.evento(p, EventoDoPedido.Tipo.ETAPA, p.getEtapa(), p.getEtapas().get(p.getEtapa()), agora, PedidosDaLoja.Autor.SISTEMA);
		});
	}

	/** O encontro começou, e a equipe não confirmou o pedido: a pessoa não foi, e os créditos voltam. */
	@Transactional
	public void devolverSemConfirmacao(Long id) {
		Instant agora = clock.instant();
		PedidoDaLoja p = pedidos.travar(id).filter(x -> x.isAberto() && x.isAguardaAprovacao()).orElse(null);
		ItemDaLoja item = p == null ? null : itens.findById(p.getItemId()).orElse(null);
		if (item == null) {
			return;
		}
		String motivo = "A equipe não confirmou o pedido antes do encontro.";
		desfazer(p, item, motivo, agora, PedidosDaLoja.Autor.SISTEMA, "Pedido cancelado: " + p.getItemNome(),
				"A sua vaga não foi confirmada a tempo, e os seus créditos voltaram.", "A sua vaga não foi confirmada a tempo",
				"A equipe não confirmou este pedido antes do encontro. Os seus " + FormatosDaLoja.creditos(p.getPreco()) + " já voltaram para o seu saldo.",
				List.of("Era " + semRotulo(p.getOpcaoTexto())));
	}

	/** Um pedido em andamento e confirmado, com a turma dele. */
	private record ComTurma(PedidoDaLoja pedido, ItemDaLoja item, OpcaoDoItem turma) {
	}

	private Optional<ComTurma> comTurma(Long id) {
		PedidoDaLoja p = pedidos.travar(id).filter(x -> x.isAberto() && !x.isAguardaAprovacao() && x.getOpcaoId() != null).orElse(null);
		OpcaoDoItem turma = p == null ? null : opcoes.findById(p.getOpcaoId()).filter(OpcaoDoItem::isTurma).orElse(null);
		return turma == null ? Optional.empty() : Optional.of(new ComTurma(p, itens.findById(p.getItemId()).orElse(null), turma));
	}

	// ------------------------------------------------------------------ o arquivo de agenda

	/** O arquivo de agenda de um pedido em andamento (vazio: o código não existe, ou o pedido foi desfeito). */
	@Transactional(readOnly = true)
	public Optional<String> arquivo(UUID codigo) {
		PedidoDaLoja p = pedidos.findByAgenda(codigo).filter(x -> !x.isDesfeito() && x.getOpcaoId() != null).orElse(null);
		OpcaoDoItem turma = p == null ? null : opcoes.findById(p.getOpcaoId()).filter(OpcaoDoItem::isTurma).orElse(null);
		return turma == null ? Optional.empty()
				: Optional.of(operacoes.agenda(p, itens.findById(p.getItemId()).orElse(null), turma).ics(clock.instant()));
	}

	// ------------------------------------------------------------------ a agenda da equipe

	/** Os encontros dos últimos 30 dias e os próximos, do mais antigo para o mais novo. */
	@Transactional(readOnly = true)
	public List<LojaDtos.EncontroNoPainel> agendaDaEquipe() {
		return noPainel(opcoes.comInicioDesde(clock.instant().minus(PASSADOS)));
	}

	/** Um encontro e quem vai: primeiro quem tem a vaga confirmada, na ordem do pedido. */
	@Transactional(readOnly = true)
	public LojaDtos.QuemVai quemVai(Long opcao) {
		OpcaoDoItem turma = opcoes.findById(opcao).filter(OpcaoDoItem::isTurma).orElseThrow(() -> new NaoEncontradoException("Encontro não encontrado."));
		boolean teste = MundoDoPainel.teste();
		List<PedidoDaLoja> lista = pedidos.daOpcao(opcao, teste);
		Map<Long, ContasDaLoja.Conta> porConta = contas.contas(lista.stream().map(PedidoDaLoja::getContaId).distinct().toList());
		List<LojaDtos.Participante> pessoas = lista.stream()
			.sorted(Comparator.comparing(PedidoDaLoja::isDesfeito).thenComparing(PedidoDaLoja::isAguardaAprovacao).thenComparing(PedidoDaLoja::getFeitoEm))
			.map(p -> {
				ContasDaLoja.Conta c = porConta.get(p.getContaId());
				return new LojaDtos.Participante(p.getNumero(), c == null ? "Conta apagada" : c.nome(), c == null ? null : c.email(), p.getFeitoEm(),
						PedidosDaLoja.situacao(p), p.isAguardaAprovacao(), levar(p));
			})
			.toList();
		return new LojaDtos.QuemVai(noPainel(List.of(turma)).getFirst(), pessoas);
	}

	private List<LojaDtos.EncontroNoPainel> noPainel(List<OpcaoDoItem> turmas) {
		if (turmas.isEmpty()) {
			return List.of();
		}
		boolean teste = MundoDoPainel.teste();
		List<Long> ids = turmas.stream().map(OpcaoDoItem::getId).toList();
		Map<Long, Integer> ocupadas = new HashMap<>();
		pedidos.ocupadas(ids, teste).forEach(r -> ocupadas.put((Long) r[0], ((Number) r[1]).intValue()));
		Map<Long, Integer> aguardando = new HashMap<>();
		pedidos.aguardando(ids, teste).forEach(r -> aguardando.put((Long) r[0], ((Number) r[1]).intValue()));
		List<Long> doItem = turmas.stream().map(OpcaoDoItem::getItemId).distinct().toList();
		Map<Long, ItemDaLoja> porItem = itens.findAllById(doItem).stream().collect(Collectors.toMap(ItemDaLoja::getId, Function.identity()));
		Map<Long, FotoDoItem> primeiras = new HashMap<>();
		fotos.findByItemIdInAndChaveIsNotNullOrderByOrdemAscIdAsc(doItem).forEach(f -> primeiras.putIfAbsent(f.getItemId(), f));
		return turmas.stream().map(o -> {
			ItemDaLoja item = porItem.get(o.getItemId());
			FotoDoItem foto = primeiras.get(o.getItemId());
			return new LojaDtos.EncontroNoPainel(o.getId(), o.getItemId(), item.getNome(),
					foto == null ? null : arquivos.url(item.getId(), foto.getChave(), ArquivosDaLoja.LARGURAS.getFirst()), o.getInicio(),
					RegrasDaLoja.fim(o.getInicio(), item.getDuracaoMin()), FormatosDaLoja.diaComHora(o.getInicio()), o.getVagas(),
					ocupadas.getOrDefault(o.getId(), 0), aguardando.getOrDefault(o.getId(), 0), o.getLinkDaSala(), o.isAtiva(), o.getCanceladaEm(),
					o.getMotivo());
		}).toList();
	}

	// ------------------------------------------------------------------ o que a pessoa quer levar

	private static final String LEVAR = "Para o encontro: “";

	/** O que a pessoa escreveu no pedido, como ele fica guardado (e como ela lê em Meus pedidos). */
	static String paraOEncontro(String texto) {
		return LEVAR + texto + "”";
	}

	/** Só o que a pessoa escreveu (nulo: nada). */
	static String levar(PedidoDaLoja p) {
		String t = p.getEscolhaTexto();
		return t == null || !t.startsWith(LEVAR) ? null : t.substring(LEVAR.length(), t.length() - 1);
	}

}
