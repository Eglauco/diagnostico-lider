package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.LinksDeApostas;
import br.com.diagnosticolider.compartilhado.PalavrasOfensivas;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Mural;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.NovaResposta;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.NovoPost;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Post;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PostResumo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Reacao;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.ReacaoFeita;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Resposta;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.SobreOConteudo;
import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Cursor;
import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Filtro;
import br.com.diagnosticolider.comunidade.EntradaNaComunidade.Contexto;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.portal.PortalService;

/**
 * O mural da comunidade: as páginas (com os filtros, o fixado no alto e as conversas em alta), a conversa aberta,
 * publicar, responder, apagar o que é seu, o "Ajudou" e o "Apoio", seguir uma conversa e a página de um conteúdo.
 * Cada post fica na comunidade em que foi escrito: de outra comunidade, 404.
 */
@Service
class MuralDaComunidade {

	static final Set<String> FILTROS = Set.of("minhas", "respostas", "conversas-que-sigo", "conteudos-que-sigo");

	private static final Pattern CURSOR = Pattern.compile("(\\d{1,19})\\.(\\d{1,19})");

	private static final Comparator<PostDaComunidade> MAIS_NOVOS = Comparator.comparing(PostDaComunidade::getCriadoEm)
		.thenComparing(PostDaComunidade::getId)
		.reversed();

	/** Uma página do mural: os posts na ordem e o cursor da próxima (nulo: acabou). */
	record Pagina(List<PostDaComunidade> posts, String cursor) {
	}

	private final EntradaNaComunidade entrada;

	private final CartoesDaComunidade cartoes;

	private final ConsultasDaComunidade consultas;

	private final PostDaComunidadeRepository posts;

	private final RespostaDaComunidadeRepository respostas;

	private final CatalogoService catalogo;

	private final AvisosDaComunidade avisos;

	MuralDaComunidade(EntradaNaComunidade entrada, CartoesDaComunidade cartoes, ConsultasDaComunidade consultas,
			PostDaComunidadeRepository posts, RespostaDaComunidadeRepository respostas, CatalogoService catalogo,
			AvisosDaComunidade avisos) {
		this.entrada = entrada;
		this.cartoes = cartoes;
		this.consultas = consultas;
		this.posts = posts;
		this.respostas = respostas;
		this.catalogo = catalogo;
		this.avisos = avisos;
	}

	// ------------------------------------------------------------------ ler

	/**
	 * Uma página do mural, do mais novo ao mais antigo. Na primeira página do mural inteiro (sem filtro, conteúdo nem
	 * aba), o fixado vai para o alto e vêm as conversas em alta. antes: o cursor da página anterior.
	 */
	@Transactional
	public Mural mural(PortalService.Pessoa pessoa, String comunidade, String filtro, String conteudo, String aba, String antes,
			Integer limite) {
		Contexto c = entrada.paraLer(pessoa, comunidade);
		Filtro f = filtro(filtro, conteudo, aba);
		Cursor cursor = lerCursor(antes);
		int quantos = limite == null ? RegrasDaComunidade.POR_PAGINA : Math.clamp(limite, 1, RegrasDaComunidade.POR_PAGINA_MAXIMO);
		boolean primeiraDoMural = f.muralInteiro() && cursor == null;
		List<PostDaComunidade> fixados = primeiraDoMural ? consultas.fixados(c.comunidade(), c.contaId()) : List.of();
		List<PostDaComunidade> lidos = consultas.mural(c.comunidade(), c.contaId(), f, f.muralInteiro(), cursor, quantos + 1);
		Pagina pagina = montarPagina(fixados, lidos, quantos);
		List<PostDaComunidade> emAlta = List.of();
		if (primeiraDoMural) {
			Set<Long> naPagina = new HashSet<>(pagina.posts().stream().map(PostDaComunidade::getId).toList());
			Instant agora = entrada.agora();
			emAlta = escolherEmAlta(consultas.candidatosEmAlta(c.comunidade(), c.contaId(), agora.minus(RegrasDaComunidade.JANELA_EM_ALTA),
					RegrasDaComunidade.EM_ALTA + naPagina.size()), naPagina, c.contaId(), agora);
		}
		List<PostDaComunidade> todos = new ArrayList<>(pagina.posts());
		todos.addAll(emAlta);
		List<PostResumo> resumos = cartoes.resumos(todos, c);
		int n = pagina.posts().size();
		return new Mural(resumos.subList(0, n), resumos.subList(n, resumos.size()), pagina.cursor());
	}

