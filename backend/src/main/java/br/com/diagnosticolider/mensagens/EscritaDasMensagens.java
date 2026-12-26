package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.mensagens.EntradaNasMensagens.Contexto;
import br.com.diagnosticolider.mensagens.MensagensDtos.Contador;
import br.com.diagnosticolider.mensagens.MensagensDtos.ConversaAberta;
import br.com.diagnosticolider.mensagens.MensagensDtos.Escrever;
import br.com.diagnosticolider.mensagens.MensagensDtos.Gravada;
import br.com.diagnosticolider.mensagens.MensagensDtos.Item;
import br.com.diagnosticolider.mensagens.MensagensDtos.Opcoes;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Impedimento;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Parada;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Situacao;

/**
 * Tudo o que a pessoa faz numa conversa. Cada gravação trava a conversa, relê quem pode falar com quem e só então escreve: um
 * bloqueio, uma recusa ou outra mensagem de um instante antes já contam. Mandar a mesma mensagem de novo (a internet caiu no meio)
 * devolve a que já foi gravada.
 */
@Service
class EscritaDasMensagens {

	/** Uma aula conferida: existe e está no ar. aula nula: o conteúdo todo. */
	private record Aula(String conteudo, String aula, Integer segundos) {
	}

	/** O que uma mensagem nova leva, já conferido. dia e fuso: o combinado; resposta: os dois olhares. */
	private record Nova(Guardada.Tipo tipo, String texto, Aula aula, LocalDate dia, ZoneId fuso, String resposta) {
	}

	private final ConversasAbertas abertas;

	private final BancoDasConversas conversas;

	private final BancoDasMensagens mensagens;

	private final BancoDosCombinados combinados;

	private final QuemPodeEscrever quemPode;

	private final LideresDaComunidade lideres;

	private final CatalogoService catalogo;

	private final CifraDasMensagens cifra;

	private final ItensDaLista itens;

	private final EventosDasMensagens eventos;

	private final AvisosDosCombinados avisos;

	private final FimDaGravacao fim;

	private final RitmoDasMensagens ritmo;

	private final EntradaNasMensagens entrada;

	EscritaDasMensagens(ConversasAbertas abertas, BancoDasConversas conversas, BancoDasMensagens mensagens, BancoDosCombinados combinados,
			QuemPodeEscrever quemPode, LideresDaComunidade lideres, CatalogoService catalogo, CifraDasMensagens cifra, ItensDaLista itens,
			EventosDasMensagens eventos, AvisosDosCombinados avisos, FimDaGravacao fim, RitmoDasMensagens ritmo, EntradaNasMensagens entrada) {
		this.abertas = abertas;
		this.conversas = conversas;
		this.mensagens = mensagens;
		this.combinados = combinados;
		this.quemPode = quemPode;
		this.lideres = lideres;
		this.catalogo = catalogo;
		this.cifra = cifra;
		this.itens = itens;
		this.eventos = eventos;
		this.avisos = avisos;
		this.fim = fim;
		this.ritmo = ritmo;
		this.entrada = entrada;
	}

	// ------------------------------------------------------------------ mandar

	/**
	 * Manda uma mensagem. Para quem a pessoa nunca escreveu, ela é um pedido; escrever a quem me pediu para conversar aceita o
	 * pedido.
	 */
	@Transactional
	Gravada escrever(Contexto de, String codigo, Escrever pedido) {
		ritmo.escrever(de.conta());
		UUID chave = Conferencia.chave(pedido.chave());
		Optional<Gravada> repetida = repetida(de, codigo, chave);
		if (repetida.isPresent()) {
			return repetida.get();
		}
		Vista v = abertas.achar(de, codigo);
		if (v.situacao() == Situacao.NOVA) {
			conversas.umPedidoPorVez(de.conta());
		}
		if (v.conversa() == null) {
			v = comecar(v, pedido);
		}
		v = abertas.travada(v);
		// Enquanto esta esperava a vez, a mesma mensagem pode ter chegado por outra chamada.
		repetida = repetida(de, codigo, chave);
		if (repetida.isPresent()) {
			return repetida.get();
		}
		Parada parada = quemPode.parada(v);
		if (parada != null) {
			throw ErrosDasMensagens.impedido(parada);
		}
		Situacao antes = v.situacao();
		Nova nova = conferir(v, pedido, antes == Situacao.NOVA);
		Instant agora = entrada.agora();
		if (antes == Situacao.NOVA) {
			pedir(v, pedido, agora);
		}
		else if (antes == Situacao.PEDIDO_RECEBIDO) {
			conversas.mudarSituacao(v.conversa().id(), Conversa.Situacao.ACEITA, agora);
		}
		Guardada m = gravar(v, chave, nova, antes == Situacao.NOVA ? null : pedido.respondeA(), agora);
		fim.tocar(de, m.conversaId(), RegrasDasMensagens.ESPERA_DO_PUSH);
		return fim.gravou(de, m.conversaId(), m);
	}

