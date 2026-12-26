package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.PerguntasDtos.Anterior;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Assinatura;
import br.com.diagnosticolider.comunidade.PerguntasDtos.AulaDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ConteudoDoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Fila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.FilaDoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ItemDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaNaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasEsperando;
import br.com.diagnosticolider.comunidade.PerguntasDtos.QuemPerguntou;
import br.com.diagnosticolider.comunidade.PerguntasDtos.RespostaNaFila;
import br.com.diagnosticolider.comunidade.QuemResponde.ComMentor;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As perguntas das aulas, do lado de quem responde. O mentor (V56) vê só as dos conteúdos que ensina, na tela dele no
 * portal e no app; a equipe vê todas, no painel. Cada um assina a própria resposta e ninguém corrige a do outro. O mentor
 * passa para a equipe o que não é com ele (e a equipe, para o mentor). Uma resposta pode cobrir várias perguntas parecidas
 * da mesma aula. Quem perguntou e quem marcou "Eu também" recebem o aviso no sino.
 * <p>
 * A pergunta que a moderação tirou do ar sai das filas. O mentor só vê as da comunidade dele: as das contas de teste ficam com o
 * mentor de demonstração (V64).
 */
@Service
class FilaDasPerguntas {

	/** Num item da fila: as mais marcadas primeiro, depois as mais antigas (quem espera há mais tempo). */
	static final Comparator<PerguntaDaAula> NA_FILA = Comparator.comparingInt(PerguntaDaAula::getEuTambem)
		.reversed()
		.thenComparing(PerguntaDaAula::getCriadoEm)
		.thenComparing(PerguntaDaAula::getId);

	private static final String RESPOSTA_NAO_EXISTE = "Esta resposta não existe.";

	/**
	 * Quem está respondendo. mentorId, mentorNome, contaId e comunidade: o mentor (nulos para a equipe); conteudos: os dele;
	 * denunciadas: as perguntas que ele denunciou e não vê mais.
	 */
	private record Quem(Long mentorId, String mentorNome, Long contaId, String comunidade, Set<String> conteudos, Set<Long> denunciadas) {

		static final Quem EQUIPE = new Quem(null, null, null, null, Set.of(), Set.of());

		boolean mentor() {
			return mentorId != null;
		}

		boolean ve(PerguntaDaAula p) {
			return p.visivel() && (!mentor() || p.getComunidade().equals(comunidade) && !p.daConversaDe(denunciadas));
		}

		boolean assina(RespostaDoMentor r) {
			return mentor() ? r.doMentor() && mentorId.equals(r.getMentorId()) : !r.doMentor();
		}

	}

	private final EntradaNaComunidade entrada;

	private final PerguntaDaAulaRepository perguntas;

	private final RespostaDoMentorRepository respostas;

	private final ConsultasDasPerguntas consultas;

	private final ConsultasDaComunidade comunidade;

	private final CatalogoService catalogo;

	private final AvisosDaComunidade avisos;

	private final NomesDasComunidades comunidades;

	private final QuemDaEquipe equipe;

	private final QuemResponde quemResponde;

	FilaDasPerguntas(EntradaNaComunidade entrada, PerguntaDaAulaRepository perguntas, RespostaDoMentorRepository respostas,
			ConsultasDasPerguntas consultas, ConsultasDaComunidade comunidade, CatalogoService catalogo, AvisosDaComunidade avisos,
			NomesDasComunidades comunidades, QuemDaEquipe equipe, QuemResponde quemResponde) {
		this.entrada = entrada;
		this.perguntas = perguntas;
		this.respostas = respostas;
		this.consultas = consultas;
		this.comunidade = comunidade;
		this.catalogo = catalogo;
		this.avisos = avisos;
		this.comunidades = comunidades;
		this.equipe = equipe;
		this.quemResponde = quemResponde;
	}

	// ------------------------------------------------------------------ o painel