	/** A conversa aberta, com as respostas. */
	@Transactional
	public Post post(PortalService.Pessoa pessoa, String comunidade, String id) {
		Contexto c = entrada.paraLer(pessoa, comunidade);
		PostDaComunidade p = visivel(c, id);
		return cartoes.post(p, consultas.respostasDoPost(p.getId(), c.contaId()), c);
	}

	/**
	 * A página de um conteúdo na comunidade: a pergunta para começar (a do editor do conteúdo; nula, a tela usa a dela),
	 * quantos líderes daqui estão fazendo (a partir de 5), os rostos de quem escreveu sobre ele e as contagens das abas.
	 */
	@Transactional
	public SobreOConteudo sobreOConteudo(PortalService.Pessoa pessoa, String comunidade, String slug) {
		Contexto c = entrada.paraLer(pessoa, comunidade);
		String conteudo = slug(slug);
		long[] conversas = consultas.conversasDoConteudo(c.comunidade(), conteudo, c.contaId());
		return new SobreOConteudo(catalogo.perguntaParaComecar(conteudo),
				RegrasDaComunidade.contagem(consultas.lideresNoConteudo(c.comunidade(), conteudo)),
				cartoes.membros(consultas.rostos(c.comunidade(), conteudo, c.contaId(), RegrasDaComunidade.ROSTOS)),
				Math.toIntExact(conversas[0]), Math.toIntExact(conversas[1]));
	}

	// ------------------------------------------------------------------ escrever

	/** Publica uma conversa (o autor passa a segui-la). Sobre um conteúdo, avisa quem segue o conteúdo. */
	@Transactional
	public PostResumo publicar(PortalService.Pessoa pessoa, NovoPost pedido) {
		Contexto c = entrada.paraEscrever(pessoa);
		String texto = texto(pedido.texto(), RegrasDaComunidade.TEXTO_DO_POST, "Escreva a sua conversa.",
				"A conversa pode ter até 3.000 caracteres.");
		CatalogoService.ConteudoAchado conteudo = null;
		if (pedido.conteudo() != null && !pedido.conteudo().isBlank()) {
			conteudo = catalogo.citavel(pedido.conteudo())
				.orElseThrow(() -> ErrosDaComunidade.invalido("Este conteúdo não está mais no catálogo. Escolha outro ou publique sem ele.",
						"conteudo"));
		}
		Instant agora = entrada.agora();
		PostDaComunidade p = posts.save(PostDaComunidade.conversa(c.comunidade(), c.contaId(), texto, conteudo == null ? null : conteudo.id(),
				TermosDaBusca.normalizar(c.nome(), texto), agora));
		consultas.seguir(c.contaId(), p.getId(), agora);
		if (conteudo != null) {
			avisos.conversaNova(p, conteudo.nome(), c.nome());
		}
		return cartoes.resumo(p, c);
	}

	/** Apaga uma conversa sua (some para todos). Mesmo que você tenha mudado de comunidade depois. */
	@Transactional
	public void apagar(PortalService.Pessoa pessoa, String id) {
		Contexto c = entrada.paraDenunciar(pessoa);
		PostDaComunidade p = existente(id);
		if (!c.contaId().equals(p.getAutorId())) {
			exigirNaComunidade(c, p);
			throw ErrosDaComunidade.proibido("Só quem escreveu pode apagar esta conversa.");
		}
		p.apagar(entrada.agora());
	}