	/** A mensagem que este aparelho já mandou com esta chave (a resposta não tinha chegado a ele). */
	private Optional<Gravada> repetida(Contexto de, String codigo, UUID chave) {
		return mensagens.daChave(de.conta(), chave).map(m -> {
			if (!conversas.lado(m.conversaId(), de.conta()).outroCodigo().equals(Conferencia.codigo(codigo))) {
				throw ErrosDasMensagens.conflito("Esta mensagem já foi enviada em outra conversa.");
			}
			return fim.resposta(de, conversas.daId(m.conversaId()), m);
		});
	}

	/** A primeira vez entre os dois. Se a outra pessoa escreveu neste mesmo instante, a conversa é a dela. */
	private Vista comecar(Vista v, Escrever pedido) {
		Parada parada = quemPode.parada(v);
		if (parada != null) {
			throw ErrosDasMensagens.impedido(parada);
		}
		conversas.criar(v.eu(), v.de().eu().codigo(), v.contaDela(), v.codigo(), tema(v, pedido), post(v, pedido), entrada.agora());
		return abertas.daConversa(v.de(), conversas.entre(v.eu(), v.contaDela()).orElseThrow(ErrosDasMensagens::naoEncontrada));
	}

	/** Um pedido onde já houve outro: o que foi apagado não volta, e quem recusou esta pessoa antes não vê o novo. */
	private void pedir(Vista v, Escrever pedido, Instant agora) {
		Conversa c = v.conversa();
		if (c.ultimaSeq() == 0) {
			return;
		}
		boolean recusou = c.situacao() == Conversa.Situacao.RECUSADA && c.pedidaPor(v.eu());
		conversas.limpar(c.id(), v.eu());
		conversas.limpar(c.id(), v.contaDela());
		conversas.recomecar(c.id(), v.eu(), recusou ? Conversa.Situacao.RECUSADA : Conversa.Situacao.PEDIDO, tema(v, pedido), post(v, pedido), agora);
	}

	private String tema(Vista v, Escrever pedido) {
		return pedido.tema() == null ? null : lideres.temaDe(v.contaDela(), pedido.tema()).map(t -> t.length() > 60 ? t.substring(0, 60) : t).orElse(null);
	}

	private Long post(Vista v, Escrever pedido) {
		return lideres.post(pedido.post(), v.eu(), v.contaDela()).orElse(null);
	}

	private Guardada gravar(Vista v, UUID chave, Nova nova, Long respondeA, Instant agora) {
		long eu = v.eu();
		long c = v.conversa().id();
		Long cita = respondeA == null ? null
				: mensagens.uma(c, respondeA, eu, v.lado().limpaAte()).filter(m -> !m.apagada()).map(Guardada::seq).orElse(null);
		BancoDasConversas.Proxima lugar = conversas.proxima(c, true, agora);
		Aula aula = nova.aula();
		Guardada m = new Guardada(c, lugar.seq(), chave, eu, nova.tipo(), cifra.fechar(nova.texto(), CartoesDeMensagem.contexto(c, lugar.seq())),
				cita, aula == null ? null : aula.conteudo(), aula == null ? null : aula.aula(), aula == null ? null : aula.segundos(), null, agora,
				null, null, null, false, lugar.versao());
		mensagens.inserir(m);
		if (nova.tipo() == Guardada.Tipo.COMBINADO) {
			combinados.criar(c, m.seq(), eu, nova.dia(), nova.fuso().getId(), RegrasDasMensagens.perguntarEm(nova.dia(), nova.fuso(), agora), agora);
		}
		if (nova.tipo() == Guardada.Tipo.OLHARES) {
			long olhares = combinados.criarOlhares(c, m.seq(), eu, agora);
			combinados.responderOlhares(olhares, eu, cifra.fechar(nova.resposta(), CartoesDeMensagem.contextoDosOlhares(olhares, eu)), agora);
		}
		conversas.escreveu(c, eu, m.seq());
		return m;
	}