	/**
	 * A fila do painel. abertas: as perguntas sem resposta, agrupadas por aula (a aula com a pergunta que espera há mais
	 * tempo primeiro). respondidas: as respostas dos últimos 90 dias, cada uma com as perguntas que cobre (a mais recente
	 * primeiro). conteudo: só as de um conteúdo (opcional). quem: "equipe" (as que esperam a equipe), "mentores" (as que
	 * esperam um mentor) ou vazio (todas).
	 */
	@Transactional(readOnly = true)
	public Fila fila(String situacao, String conteudo, String quem) {
		String slug = vazio(conteudo) ? null : MuralDaComunidade.slug(conteudo);
		Boolean daEquipe = switch (vazio(quem) ? "" : quem.strip()) {
			case "" -> null;
			case "equipe" -> true;
			case "mentores" -> false;
			default -> throw ErrosDaComunidade.pedidoInvalido("Escolha as perguntas da equipe ou as dos mentores.");
		};
		if (abertas(situacao)) {
			List<PerguntaDaAula> lista = slug == null ? perguntas.semResposta() : perguntas.semRespostaNoConteudo(slug);
			ComMentor comMentor = lista.isEmpty() ? ComMentor.NENHUM : quemResponde.comMentor();
			return new Fila(abertas(lista.stream().filter(p -> daEquipe == null || QuemResponde.daEquipe(p, comMentor) == daEquipe).toList(),
					comMentor, Quem.EQUIPE));
		}
		Instant desde = entrada.agora().minus(RegrasDaComunidade.JANELA_DAS_RESPONDIDAS);
		List<RespostaDoMentor> dadas = slug == null ? respostas.findByRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(desde)
				: respostas.findByConteudoAndRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(slug, desde);
		return new Fila(respondidas(dadas.stream().filter(r -> daEquipe == null || r.doMentor() != daEquipe).toList(), Quem.EQUIPE).stream()
			.filter(i -> !i.perguntas().isEmpty())
			.toList());
	}

	/** Responde como a equipe da plataforma. Devolve o item da fila já respondido. */
	@Transactional
	public ItemDaFila responder(List<String> ids, String texto) {
		return responder(ids, texto, Quem.EQUIPE);
	}

	/** Corrige o texto de uma resposta da equipe (sem avisar de novo). */
	@Transactional
	public ItemDaFila corrigir(String id, String texto) {
		return corrigir(id, texto, Quem.EQUIPE, equipe.agora().nome());
	}

	/** Passa uma pergunta de uma aula para o mentor do conteúdo, que recebe o aviso. */
	@Transactional
	public void passarParaOMentor(String id) {
		PerguntaDaAula p = aberta(travada(numeroDaPergunta(id)));
		if (p.getDestino() == DestinoDaPergunta.MENTOR) {
			throw ErrosDaComunidade.conflito("Esta pergunta já está com o mentor.");
		}
		if (p.getConteudo() == null) {
			throw ErrosDaComunidade.regra("Esta pergunta não é de uma aula: a equipe responde.");
		}
		List<ComAcesso> mentores = quemResponde.mentoresDe(p.getConteudo(), p.getComunidade());
		if (mentores.isEmpty()) {
			throw ErrosDaComunidade.regra(RegrasDaComunidade.deTeste(p.getComunidade())
					? "Esta pergunta é de uma conta de teste: só a equipe ou o mentor de demonstração respondem."
					: "Nenhum mentor deste conteúdo tem acesso ainda. Crie o acesso em Conteúdos, Mentores.");
		}
		p.passar(DestinoDaPergunta.MENTOR, equipe.agora().nome(), entrada.agora());
		AulaDaFila aula = aulaDoMapa(catalogo.mapa(), p.getConteudo(), p.getAula());
		avisos.perguntaNova(p, aula.conteudoNome() + ", " + aula.nome(), mentores);
	}

	/** Quantas perguntas esperam a equipe (o número da aba do painel) e quantas esperam os mentores. */
	@Transactional(readOnly = true)
	public PerguntasEsperando esperando() {
		List<PerguntaDaAula> lista = perguntas.semResposta();
		if (lista.isEmpty()) {
			return new PerguntasEsperando(0, 0);
		}
		ComMentor comMentor = quemResponde.comMentor();
		int daEquipe = (int) lista.stream().filter(p -> QuemResponde.daEquipe(p, comMentor)).count();
		return new PerguntasEsperando(daEquipe, lista.size() - daEquipe);
	}

