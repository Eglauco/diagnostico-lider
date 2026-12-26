package br.com.diagnosticolider.mensagens;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.comunidade.TermosDaBusca;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoNoMapa;
import br.com.diagnosticolider.mensagens.BancoDasConversas.NaLista;
import br.com.diagnosticolider.mensagens.EntradaNasMensagens.Contexto;
import br.com.diagnosticolider.mensagens.MensagensDtos.Achada;
import br.com.diagnosticolider.mensagens.MensagensDtos.Alguem;
import br.com.diagnosticolider.mensagens.MensagensDtos.Busca;
import br.com.diagnosticolider.mensagens.MensagensDtos.Contador;
import br.com.diagnosticolider.mensagens.MensagensDtos.ConversaAberta;
import br.com.diagnosticolider.mensagens.MensagensDtos.Eu;
import br.com.diagnosticolider.mensagens.MensagensDtos.Hoje;
import br.com.diagnosticolider.mensagens.MensagensDtos.Inicio;
import br.com.diagnosticolider.mensagens.MensagensDtos.Item;
import br.com.diagnosticolider.mensagens.MensagensDtos.Mudancas;
import br.com.diagnosticolider.mensagens.MensagensDtos.PaginaDeMensagens;
import br.com.diagnosticolider.mensagens.MensagensDtos.ParaQuem;
import br.com.diagnosticolider.mensagens.MensagensDtos.PerguntaSugerida;
import br.com.diagnosticolider.mensagens.MensagensDtos.SituacaoNaTela;
import br.com.diagnosticolider.mensagens.MensagensDtos.TemaComGente;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Parada;
import br.com.diagnosticolider.portal.PortalService;

/** Tudo o que as Mensagens mostram: a lista, a conversa, o que mudou, com quem falar e a busca. Nada aqui grava. */
@Service
class LeituraDasMensagens {

	private final BancoDasConversas conversas;

	private final BancoDasMensagens mensagens;

	private final BancoDosCombinados combinados;

	private final ConversasAbertas abertas;

	private final QuemPodeEscrever quemPode;

	private final CartoesDeMensagem cartoes;

	private final ItensDaLista itens;

	private final AjustesDasMensagens ajustes;

	private final LideresDaComunidade lideres;

	private final CatalogoService catalogo;

	private final EntradaNasMensagens entrada;

	private final RitmoDasMensagens ritmo;

	LeituraDasMensagens(BancoDasConversas conversas, BancoDasMensagens mensagens, BancoDosCombinados combinados, ConversasAbertas abertas,
			QuemPodeEscrever quemPode, CartoesDeMensagem cartoes, ItensDaLista itens, AjustesDasMensagens ajustes, LideresDaComunidade lideres,
			CatalogoService catalogo, EntradaNasMensagens entrada, RitmoDasMensagens ritmo) {
		this.conversas = conversas;
		this.mensagens = mensagens;
		this.combinados = combinados;
		this.abertas = abertas;
		this.quemPode = quemPode;
		this.cartoes = cartoes;
		this.itens = itens;
		this.ajustes = ajustes;
		this.lideres = lideres;
		this.catalogo = catalogo;
		this.entrada = entrada;
		this.ritmo = ritmo;
	}

	// ------------------------------------------------------------------ a lista

	@Transactional(readOnly = true)
	Inicio inicio(Contexto de) {
		return new Inicio(new Eu(de.eu().codigo(), de.eu().nome(), de.eu().mentor()), ajustes.ler(de),
				itens.contador(de.conta(), de.ajuste(), de.agora()), itens.lista(de.conta(), de.ajuste()), hoje(de));
	}

	/** O número do ícone. Nunca dá erro: quem não usa as Mensagens não vê o ícone. */
	@Transactional(readOnly = true)
	Contador contador(PortalService.Pessoa pessoa) {
		return entrada.usa(pessoa) ? itens.contador(pessoa.contaId(), conversas.ajuste(pessoa.contaId()), entrada.agora()) : Contador.NAO_USA;
	}