	// ------------------------------------------------------------------ conferir

	private Nova conferir(Vista v, Escrever p, boolean primeiroContato) {
		Guardada.Tipo tipo = switch (p.tipo() == null ? "" : p.tipo()) {
			case "texto" -> Guardada.Tipo.TEXTO;
			case "trecho" -> Guardada.Tipo.TRECHO;
			case "combinado" -> Guardada.Tipo.COMBINADO;
			case "olhares" -> Guardada.Tipo.OLHARES;
			default -> throw ErrosDasMensagens.invalido("Este tipo de mensagem não existe. Atualize a página e tente de novo.", "tipo");
		};
		if (primeiroContato) {
			if (tipo != Guardada.Tipo.TEXTO) {
				throw ErrosDasMensagens.invalido("O primeiro contato é uma mensagem de texto. O resto vem depois que a pessoa aceitar.", "tipo");
			}
			return new Nova(tipo, Conferencia.primeiroContato(p.texto()), null, null, null, null);
		}
		Nova nova = switch (tipo) {
			case TEXTO -> new Nova(tipo, Conferencia.texto(p.texto(), "texto", RegrasDasMensagens.TEXTO, "Escreva a mensagem."), null, null, null, null);
			case TRECHO -> new Nova(tipo, Conferencia.opcional(p.texto(), "texto", RegrasDasMensagens.TEXTO), aula(p, true), null, null, null);
			case COMBINADO -> combinado(v, p);
			case OLHARES -> new Nova(tipo, Conferencia.texto(p.texto(), "texto", RegrasDasMensagens.PERGUNTA_DOS_OLHARES, "Escreva a pergunta."),
					aula(p, true), null, null,
					Conferencia.texto(p.resposta(), "resposta", RegrasDasMensagens.RESPOSTA_DOS_OLHARES, "Responda você também, para as duas respostas abrirem juntas."));
			case COMO_FOI -> throw new IllegalStateException("\"Como foi?\" responde a um combinado");
		};
		Conferencia.links(v.de().geral(), nova.texto(), "texto");
		Conferencia.links(v.de().geral(), nova.resposta(), "resposta");
		if (tipo == Guardada.Tipo.COMBINADO || tipo == Guardada.Tipo.OLHARES) {
			Conferencia.semOfensa(nova.texto(), "texto");
			Conferencia.semOfensa(nova.resposta(), "resposta");
		}
		return nova;
	}

	private Nova combinado(Vista v, Escrever p) {
		String texto = Conferencia.texto(p.texto(), "texto", RegrasDasMensagens.TEXTO_DO_COMBINADO, "Escreva o que você vai fazer.");
		ZoneId fuso = Conferencia.fuso(p.fuso());
		LocalDate dia = Conferencia.dia(p.dia(), fuso, v.de().agora());
		if (combinados.abertos(v.conversa().id(), v.eu()) >= RegrasDasMensagens.COMBINADOS_ABERTOS) {
			throw ErrosDasMensagens.conflito("Você já tem " + RegrasDasMensagens.COMBINADOS_ABERTOS
					+ " combinados abertos nesta conversa. Conte como foi um deles antes de fazer outro.");
		}
		return new Nova(Guardada.Tipo.COMBINADO, texto, aula(p, false), dia, fuso, null);
	}