	// ------------------------------------------------------------------ a tela do mentor

	/**
	 * As perguntas dos conteúdos do mentor: as que esperam por ele ou as respondidas (por ele, por outro mentor ou pela
	 * equipe). A particular respondida por outra pessoa não aparece: é entre quem perguntou e quem respondeu.
	 */
	@Transactional(readOnly = true)
	public FilaDoMentor doMentor(PortalService.Pessoa pessoa, String situacao, String conteudo) {
		Quem quem = mentor(pessoa);
		String slug = vazio(conteudo) ? null : MuralDaComunidade.slug(conteudo);
		List<PerguntaDaAula> esperando = esperando(quem);
		List<ItemDaFila> itens;
		if (abertas(situacao)) {
			itens = abertas(esperando.stream().filter(p -> slug == null || slug.equals(p.getConteudo())).toList(),
					new ComMentor(quem.conteudos(), true), quem);
		}
		else {
			Instant desde = entrada.agora().minus(RegrasDaComunidade.JANELA_DAS_RESPONDIDAS);
			List<RespostaDoMentor> dadas = quem.conteudos().isEmpty() ? List.of()
					: respostas.findByConteudoInAndRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(quem.conteudos(), desde);
			itens = respondidas(dadas.stream().filter(r -> slug == null || slug.equals(r.getConteudo())).toList(), quem).stream()
				.filter(i -> !i.perguntas().isEmpty() && (!i.particular() || i.resposta().podeCorrigir()))
				.toList();
		}
		Map<String, Long> porConteudo = esperando.stream().collect(Collectors.groupingBy(PerguntaDaAula::getConteudo, Collectors.counting()));
		Map<String, CatalogoService.ConteudoNoMapa> mapa = catalogo.mapa();
		List<ConteudoDoMentor> conteudos = quem.conteudos()
			.stream()
			.filter(mapa::containsKey)
			.map(s -> new ConteudoDoMentor(s, mapa.get(s).nome(), porConteudo.getOrDefault(s, 0L).intValue()))
			.toList();
		return new FilaDoMentor(itens, conteudos, esperando.size());
	}

	/** Quantas perguntas esperam este mentor (o número do menu; zero para quem não é mentor). */
	@Transactional(readOnly = true)
	public int esperandoOMentor(PortalService.Pessoa pessoa) {
		return pessoa.mentor() ? esperando(mentor(pessoa)).size() : 0;
	}

	private List<PerguntaDaAula> esperando(Quem quem) {
		return quem.conteudos().isEmpty() ? List.of()
				: perguntas.esperandoOMentor(quem.comunidade(), quem.conteudos()).stream().filter(quem::ve).toList();
	}

	/** O mentor responde uma ou várias perguntas da mesma aula, com o nome e a foto dele. */
	@Transactional
	public ItemDaFila responderComoMentor(PortalService.Pessoa pessoa, List<String> ids, String texto) {
		return responder(ids, texto, mentor(pessoa));
	}

	/** O mentor corrige uma resposta dele (sem avisar de novo). */
	@Transactional
	public ItemDaFila corrigirComoMentor(PortalService.Pessoa pessoa, String id, String texto) {
		Quem quem = mentor(pessoa);
		return corrigir(id, texto, quem, quem.mentorNome());
	}

	/** "Passar para a equipe": o que não é sobre o conteúdo da aula (o acesso, o certificado, um erro do site). */
	@Transactional
	public void passarParaAEquipe(PortalService.Pessoa pessoa, String id) {
		Quem quem = mentor(pessoa);
		PerguntaDaAula p = aberta(travada(numeroDaPergunta(id)));
		exigirQueSejaDele(p, quem);
		p.passar(DestinoDaPergunta.EQUIPE, quem.mentorNome(), entrada.agora());
		avisos.perguntaSaiuDaFila(p.getId());
	}