	/**
	 * Os cartões "É hoje": os meus combinados que chegaram no dia (e os dos últimos dias que ainda esperam o "Como foi?") e os que um
	 * colega marcou para hoje. O dia é o de onde quem combinou está. O meu aparece mesmo que o colega tenha saído ou bloqueado:
	 * quem combinou precisa poder fechar.
	 */
	private List<Hoje> hoje(Contexto de) {
		if (!de.ajuste().ligou()) {
			return List.of();
		}
		long eu = de.conta();
		LocalDate aqui = de.agora().atZone(Datas.FUSO).toLocalDate();
		List<Combinado> lista = combinados.abertosEntre(eu, aqui.minusDays(RegrasDasMensagens.DIAS_DO_CARTAO_HOJE + 1L), aqui.plusDays(1))
			.stream()
			.filter(k -> chegou(k, eu, de))
			.toList();
		if (lista.isEmpty()) {
			return List.of();
		}
		Map<Long, NaLista> delas = conversas.dasIds(eu, lista.stream().map(Combinado::conversaId).distinct().toList());
		Map<Long, LideresDaComunidade.Outra> pessoas = new LinkedHashMap<>();
		delas.values().stream().map(n -> n.conversa().outra(eu)).filter(Objects::nonNull).distinct()
			.forEach(conta -> lideres.outra(eu, conta).ifPresent(o -> pessoas.put(conta, o)));
		Map<Long, Ajuste> escolhas = conversas.ajustes(pessoas.keySet());
		Map<Long, Hoje> porId = new LinkedHashMap<>();
		lista.stream().collect(Collectors.groupingBy(Combinado::conversaId, LinkedHashMap::new, Collectors.toList())).forEach((conversa, dela) -> {
			NaLista n = delas.get(conversa);
			if (n == null || !n.conversa().aceita()) {
				return;
			}
			LideresDaComunidade.Outra outra = n.conversa().outra(eu) == null ? null : pessoas.get(n.conversa().outra(eu));
			boolean falam = outra != null && outra.aVista() && !outra.bloqueei() && !outra.bloqueou() && QuemPodeEscrever
				.recebe(outra.conta().mentor(), escolhas.getOrDefault(outra.conta().contaId(), Ajuste.SEM_ESCOLHA), de.agora());
			cartoes.combinados(eu, conversa, dela.stream().filter(k -> k.autorId() == eu || falam).toList())
				.forEach(c -> porId.put(Long.valueOf(c.id()), new Hoje(n.lado().outroCodigo(), outra == null ? null : outra.cartao(),
						outra == null ? RegrasDasMensagens.CONTA_EXCLUIDA : outra.cartao().nome(), c)));
		});
		// Os meus primeiro, do dia mais antigo ao de hoje; depois os dos colegas.
		return porId.values().stream().sorted(Comparator.comparing((Hoje h) -> !h.combinado().meu()).thenComparing(h -> h.combinado().dia())).toList();
	}

	private static boolean chegou(Combinado k, long eu, Contexto de) {
		LocalDate la = de.agora().atZone(ZoneId.of(k.fuso())).toLocalDate();
		return k.autorId() == eu ? !k.dia().isAfter(la) && !k.dia().isBefore(la.minusDays(RegrasDasMensagens.DIAS_DO_CARTAO_HOJE)) : k.dia().equals(la);
	}

	// ------------------------------------------------------------------ uma conversa

	@Transactional(readOnly = true)
	ConversaAberta conversa(Contexto de, String codigo) {
		ritmo.ler(de.conta());
		return abertas.abrir(abertas.achar(de, codigo));
	}

	@Transactional(readOnly = true)
	SituacaoNaTela situacao(Contexto de, String codigo) {
		Vista v = abertas.achar(de, codigo);
		Parada p = quemPode.parada(v);
		return new SituacaoNaTela(v.situacao().naApi(), p == null ? null : p.impedimento().naApi(), p == null ? null : p.frase(),
				QuemPodeEscrever.disponivel(v));
	}

	/** A página de antes, ou tudo o que há entre uma mensagem antiga e ela (para pular até a citada ou a achada). */
	@Transactional(readOnly = true)
	PaginaDeMensagens pagina(Contexto de, String codigo, Long antesDe, Long desde) {
		ritmo.ler(de.conta());
		long ate = desde == null || desde < 0 ? 0 : desde;
		return abertas.pagina(abertas.acharComMensagens(de, codigo), antesDe == null || antesDe < 0 ? 0 : antesDe, ate,
				ate > 0 ? RegrasDasMensagens.PULO_MAXIMO : RegrasDasMensagens.POR_PAGINA);
	}