	private Aula aula(Escrever p, boolean precisa) {
		String conteudo = Conferencia.codigo(p.conteudo());
		String aula = Conferencia.codigo(p.aula());
		if (conteudo.isEmpty()) {
			if (precisa) {
				throw ErrosDasMensagens.invalido("Escolha a aula.", "aula");
			}
			return null;
		}
		if (aula.isEmpty()) {
			return catalogo.citavel(conteudo).map(c -> new Aula(c.id(), null, null)).orElseThrow(EscritaDasMensagens::foraDoAr);
		}
		Integer segundos = p.segundos() == null || p.segundos() < 0 || p.segundos() > RegrasDasMensagens.SEGUNDOS_MAXIMO ? null : p.segundos();
		return catalogo.aulaCitavel(conteudo, aula).map(a -> new Aula(a.conteudo(), a.aula(), segundos)).orElseThrow(EscritaDasMensagens::foraDoAr);
	}

	private static RuntimeException foraDoAr() {
		return ErrosDasMensagens.invalido("Esta aula não está mais no ar. Escolha outra.", "aula");
	}

	// ------------------------------------------------------------------ mudar o que já foi mandado

	/** Corrige um texto meu, até 15 minutos depois de mandar (o do pedido também, com as regras do primeiro contato). */
	@Transactional
	Gravada editar(Contexto de, String codigo, long seq, String texto) {
		ritmo.mexer(de.conta());
		Vista v = abertas.travada(abertas.acharComMensagens(de, codigo));
		Guardada m = minha(v, seq);
		if (m.apagada()) {
			throw ErrosDasMensagens.conflito("Esta mensagem foi apagada.");
		}
		if (m.tipo() != Guardada.Tipo.TEXTO) {
			throw ErrosDasMensagens.conflito("Só dá para editar uma mensagem de texto.");
		}
		Instant agora = entrada.agora();
		if (!m.criadaEm().plus(RegrasDasMensagens.EDITAR_ATE).isAfter(agora)) {
			throw ErrosDasMensagens.conflito("Já passaram " + RegrasDasMensagens.EDITAR_ATE.toMinutes() + " minutos: esta mensagem não muda mais.");
		}
		Parada parada = quemPode.parada(v);
		boolean pedido = parada != null && parada.impedimento() == Impedimento.ESPERANDO;
		if (parada != null && !pedido) {
			throw ErrosDasMensagens.impedido(parada);
		}
		String novo = pedido ? Conferencia.primeiroContato(texto) : Conferencia.texto(texto, "texto", RegrasDasMensagens.TEXTO, "Escreva a mensagem.");
		Conferencia.links(de.geral(), novo, "texto");
		String contexto = CartoesDeMensagem.contexto(m.conversaId(), seq);
		if (novo.equals(cifra.abrir(m.texto(), contexto))) {
			return fim.resposta(de, v.conversa(), m);
		}
		if (mensagens.edicoes(m.conversaId(), seq) >= RegrasDasMensagens.EDICOES) {
			throw ErrosDasMensagens.conflito("Você já mudou esta mensagem muitas vezes. Se precisar, mande outra.");
		}
		mensagens.editar(m.conversaId(), seq, cifra.fechar(novo, contexto), conversas.subirVersao(m.conversaId(), null), agora,
				agora.plus(RegrasDasMensagens.APAGADA_GUARDADA_POR));
		return fim.gravou(de, m.conversaId(), relida(v, seq));
	}

	/** Apaga para os dois, a qualquer hora (mesmo com a conversa parada). Apagar o pedido que ainda espera desfaz o pedido. */
	@Transactional
	Gravada apagar(Contexto de, String codigo, long seq) {
		ritmo.mexer(de.conta());
		Vista v = abertas.travada(abertas.acharComMensagens(de, codigo));
		Guardada m = minha(v, seq);
		if (m.apagada()) {
			return fim.resposta(de, v.conversa(), m);
		}
		apagar(m, entrada.agora());
		Conversa c = v.conversa();
		if (v.situacao() == Situacao.PEDIDO_ENVIADO) {
			conversas.apagouOPedido(c.id(), entrada.agora());
			if (c.situacao() == Conversa.Situacao.PEDIDO && v.contaDela() != null) {
				eventos.lista(v.contaDela());
			}
		}
		return fim.gravou(de, c.id(), relida(v, seq));
	}