	/** O mentor denunciou uma pergunta que esperava por ele: se ela ficar na aula, quem responde é a equipe. */
	@Transactional
	public void semOMentorQueDenunciou(PortalService.Pessoa pessoa, Long id) {
		if (!pessoa.mentor()) {
			return;
		}
		Quem quem = mentor(pessoa);
		Long raiz = perguntas.findById(id).map(PerguntaDaAula::raiz).orElse(id);
		perguntas.conversas(List.of(raiz))
			.stream()
			.filter(p -> p.daConversaDe(Set.of(id)) && !p.respondida() && p.getDestino() == DestinoDaPergunta.MENTOR)
			.filter(p -> p.getConteudo() != null && quem.conteudos().contains(p.getConteudo()))
			.forEach(p -> {
				p.passar(DestinoDaPergunta.EQUIPE, quem.mentorNome(), entrada.agora());
				avisos.perguntaSaiuDaFila(p.getId());
			});
	}

	// ------------------------------------------------------------------ responder

	private ItemDaFila responder(List<String> ids, String texto, Quem quem) {
		if (ids == null || ids.isEmpty()) {
			throw ErrosDaComunidade.invalido("Escolha ao menos uma pergunta para responder.", "perguntas");
		}
		String t = textoDaResposta(texto);
		// Travadas na mesma ordem por todos: quem responde ao mesmo tempo espera a vez e descobre que já tem resposta.
		List<PerguntaDaAula> lista = ids.stream().map(FilaDasPerguntas::numeroDaPergunta).distinct().sorted().map(this::travada).toList();
		PerguntaDaAula primeira = lista.getFirst();
		if (lista.stream().anyMatch(p -> !p.mesmaAula(primeira))) {
			throw ErrosDaComunidade.invalido("Uma resposta só cobre perguntas da mesma aula.", "perguntas");
		}
		if (lista.stream().anyMatch(p -> p.isParticular() != primeira.isParticular())) {
			throw ErrosDaComunidade.invalido("Uma pergunta particular não divide a resposta com as que ficam na aula.", "perguntas");
		}
		if (lista.stream().anyMatch(p -> !p.getComunidade().equals(primeira.getComunidade()))) {
			throw ErrosDaComunidade.invalido("Uma pergunta de teste não divide a resposta com a de um líder.", "perguntas");
		}
		if (lista.stream().anyMatch(PerguntaDaAula::respondida)) {
			throw ErrosDaComunidade.conflito(lista.size() == 1 ? "Outra pessoa já respondeu esta pergunta. Atualize a lista."
					: "Uma dessas perguntas já tem resposta. Atualize a lista.");
		}
		RespostaDoMentor nova;
		if (quem.mentor()) {
			lista.forEach(p -> exigirQueSejaDele(p, quem));
			nova = RespostaDoMentor.doMentor(primeira.getConteudo(), primeira.getAula(), t, entrada.agora(), quem.mentorId(), quem.mentorNome());
		}
		else {
			QuemDaEquipe.Autor autor = equipe.agora();
			nova = new RespostaDoMentor(primeira.getConteudo(), primeira.getAula(), t, entrada.agora(), autor.id(), autor.nome());
		}
		RespostaDoMentor r = respostas.save(nova);
		lista.forEach(p -> p.responder(r.getId()));
		avisos.respondida(r, lista, consultas.quemMarcou(lista.stream().map(PerguntaDaAula::getId).toList()));
		lista.forEach(p -> avisos.perguntaSaiuDaFila(p.getId()));
		return respondidas(List.of(r), Map.of(r.getId(), lista), quem).getFirst();
	}