	/** O que mudou desde a versão que o aparelho tem. */
	@Transactional(readOnly = true)
	Mudancas mudancas(Contexto de, String codigo, long desde) {
		Vista v = abertas.acharComMensagens(de, codigo);
		Conversa c = v.conversa();
		Parada p = quemPode.parada(v);
		List<Guardada> mudadas = desde >= c.versao() || !abertas.le(v) ? List.of()
				: mensagens.mudadas(c.id(), v.eu(), v.lado().limpaAte(), desde, RegrasDasMensagens.MUDANCAS + 1);
		boolean recarregar = desde < c.recarregarDesde() || mudadas.size() > RegrasDasMensagens.MUDANCAS;
		return new Mudancas(c.versao(), recarregar, v.situacao().naApi(), p == null ? null : p.impedimento().naApi(), p == null ? null : p.frase(),
				QuemPodeEscrever.disponivel(v), abertas.lidaPelaOutra(v), recarregar ? List.of() : cartoes.montar(v.eu(), c, mudadas));
	}

	// ------------------------------------------------------------------ com quem falar

	/** As sugestões de "Nova conversa": quem topa ajudar num tema, com quem a pessoa já falou no mural e quem ela procurou. */
	@Transactional(readOnly = true)
	ParaQuem pessoas(Contexto de, String tema, String busca) {
		Parada nenhuma = quemPode.paraComecarAlguma(de);
		if (nenhuma != null) {
			return ParaQuem.de(nenhuma, List.of(), List.of());
		}
		if (de.geral().quemComeca() == ChavesGerais.QuemComeca.JA_SE_FALARAM) {
			return soConhecidos(de, busca);
		}
		long eu = de.conta();
		List<LideresDaComunidade.Tema> temas = lideres.temas(eu, RegrasDasMensagens.TEMAS_SUGERIDOS);
		List<TemaComGente> naTela = temas.stream().map(t -> new TemaComGente(t.nome(), t.lideres())).toList();
		if (busca != null && !busca.isBlank()) {
			ritmo.procurar(eu);
			// Quem desligou não aparece, como quem bloqueou: a busca não diz qual foi.
			List<LideresDaComunidade.Sugestao> achadas = lideres.buscar(eu, busca, RegrasDasMensagens.ACHADAS * 2);
			return new ParaQuem(null, null, naTela, tema, List.of(), List.of(),
					alguens(eu, recebem(de, achadas)).stream().limit(RegrasDasMensagens.ACHADAS).toList());
		}
		String escolhido = tema != null && !tema.isBlank() ? tema.strip() : temas.isEmpty() ? null : temas.getFirst().nome();
		int folga = RegrasDasMensagens.SUGERIDAS * 3;
		return new ParaQuem(null, null, naTela, escolhido,
				escolhido == null ? List.of() : sugeridas(de, lideres.doTema(eu, escolhido, folga)),
				sugeridas(de, lideres.jaConversaram(eu, folga)), List.of());
	}

	/** Com a chave da equipe em "só quem já se falou no mural", os assuntos ficam de fora e a busca procura só entre eles. */
	private ParaQuem soConhecidos(Contexto de, String busca) {
		long eu = de.conta();
		List<LideresDaComunidade.Sugestao> conhecidos = lideres.jaConversaram(eu, RegrasDasMensagens.CONHECIDOS);
		if (busca == null || busca.isBlank()) {
			return ParaQuem.de(QuemPodeEscrever.SO_CONHECIDOS, sugeridas(de, conhecidos), List.of());
		}
		ritmo.procurar(eu);
		// O corte vem depois: com um nome comum, os primeiros da lista podem ser todos de quem ela não conhece.
		List<LideresDaComunidade.Sugestao> achadas = lideres.buscarEntre(eu, busca, contas(conhecidos), RegrasDasMensagens.CONHECIDOS);
		return ParaQuem.de(QuemPodeEscrever.SO_CONHECIDOS, List.of(),
				alguens(eu, recebem(de, achadas)).stream().limit(RegrasDasMensagens.ACHADAS).toList());
	}

	/** Só quem recebe mensagens hoje. */
	private List<LideresDaComunidade.Sugestao> recebem(Contexto de, List<LideresDaComunidade.Sugestao> sugestoes) {
		Map<Long, Ajuste> delas = conversas.ajustes(contas(sugestoes));
		return sugestoes.stream()
			.filter(s -> QuemPodeEscrever.recebe(s.conta().mentor(), delas.getOrDefault(s.conta().contaId(), Ajuste.SEM_ESCOLHA), de.agora()))
			.toList();
	}