	/**
	 * Com a conversa travada: some para os dois, com o cartão dela. O que foi escrito fica guardado por uns dias, só para uma denúncia
	 * (as respostas dos dois olhares também: elas saem com a limpeza).
	 */
	void apagar(Guardada m, Instant agora) {
		mensagens.apagar(m.conversaId(), m.seq(), conversas.subirVersao(m.conversaId(), null), agora,
				m.temConteudo() ? agora.plus(RegrasDasMensagens.APAGADA_GUARDADA_POR) : null);
		if (m.tipo() == Guardada.Tipo.COMBINADO) {
			// O combinado antes do aviso, na ordem de quem pergunta "Como foi?": ao contrário, um esperaria o outro.
			List<Long> ids = combinados.dasMensagens(m.conversaId(), List.of(m.seq())).values().stream().map(Combinado::id).toList();
			combinados.apagar(m.conversaId(), m.seq());
			ids.forEach(avisos::resolvido);
		}
	}

	/** Reage, troca a reação ou tira (nulo). Reagir não leva a conversa para o alto nem toca o celular de ninguém. */
	@Transactional
	Gravada reagir(Contexto de, String codigo, long seq, String reacao) {
		ritmo.mexer(de.conta());
		if (reacao != null && !RegrasDasMensagens.REACOES.contains(reacao)) {
			throw ErrosDasMensagens.invalido("Escolha uma das reações da lista.", "reacao");
		}
		Vista v = abertas.travada(abertas.acharComMensagens(de, codigo));
		Guardada m = mensagens.uma(v.conversa().id(), seq, v.eu(), v.lado().limpaAte())
			.orElseThrow(() -> ErrosDasMensagens.naoEncontrada(RegrasDasMensagens.MENSAGEM_NAO_ENCONTRADA));
		Parada parada = quemPode.parada(v);
		if (parada != null) {
			throw ErrosDasMensagens.impedido(parada);
		}
		if (v.situacao() != Situacao.ACEITA) {
			throw ErrosDasMensagens.conflito("Aceite o pedido para reagir.");
		}
		if (m.apagada()) {
			throw ErrosDasMensagens.conflito("Esta mensagem foi apagada.");
		}
		long versao = conversas.subirVersao(m.conversaId(), null);
		mensagens.reagir(m.conversaId(), seq, v.eu(), reacao, entrada.agora());
		mensagens.tocar(m.conversaId(), seq, versao);
		return fim.gravou(de, m.conversaId(), relida(v, seq));
	}

	private Guardada minha(Vista v, long seq) {
		Guardada m = mensagens.uma(v.conversa().id(), seq, v.eu(), v.lado().limpaAte())
			.orElseThrow(() -> ErrosDasMensagens.naoEncontrada(RegrasDasMensagens.MENSAGEM_NAO_ENCONTRADA));
		if (!m.de(v.eu())) {
			throw ErrosDasMensagens.proibido("Só quem escreveu muda uma mensagem.");
		}
		return m;
	}

	private Guardada relida(Vista v, long seq) {
		return mensagens.uma(v.conversa().id(), seq, v.eu(), 0).orElseThrow();
	}

	// ------------------------------------------------------------------ o pedido

	/** Aceita conversar. Quem pediu fica sabendo, e o celular dele toca se a outra pessoa não escrever em seguida. */
	@Transactional
	ConversaAberta aceitar(Contexto de, String codigo) {
		ritmo.mexer(de.conta());
		Vista v = abertas.travada(abertas.acharComMensagens(de, codigo));
		if (v.situacao() == Situacao.ACEITA) {
			return abertas.abrir(v);
		}
		if (v.situacao() != Situacao.PEDIDO_RECEBIDO) {
			throw ErrosDasMensagens.conflito("Este pedido não está mais aqui.");
		}
		Parada parada = quemPode.parada(v);
		if (parada != null) {
			throw ErrosDasMensagens.impedido(parada);
		}
		long c = v.conversa().id();
		Instant agora = entrada.agora();
		conversas.mudarSituacao(c, Conversa.Situacao.ACEITA, agora);
		conversas.subirVersao(c, agora);
		conversas.novidade(c, v.contaDela(), Lado.ACEITOU);
		fim.mudou(de, c);
		fim.tocar(de, c, RegrasDasMensagens.ESPERA_DO_ACEITE);
		return abertas.abrir(abertas.daConversa(de, conversas.daId(c)));
	}