	private ItemDaFila corrigir(String id, String texto, Quem quem, String nome) {
		RespostaDoMentor r = respostas.findById(PerguntasAoMentor.numero(id, RESPOSTA_NAO_EXISTE))
			.filter(x -> !quem.mentor() || quem.conteudos().contains(x.getConteudo()) || quem.assina(x))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(RESPOSTA_NAO_EXISTE));
		if (!quem.assina(r)) {
			throw ErrosDaComunidade.proibido(r.doMentor() ? "Esta resposta é do mentor: só ele pode corrigir."
					: "Esta resposta é da equipe: só ela pode corrigir.");
		}
		r.corrigir(textoDaResposta(texto), entrada.agora(), nome);
		return respondidas(List.of(r), quem).getFirst();
	}

	/** A pergunta tem de ser de um conteúdo do mentor, na comunidade dele, e estar com ele. */
	private static void exigirQueSejaDele(PerguntaDaAula p, Quem quem) {
		if (p.getConteudo() == null || !quem.conteudos().contains(p.getConteudo()) || !quem.ve(p)) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA);
		}
		if (p.getDestino() != DestinoDaPergunta.MENTOR) {
			throw ErrosDaComunidade.conflito("Esta pergunta já está com a equipe da plataforma. Atualize a lista.");
		}
	}

	// ------------------------------------------------------------------ montar a fila

	private List<ItemDaFila> abertas(List<PerguntaDaAula> lista, ComMentor comMentor, Quem quem) {
		if (lista.isEmpty()) {
			return List.of();
		}
		Montagem m = montagem(lista, List.of(), quem);
		return agrupar(lista, comMentor).values().stream().map(grupo -> {
			PerguntaDaAula p = grupo.getFirst();
			return new ItemDaFila(aulaDoMapa(m.mapa(), p.getConteudo(), p.getAula()), m.naFila(grupo), null, QuemResponde.daEquipe(p, comMentor),
					p.isParticular(), m.mentoresDe(p));
		}).toList();
	}

	private List<ItemDaFila> respondidas(List<RespostaDoMentor> dadas, Quem quem) {
		if (dadas.isEmpty()) {
			return List.of();
		}
		return respondidas(dadas,
				perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(dadas.stream().map(RespostaDoMentor::getId).toList())
					.stream()
					.filter(quem::ve)
					.collect(Collectors.groupingBy(PerguntaDaAula::getRespostaId, LinkedHashMap::new, Collectors.toList())),
				quem);
	}

	private List<ItemDaFila> respondidas(List<RespostaDoMentor> dadas, Map<Long, List<PerguntaDaAula>> porResposta, Quem quem) {
		Montagem m = montagem(porResposta.values().stream().flatMap(List::stream).toList(), dadas, quem);
		return dadas.stream().map(r -> {
			List<PerguntaDaAula> lista = porResposta.getOrDefault(r.getId(), List.of());
			RespostaNaFila resposta = new RespostaNaFila(String.valueOf(r.getId()), r.getTexto(), r.getRespondidaEm(),
					quem.mentor() || r.doMentor() ? null : r.getRespondidaPor(), r.getEditadaEm(), m.assinaturas().get(r.getId()),
					r.getResolveu(), quem.assina(r));
			return new ItemDaFila(aulaDoMapa(m.mapa(), r.getConteudo(), r.getAula()), m.naFila(lista), resposta, !r.doMentor(),
					lista.stream().anyMatch(PerguntaDaAula::isParticular), List.of());
		}).toList();
	}

	/**
	 * As perguntas agrupadas por aula, na ordem em que a primeira de cada aula chegou. As particulares, as que esperam a
	 * equipe e as das contas de teste ficam em grupos próprios: uma resposta nunca mistura.
	 */
	static Map<String, List<PerguntaDaAula>> agrupar(List<PerguntaDaAula> lista, ComMentor comMentor) {
		Map<String, List<PerguntaDaAula>> grupos = new LinkedHashMap<>();
		lista.stream()
			.sorted(Comparator.comparing(PerguntaDaAula::getCriadoEm).thenComparing(PerguntaDaAula::getId))
			.forEach(p -> grupos
				.computeIfAbsent(String.join(" ", p.getConteudo(), p.getAula(), String.valueOf(p.isParticular()),
						String.valueOf(QuemResponde.daEquipe(p, comMentor)), p.getComunidade()), x -> new ArrayList<>())
				.add(p));
		return grupos;
	}

	/**
	 * O que a fila precisa ler junto: o catálogo, os títulos, quem perguntou, as conversas de antes, as assinaturas e os mentores que podem
	 * responder ({@link #ondeResponde}).
	 */
	private record Montagem(Map<String, CatalogoService.ConteudoNoMapa> mapa, Map<String, String> titulos, Map<Long, QuemPerguntou> autores,
			Map<Long, List<Anterior>> antes, Map<Long, Assinatura> assinaturas, Map<String, List<String>> mentores) {

		List<PerguntaNaFila> naFila(List<PerguntaDaAula> lista) {
			return lista.stream()
				.sorted(NA_FILA)
				.map(p -> new PerguntaNaFila(String.valueOf(p.getId()), p.getTexto(), titulos.get(p.getComunidade()), p.getCriadoEm(),
						p.getNoVideo(), p.getEuTambem(), p.getChegouEm(), p.getPassadaPor(), autores.get(p.getId()),
						antes.getOrDefault(p.getId(), List.of()), RegrasDaComunidade.deTeste(p.getComunidade())))
				.toList();
		}

		List<String> mentoresDe(PerguntaDaAula p) {
			return mentores.getOrDefault(ondeResponde(p), List.of());
		}

	}

	/** O conteúdo e a comunidade da pergunta: os dois dizem que mentores podem responder. */
	private static String ondeResponde(PerguntaDaAula p) {
		return p.getComunidade() + " " + p.getConteudo();
	}

	private Montagem montagem(List<PerguntaDaAula> lista, List<RespostaDoMentor> dadas, Quem quem) {
		Map<String, List<String>> mentores = new HashMap<>();
		if (!quem.mentor() && dadas.isEmpty()) {
			lista.forEach(p -> mentores.computeIfAbsent(ondeResponde(p),
					x -> quemResponde.mentoresDe(p.getConteudo(), p.getComunidade()).stream().map(ComAcesso::nome).toList()));
		}
		return new Montagem(catalogo.mapa(), comunidades.titulos(lista.stream().map(PerguntaDaAula::getComunidade).distinct().toList()),
				autores(lista, quem), antes(lista), dadas.isEmpty() ? Map.of() : quemResponde.assinaturas(dadas), mentores);
	}

	/**
	 * Quem perguntou, por pergunta, só quando quem responde pode saber: o mentor, se a pessoa mostra o nome a ele ou a
	 * todos; a equipe, se a pessoa mostra a todos ou perguntou à equipe (aí com o e-mail, para poder ajudar). O mentor não
	 * vê o nome de quem o bloqueou (nem de quem ele bloqueou).
	 */
	private Map<Long, QuemPerguntou> autores(List<PerguntaDaAula> lista, Quem quem) {
		List<PerguntaDaAula> comNome = lista.stream()
			.filter(p -> p.getQuemVeONome() == QuemVeONome.TODOS || (quem.mentor() ? p.getQuemVeONome() == QuemVeONome.MENTOR : p.isParticular()))
			.toList();
		if (comNome.isEmpty()) {
			return Map.of();
		}
		List<Long> contas = comNome.stream().map(PerguntaDaAula::getContaId).distinct().toList();
		Map<Long, ConsultasDaComunidade.Cartao> cartoes = comunidade.cartoes(contas);
		Collection<Long> aVista = quem.mentor() ? comunidade.quemVe(contas, quem.contaId()) : contas;
		Map<Long, String> emails = quem.mentor() ? Map.of()
				: consultas.emails(comNome.stream().filter(PerguntaDaAula::isParticular).map(PerguntaDaAula::getContaId).distinct().toList());
		Map<Long, QuemPerguntou> mapa = new HashMap<>();
		for (PerguntaDaAula p : comNome) {
			ConsultasDaComunidade.Cartao c = cartoes.get(p.getContaId());
			if (c != null && aVista.contains(p.getContaId())) {
				mapa.put(p.getId(), new QuemPerguntou(c.nome(), p.isParticular() ? emails.get(p.getContaId()) : null, c.codigo()));
			}
		}
		return mapa;
	}

	/** O que veio antes de cada pergunta que continua uma conversa: as perguntas e as respostas, em ordem. */
	private Map<Long, List<Anterior>> antes(List<PerguntaDaAula> lista) {
		List<PerguntaDaAula> continuam = lista.stream().filter(p -> p.getContinuaDeId() != null).toList();
		if (continuam.isEmpty()) {
			return Map.of();
		}
		List<PerguntaDaAula> conversas = perguntas.conversas(continuam.stream().map(PerguntaDaAula::raiz).distinct().toList());
		Map<Long, RespostaDoMentor> dadas = respostas
			.findAllById(conversas.stream().map(PerguntaDaAula::getRespostaId).filter(Objects::nonNull).distinct().toList())
			.stream()
			.collect(Collectors.toMap(RespostaDoMentor::getId, Function.identity()));
		Map<Long, Assinatura> assinaturas = quemResponde.assinaturas(dadas.values());
		Map<Long, List<Anterior>> mapa = new HashMap<>();
		for (PerguntaDaAula p : continuam) {
			mapa.put(p.getId(), conversas.stream()
				.filter(x -> x.raiz().equals(p.raiz()) && !x.getId().equals(p.getId()) && !x.getCriadoEm().isAfter(p.getCriadoEm()))
				.map(x -> {
					RespostaDoMentor r = x.respondida() ? dadas.get(x.getRespostaId()) : null;
					return new Anterior(x.getTexto(), x.getCriadoEm(), r == null ? null : r.getTexto(), r == null ? null : assinaturas.get(r.getId()));
				})
				.toList());
		}
		return mapa;
	}

	/**
	 * A aula pelo mapa do catálogo (que guarda até os conteúdos que saíram do ar): o número dela no conteúdo e os nomes. A
	 * aula que saiu do conteúdo fica com o número 0. Nula: a pergunta não é de uma aula.
	 */
	static AulaDaFila aulaDoMapa(Map<String, CatalogoService.ConteudoNoMapa> mapa, String conteudo, String aula) {
		if (conteudo == null) {
			return null;
		}
		CatalogoService.ConteudoNoMapa c = mapa.get(conteudo);
		if (c == null) {
			return new AulaDaFila(conteudo, "Conteúdo que saiu do catálogo", 0, "Aula que saiu do catálogo", aula);
		}
		for (int i = 0; i < c.aulas().size(); i++) {
			if (c.aulas().get(i).id().equals(aula)) {
				return new AulaDaFila(conteudo, c.nome(), i + 1, c.aulas().get(i).nome(), aula);
			}
		}
		return new AulaDaFila(conteudo, c.nome(), 0, "Aula que saiu do conteúdo", aula);
	}

	// ------------------------------------------------------------------ apoio

	private Quem mentor(PortalService.Pessoa pessoa) {
		if (!pessoa.mentor()) {
			throw ErrosDaComunidade.proibido("Esta tela é dos mentores.");
		}
		return new Quem(pessoa.comoMentor().id(), pessoa.comoMentor().nome(), pessoa.contaId(), RegrasDaComunidade.de(pessoa),
				quemResponde.conteudosDe(pessoa.comoMentor().id()), comunidade.ocultosPara(pessoa.contaId(), CartoesDaComunidade.PERGUNTA));
	}

	private static boolean abertas(String situacao) {
		return switch (vazio(situacao) ? "abertas" : situacao.strip()) {
			case "abertas" -> true;
			case "respondidas" -> false;
			default -> throw ErrosDaComunidade.pedidoInvalido("Escolha as perguntas abertas ou as respondidas.");
		};
	}

	private PerguntaDaAula travada(Long id) {
		return perguntas.travar(id)
			.filter(PerguntaDaAula::visivel)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA));
	}

	private static PerguntaDaAula aberta(PerguntaDaAula p) {
		if (p.respondida()) {
			throw ErrosDaComunidade.conflito("Esta pergunta já tem resposta. Atualize a lista.");
		}
		return p;
	}

	private static Long numeroDaPergunta(String id) {
		return PerguntasAoMentor.numero(id, ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA);
	}

	private static String textoDaResposta(String texto) {
		return MuralDaComunidade.texto(texto, RegrasDaComunidade.TEXTO_DA_RESPOSTA_DO_MENTOR, "Escreva a resposta.",
				"A resposta pode ter até 4.000 caracteres.");
	}

	private static boolean vazio(String texto) {
		return texto == null || texto.isBlank();
	}

}