	/** Quem recebe mensagens hoje, e primeiro quem ainda não conversa com a pessoa. */
	private List<Alguem> sugeridas(Contexto de, List<LideresDaComunidade.Sugestao> sugestoes) {
		return alguens(de.conta(), recebem(de, sugestoes)).stream()
			.sorted(Comparator.comparing(a -> !a.situacao().equals(QuemPodeEscrever.Situacao.NOVA.naApi())))
			.limit(RegrasDasMensagens.SUGERIDAS)
			.toList();
	}

	private List<Alguem> alguens(long eu, List<LideresDaComunidade.Sugestao> sugestoes) {
		Collection<Long> contas = contas(sugestoes);
		Map<Long, LideresDaComunidade.Lider> pessoas = lideres.cartoes(contas);
		Map<Long, Conversa> minhas = conversas.comCadaUm(eu, contas);
		return sugestoes.stream()
			.filter(s -> pessoas.containsKey(s.conta().contaId()))
			.map(s -> new Alguem(pessoas.get(s.conta().contaId()), s.motivo(),
					QuemPodeEscrever.situacao(minhas.get(s.conta().contaId()), eu).naApi()))
			.toList();
	}

	private static List<Long> contas(List<LideresDaComunidade.Sugestao> sugestoes) {
		return sugestoes.stream().map(s -> s.conta().contaId()).toList();
	}

	// ------------------------------------------------------------------ a busca

	/**
	 * Procura nas conversas da própria pessoa: pelo nome de quem e pelo que foi escrito. As mensagens são cifradas, então a busca
	 * abre as últimas da pessoa na memória, uma a uma, e nada disso fica guardado.
	 */
	@Transactional(readOnly = true)
	Busca busca(Contexto de, String digitado, String codigo) {
		List<String> termos = TermosDaBusca.termos(digitado);
		if (termos.isEmpty()) {
			return new Busca(List.of(), List.of());
		}
		ritmo.procurar(de.conta());
		long eu = de.conta();
		Long uma = codigo == null || codigo.isBlank() ? null : abertas.acharComMensagens(de, codigo).conversa().id();
		List<Item> pessoas = uma != null ? List.of()
				: itens.lista(eu, de.ajuste()).stream().filter(i -> TermosDaBusca.casa(TermosDaBusca.normalizar(i.nome()), termos)).toList();
		List<Guardada> minhas = mensagens.paraBusca(eu, uma, RegrasDasMensagens.NA_BUSCA);
		Map<String, ConteudoNoMapa> nomes = cartoes.nomes(minhas);
		record Casou(Guardada mensagem, String texto) {
		}
		List<Casou> casaram = new ArrayList<>();
		for (Guardada m : minhas) {
			String texto = cartoes.paraBusca(m, nomes);
			if (TermosDaBusca.casa(TermosDaBusca.normalizar(texto), termos)) {
				casaram.add(new Casou(m, cartoes.coberta(eu, m) ? CartoesDeMensagem.COBERTA : TermosDaBusca.trecho(texto, termos)));
				if (casaram.size() == RegrasDasMensagens.ACHADAS) {
					break;
				}
			}
		}
		Map<Long, NaLista> delas = conversas.dasIds(eu, casaram.stream().map(c -> c.mensagem().conversaId()).distinct().toList());
		Map<Long, LideresDaComunidade.Lider> cartao = lideres
			.cartoes(delas.values().stream().map(n -> n.conversa().outra(eu)).filter(Objects::nonNull).distinct().toList());
		return new Busca(pessoas, casaram.stream().map(c -> {
			NaLista n = delas.get(c.mensagem().conversaId());
			LideresDaComunidade.Lider pessoa = Optional.ofNullable(n.conversa().outra(eu)).map(cartao::get).orElse(null);
			return new Achada(n.lado().outroCodigo(), pessoa, pessoa == null ? RegrasDasMensagens.CONTA_EXCLUIDA : pessoa.nome(),
					c.mensagem().seq(), c.mensagem().de(eu), c.texto(), c.mensagem().criadaEm());
		}).toList());
	}

	/** A "pergunta para começar" do conteúdo, sugerida para os dois olhares (nula: ele não tem). */
	@Transactional(readOnly = true)
	PerguntaSugerida pergunta(String conteudo) {
		String slug = Conferencia.codigo(conteudo);
		return new PerguntaSugerida(slug.isEmpty() ? null : catalogo.perguntaParaComecar(slug));
	}

}