	/**
	 * Responde na conversa ou numa resposta (naResposta). Responder a uma resposta do segundo nível entra no mesmo
	 * fio. Quem responde passa a seguir a conversa; o autor e quem segue recebem o aviso.
	 */
	@Transactional
	public Resposta responder(PortalService.Pessoa pessoa, String postId, NovaResposta pedido) {
		Contexto c = entrada.paraEscrever(pessoa);
		PostDaComunidade p = visivel(c, postId);
		String texto = texto(pedido.texto(), RegrasDaComunidade.TEXTO_DA_RESPOSTA, "Escreva a sua resposta.",
				"A resposta pode ter até 2.000 caracteres.");
		Long pai = null;
		if (pedido.naResposta() != null && !pedido.naResposta().isBlank()) {
			RespostaDaComunidade alvo = respostaVisivel(c, pedido.naResposta());
			if (!alvo.getPostId().equals(p.getId())) {
				throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA);
			}
			pai = alvo.getPaiId() != null ? alvo.getPaiId() : alvo.getId();
		}
		Instant agora = entrada.agora();
		RespostaDaComunidade r = respostas.save(new RespostaDaComunidade(p.getId(), pai, c.contaId(), texto,
				TermosDaBusca.normalizar(c.nome(), texto), agora));
		consultas.recontarRespostas(p.getId());
		consultas.marcarAtividade(p.getId(), agora);
		consultas.seguir(c.contaId(), p.getId(), agora);
		avisos.respostaNova(p, c.contaId());
		return cartoes.nova(r, c);
	}

	/** Apaga uma resposta sua (some para todos, com as respostas a ela). */
	@Transactional
	public void apagarResposta(PortalService.Pessoa pessoa, String id) {
		Contexto c = entrada.paraDenunciar(pessoa);
		RespostaDaComunidade r = respostas.findById(numero(id, ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA))
			.filter(x -> x.getApagadoEm() == null)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA));
		if (!c.contaId().equals(r.getAutorId())) {
			posts.findById(r.getPostId())
				.filter(p -> p.getComunidade().equals(c.comunidade()) && p.visivel() && r.visivel())
				.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA));
			throw ErrosDaComunidade.proibido("Só quem escreveu pode apagar esta resposta.");
		}
		r.apagar(entrada.agora());
		// A recontagem é SQL: a resposta apagada já precisa estar no banco.
		respostas.flush();
		consultas.recontarRespostas(r.getPostId());
	}

	/** Marca ou desmarca o "Ajudou" (o "Apoio", no ritual) num post ou numa resposta. */
	@Transactional
	public ReacaoFeita reagir(PortalService.Pessoa pessoa, Reacao pedido) {
		Contexto c = entrada.paraEscrever(pessoa);
		Instant agora = entrada.agora();
		String alvo = pedido.alvo() == null ? "" : pedido.alvo().strip();
		if (alvo.equals("post")) {
			PostDaComunidade p = visivel(c, pedido.id());
			String tipo = p.getTipo() == PostDaComunidade.Tipo.RITUAL ? "APOIO" : "AJUDOU";
			marcar(c, CartoesDaComunidade.POST, p.getId(), tipo, pedido.ligado(), agora);
			int[] totais = consultas.recontarReacoesDoPost(p.getId());
			return new ReacaoFeita(tipo.equals("APOIO") ? totais[1] : totais[0], pedido.ligado());
		}
		if (alvo.equals("resposta")) {
			RespostaDaComunidade r = respostaVisivel(c, pedido.id());
			visivel(c, String.valueOf(r.getPostId()));
			marcar(c, CartoesDaComunidade.RESPOSTA, r.getId(), "AJUDOU", pedido.ligado(), agora);
			return new ReacaoFeita(consultas.recontarReacoesDaResposta(r.getId()), pedido.ligado());
		}
		throw ErrosDaComunidade.pedidoInvalido("Não entendemos onde você reagiu. Atualize a página e tente de novo.");
	}

	/** Segue (ou deixa de seguir) uma conversa: o sino avisa as respostas novas. */
	@Transactional
	public boolean seguir(PortalService.Pessoa pessoa, String id, boolean seguindo) {
		Contexto c = entrada.paraEscrever(pessoa);
		PostDaComunidade p = visivel(c, id);
		if (seguindo) {
			consultas.seguir(c.contaId(), p.getId(), entrada.agora());
		}
		else {
			consultas.deixarDeSeguir(c.contaId(), p.getId());
		}
		return seguindo;
	}

	// ------------------------------------------------------------------ as regras do mural

	/**
	 * Monta a página: os fixados no alto (só vêm na primeira página do mural inteiro) e os outros do mais novo ao mais
	 * antigo, até o limite. Lidos traz um a mais que o limite quando há próxima página; o cursor é o último da página.
	 */
	static Pagina montarPagina(List<PostDaComunidade> fixados, List<PostDaComunidade> lidos, int limite) {
		Set<Long> noAlto = new HashSet<>(fixados.stream().map(PostDaComunidade::getId).toList());
		List<PostDaComunidade> sequencia = lidos.stream().filter(p -> !noAlto.contains(p.getId())).sorted(MAIS_NOVOS).toList();
		List<PostDaComunidade> nesta = sequencia.subList(0, Math.min(limite, sequencia.size()));
		String cursor = sequencia.size() > limite ? cursor(nesta.getLast()) : null;
		List<PostDaComunidade> pagina = new ArrayList<>(fixados.stream().sorted(MAIS_NOVOS).toList());
		pagina.addAll(nesta);
		return new Pagina(List.copyOf(pagina), cursor);
	}

	/**
	 * As conversas em alta: de colegas (não suas), não rituais nem fixadas, dos últimos 30 dias, fora da página, com
	 * respostas × 5 + "Ajudou" de pelo menos 10. As mais quentes primeiro (no empate, as mais novas); até 3.
	 */
	static List<PostDaComunidade> escolherEmAlta(Collection<PostDaComunidade> candidatos, Set<Long> naPagina, Long leitor, Instant agora) {
		Instant desde = agora.minus(RegrasDaComunidade.JANELA_EM_ALTA);
		return candidatos.stream()
			.filter(p -> p.getTipo() == PostDaComunidade.Tipo.CONVERSA && !p.isFixado() && p.visivel())
			.filter(p -> !Objects.equals(p.getAutorId(), leitor) && !naPagina.contains(p.getId()))
			.filter(p -> !p.getCriadoEm().isBefore(desde) && p.pontosEmAlta() >= RegrasDaComunidade.PONTOS_EM_ALTA)
			.sorted(Comparator.comparingInt(PostDaComunidade::pontosEmAlta).reversed().thenComparing(MAIS_NOVOS))
			.limit(RegrasDaComunidade.EM_ALTA)
			.toList();
	}

	/** O cursor de um post: o instante (em micros) e o id, "1765800000123456.42". */
	static String cursor(PostDaComunidade p) {
		return ChronoUnit.MICROS.between(Instant.EPOCH, p.getCriadoEm()) + "." + p.getId();
	}

	/** Lê o cursor (vazio: a primeira página). */
	static Cursor lerCursor(String texto) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		var m = CURSOR.matcher(texto.strip());
		if (!m.matches()) {
			throw ErrosDaComunidade.pedidoInvalido("Esta página do mural não existe mais. Atualize o mural.");
		}
		try {
			return new Cursor(Instant.EPOCH.plus(Long.parseLong(m.group(1)), ChronoUnit.MICROS), Long.parseLong(m.group(2)));
		}
		catch (NumberFormatException | ArithmeticException | java.time.DateTimeException e) {
			throw ErrosDaComunidade.pedidoInvalido("Esta página do mural não existe mais. Atualize o mural.");
		}
	}

	/** O filtro, o conteúdo e a aba do mural. */
	static Filtro filtro(String filtro, String conteudo, String aba) {
		String f = filtro == null || filtro.isBlank() ? null : filtro.strip();
		if (f != null && !FILTROS.contains(f)) {
			throw ErrosDaComunidade.pedidoInvalido("Este filtro do mural não existe.");
		}
		String slug = conteudo == null || conteudo.isBlank() ? null : slug(conteudo);
		String a = aba == null || aba.isBlank() ? "conversas" : aba.strip();
		if (!a.equals("conversas") && !a.equals("sem-resposta")) {
			throw ErrosDaComunidade.pedidoInvalido("Esta aba não existe.");
		}
		return new Filtro(f, slug, a.equals("sem-resposta"));
	}

	// ------------------------------------------------------------------ apoio

	/**
	 * O post visível nesta comunidade (o leitor vê, não o denunciou e nenhum dos dois bloqueou o outro). Fora disso,
	 * 404.
	 */
	private PostDaComunidade visivel(Contexto c, String id) {
		PostDaComunidade p = existente(id);
		exigirNaComunidade(c, p);
		if (consultas.ocultoPara(c.contaId(), CartoesDaComunidade.POST, p.getId()) || consultas.bloqueio(c.contaId(), p.getAutorId())) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA);
		}
		return p;
	}

	private PostDaComunidade existente(String id) {
		return posts.findById(numero(id, ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA))
			.filter(p -> p.getApagadoEm() == null)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA));
	}

	private static void exigirNaComunidade(Contexto c, PostDaComunidade p) {
		if (!p.getComunidade().equals(c.comunidade()) || !p.visivel()) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA);
		}
	}

	/** A resposta visível para o leitor (ela e a de cima: nem fora do ar, nem denunciadas por ele, nem de um bloqueio). */
	private RespostaDaComunidade respostaVisivel(Contexto c, String id) {
		RespostaDaComunidade r = respostas.findById(numero(id, ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA))
			.filter(RespostaDaComunidade::visivel)
			.filter(x -> !consultas.ocultoPara(c.contaId(), CartoesDaComunidade.RESPOSTA, x.getId()))
			.filter(x -> !consultas.bloqueio(c.contaId(), x.getAutorId()))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA));
		if (r.getPaiId() != null && respostas.findById(r.getPaiId())
			.filter(RespostaDaComunidade::visivel)
			.filter(x -> !consultas.ocultoPara(c.contaId(), CartoesDaComunidade.RESPOSTA, x.getId()))
			.filter(x -> !consultas.bloqueio(c.contaId(), x.getAutorId()))
			.isEmpty()) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA);
		}
		return r;
	}

	private void marcar(Contexto c, String alvo, Long id, String tipo, boolean ligado, Instant agora) {
		if (ligado) {
			consultas.reagir(c.contaId(), alvo, id, tipo, agora);
		}
		else {
			consultas.desfazerReacao(c.contaId(), alvo, id);
		}
	}

	/**
	 * O texto de um post, de uma resposta ou de uma pergunta: sem espaços nas pontas, com as quebras de linha de sempre, sem ofensa pesada e
	 * sem link de casa de apostas.
	 */
	static String texto(String bruto, int maximo, String vazio, String longo) {
		String t = bruto == null ? "" : bruto.replace("\r\n", "\n").replace('\r', '\n').strip();
		if (t.isEmpty()) {
			throw ErrosDaComunidade.invalido(vazio, "texto");
		}
		if (t.length() > maximo) {
			throw ErrosDaComunidade.invalido(longo, "texto");
		}
		if (PalavrasOfensivas.pesada(t)) {
			throw ErrosDaComunidade.invalido(ErrosDaComunidade.SEM_OFENSA, "texto");
		}
		if (LinksDeApostas.tem(t)) {
			throw ErrosDaComunidade.invalido(ErrosDaComunidade.SEM_APOSTAS, "texto");
		}
		return t;
	}

	static String slug(String bruto) {
		String s = bruto == null ? "" : bruto.strip();
		if (!RegrasDaComunidade.SLUG.matcher(s).matches()) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.CONTEUDO_NAO_ENCONTRADO);
		}
		return s;
	}

	private static long numero(String id, String mensagem) {
		try {
			return Long.parseLong(id == null ? "" : id.strip());
		}
		catch (NumberFormatException e) {
			throw ErrosDaComunidade.naoEncontrado(mensagem);
		}
	}

}