	/** "Agora não": o pedido sai da minha lista, e quem pediu não fica sabendo. */
	@Transactional
	void recusar(Contexto de, String codigo) {
		ritmo.mexer(de.conta());
		Vista v = abertas.travada(abertas.acharComMensagens(de, codigo));
		if (v.situacao() == Situacao.ACEITA) {
			throw ErrosDasMensagens.conflito("Vocês já estão conversando. Se quiser parar, bloqueie ou limpe a conversa.");
		}
		if (v.situacao() == Situacao.PEDIDO_RECEBIDO && v.conversa().situacao() == Conversa.Situacao.PEDIDO) {
			conversas.mudarSituacao(v.conversa().id(), Conversa.Situacao.RECUSADA, entrada.agora());
			conversas.leu(v.conversa().id(), v.eu(), v.conversa().ultimaSeq());
			eventos.lista(v.eu());
		}
	}

	// ------------------------------------------------------------------ o meu lado

	/** Li até aqui. A outra pessoa só fica sabendo se as duas mostram quando leram. */
	@Transactional
	Contador ler(Contexto de, String codigo, long ate) {
		Vista v = abertas.acharComMensagens(de, codigo);
		long c = v.conversa().id();
		boolean ve = v.situacao() != Situacao.PEDIDO_RECEBIDO || de.ajuste().escolheu();
		boolean mudou = ve && conversas.leu(c, v.eu(), ate);
		Contador contador = itens.contador(v.eu(), de.ajuste(), de.agora());
		if (mudou) {
			long lida = conversas.lado(c, v.eu()).lidaAte();
			eventos.li(v.eu(), v.codigo(), lida, itens.daConversa(v.eu(), de.ajuste(), c).orElse(null), contador);
			// Com as minhas mensagens desligadas, a outra pessoa não vê que eu li: para ela, eu só não estou recebendo.
			if (abertas.lidaPelaOutra(v) != null && QuemPodeEscrever.recebe(de.eu().mentor(), de.ajuste(), de.agora())) {
				eventos.leram(v.contaDela(), conversas.lado(c, v.contaDela()).outroCodigo(), lida);
			}
		}
		return contador;
	}

	/** Silenciar, fixar, arquivar ou marcar como não lida: só do meu lado. */
	@Transactional
	Item opcoes(Contexto de, String codigo, Opcoes o) {
		ritmo.mexer(de.conta());
		Vista v = abertas.acharComMensagens(de, codigo);
		long c = v.conversa().id();
		conversas.opcoes(c, v.eu(), o.silenciada(), o.fixada(), o.arquivada(), o.naoLida(), de.agora());
		if (Boolean.FALSE.equals(o.naoLida())) {
			conversas.leu(c, v.eu(), v.conversa().ultimaSeq());
		}
		Item item = itens.sempre(v);
		eventos.li(v.eu(), v.codigo(), conversas.lado(c, v.eu()).lidaAte(), item, itens.contador(v.eu(), de.ajuste(), de.agora()));
		return item;
	}

	/** "Limpar para mim": o que veio até agora some só para mim, em todos os meus aparelhos. */
	@Transactional
	void limpar(Contexto de, String codigo) {
		ritmo.mexer(de.conta());
		Vista v = abertas.acharComMensagens(de, codigo);
		conversas.limpar(v.conversa().id(), v.eu());
		eventos.lista(v.eu());
	}

	/** O que a pessoa começou a escrever e não mandou, para continuar em outro aparelho (vazio: tira). Antes do primeiro contato, não guarda. */
	@Transactional
	void rascunho(Contexto de, String codigo, String texto) {
		ritmo.mexer(de.conta());
		Vista v = abertas.achar(de, codigo);
		if (v.conversa() == null) {
			return;
		}
		String t = texto == null || texto.isBlank() ? null : texto.length() > RegrasDasMensagens.TEXTO ? texto.substring(0, RegrasDasMensagens.TEXTO) : texto;
		long c = v.conversa().id();
		conversas.rascunho(c, v.eu(), cifra.fechar(t, CartoesDeMensagem.contextoDoRascunho(c, v.eu())));
	}

}
