package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.EntradaNaComunidade.Contexto;
import br.com.diagnosticolider.comunidade.PerguntasDtos.AulaDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.EuTambemFeito;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Fila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ItemDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.MinhaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.NovaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaAoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaNaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.RespostaNaAula;
import br.com.diagnosticolider.comunidade.PerguntasDtos.RespostaNaFila;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As perguntas ao mentor: ficam na aula (o painel Perguntas do player), sem nome e sem empresa, e todos que assistem a
 * aula veem, de qualquer comunidade. Quem pergunta é um líder que aceitou os combinados; a equipe só lê no portal e
 * responde pelo painel, em nome do mentor, uma pergunta ou várias parecidas da mesma aula de uma vez. Quem perguntou e
 * quem marcou "Eu também" recebem o aviso no sino. Sem prazo de resposta prometido.
 */
@Service
class PerguntasAoMentor {

	/** Na aula: as respondidas primeiro, depois as mais marcadas, depois as mais novas. */
	static final Comparator<PerguntaDaAula> NA_AULA = Comparator.comparing(PerguntaDaAula::respondida)
		.thenComparingInt(PerguntaDaAula::getEuTambem)
		.thenComparing(PerguntaDaAula::getCriadoEm)
		.thenComparing(PerguntaDaAula::getId)
		.reversed();

	/** Num item da fila: as mais marcadas primeiro, depois as mais antigas (quem espera há mais tempo). */
	static final Comparator<PerguntaDaAula> NA_FILA = Comparator.comparingInt(PerguntaDaAula::getEuTambem)
		.reversed()
		.thenComparing(PerguntaDaAula::getCriadoEm)
		.thenComparing(PerguntaDaAula::getId);

	private final EntradaNaComunidade entrada;

	private final PerguntaDaAulaRepository perguntas;

	private final RespostaDoMentorRepository respostas;

	private final ConsultasDasPerguntas consultas;

	private final CatalogoService catalogo;

	private final AvisosDaComunidade avisos;

	private final NomesDasComunidades comunidades;

	private final QuemDaEquipe equipe;

	PerguntasAoMentor(EntradaNaComunidade entrada, PerguntaDaAulaRepository perguntas, RespostaDoMentorRepository respostas,
			ConsultasDasPerguntas consultas, CatalogoService catalogo, AvisosDaComunidade avisos, NomesDasComunidades comunidades,
			QuemDaEquipe equipe) {
		this.entrada = entrada;
		this.perguntas = perguntas;
		this.respostas = respostas;
		this.consultas = consultas;
		this.catalogo = catalogo;
		this.avisos = avisos;
		this.comunidades = comunidades;
		this.equipe = equipe;
	}

	// ------------------------------------------------------------------ no portal

	/** As perguntas de uma aula, para qualquer líder ou para a equipe (sem nome; "sua" marca as suas). */
	@Transactional(readOnly = true)
	public List<PerguntaAoMentor> daAula(PortalService.Pessoa pessoa, String conteudo, String aula) {
		exigirLeitor(pessoa);
		String slug = MuralDaComunidade.slug(conteudo);
		String idDaAula = aula(aula);
		List<PerguntaDaAula> lista = new ArrayList<>(perguntas.findByConteudoAndAulaAndApagadaEmIsNull(slug, idDaAula));
		lista.sort(NA_AULA);
		return paraAula(lista, pessoa.equipe() ? null : pessoa.contaId());
	}

	/** Pergunta ao mentor numa aula (o líder, mesmo antes de aceitar os combinados da comunidade; a equipe só lê). */
	@Transactional
	public PerguntaAoMentor perguntar(PortalService.Pessoa pessoa, NovaPergunta pedido) {
		Contexto c = entrada.paraPerguntar(pessoa);
		String slug = MuralDaComunidade.slug(pedido.conteudo());
		CatalogoService.AulaCitavel aula = catalogo.aulaCitavel(slug, pedido.aula())
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(catalogo.citavel(slug).isPresent() ? ErrosDaComunidade.AULA_NAO_ENCONTRADA
					: ErrosDaComunidade.CONTEUDO_NAO_ENCONTRADO));
		String texto = MuralDaComunidade.texto(pedido.texto(), RegrasDaComunidade.TEXTO_DA_PERGUNTA, "Escreva a sua pergunta.",
				"A pergunta pode ter até 600 caracteres.");
		Integer noVideo = pedido.noVideo();
		if (noVideo != null && (noVideo < 0 || noVideo > RegrasDaComunidade.NO_VIDEO_MAXIMO)) {
			throw ErrosDaComunidade.invalido("O ponto do vídeo não está nesta aula.", "noVideo");
		}
		PerguntaDaAula p = perguntas.save(new PerguntaDaAula(c.contaId(), c.comunidade(), aula.conteudo(), aula.aula(), texto, noVideo,
				TermosDaBusca.normalizar(texto), entrada.agora()));
		return pergunta(p, false, c.contaId(), null);
	}

	/** Marca ou desmarca o "Eu também" numa pergunta de um colega (na sua, não). */
	@Transactional
	public EuTambemFeito euTambem(PortalService.Pessoa pessoa, String id, boolean marcado) {
		Contexto c = entrada.paraPerguntar(pessoa);
		PerguntaDaAula p = visivel(id);
		if (p.getContaId().equals(c.contaId())) {
			throw ErrosDaComunidade.proibido("Esta pergunta é sua: o “Eu também” é para as perguntas dos colegas.");
		}
		if (marcado) {
			consultas.marcar(c.contaId(), p.getId(), entrada.agora());
		}
		else {
			consultas.desmarcar(c.contaId(), p.getId());
		}
		return new EuTambemFeito(consultas.recontar(p.getId()), marcado);
	}

	/** Apaga uma pergunta sua, enquanto ela não tem resposta (depois, ela fica na aula para todos). */
	@Transactional
	public void apagar(PortalService.Pessoa pessoa, String id) {
		exigirLider(pessoa);
		PerguntaDaAula p = visivel(id);
		if (!p.getContaId().equals(pessoa.contaId())) {
			throw ErrosDaComunidade.proibido("Só quem perguntou pode apagar esta pergunta.");
		}
		if (p.respondida()) {
			throw ErrosDaComunidade.conflito("O mentor já respondeu esta pergunta: ela fica na aula para todos.");
		}
		p.apagar(entrada.agora());
	}

	/** As suas perguntas, de todas as aulas, das mais novas para as mais antigas (a equipe não pergunta: vazia). */
	@Transactional(readOnly = true)
	public List<MinhaPergunta> minhas(PortalService.Pessoa pessoa) {
		exigirLeitor(pessoa);
		if (pessoa.equipe()) {
			return List.of();
		}
		List<PerguntaDaAula> lista = perguntas.findByContaIdAndApagadaEmIsNullOrderByCriadoEmDescIdDesc(pessoa.contaId());
		if (lista.isEmpty()) {
			return List.of();
		}
		List<PerguntaAoMentor> feitas = paraAula(lista, pessoa.contaId());
		Map<String, CatalogoService.ConteudoNoMapa> mapa = catalogo.mapa();
		List<MinhaPergunta> minhas = new ArrayList<>();
		for (int i = 0; i < lista.size(); i++) {
			PerguntaDaAula p = lista.get(i);
			PerguntaAoMentor f = feitas.get(i);
			AulaDaFila aula = aulaDoMapa(mapa, p.getConteudo(), p.getAula());
			minhas.add(new MinhaPergunta(f.id(), f.texto(), f.criadoEm(), f.noVideo(), f.euTambem(), f.marquei(), f.sua(), f.resposta(),
					p.getConteudo(), p.getAula(), aula.conteudoNome(), aula.nome()));
		}
		return minhas;
	}

	// ------------------------------------------------------------------ no painel

	/**
	 * A fila do painel. abertas: as perguntas sem resposta, agrupadas por aula (a aula com a pergunta que espera há
	 * mais tempo primeiro). respondidas: as respostas dos últimos 90 dias, cada uma com as perguntas que cobre (a mais
	 * recente primeiro). conteudo: só as de um conteúdo (opcional).
	 */
	@Transactional(readOnly = true)
	public Fila fila(String situacao, String conteudo) {
		String qual = situacao == null || situacao.isBlank() ? "abertas" : situacao.strip();
		String slug = conteudo == null || conteudo.isBlank() ? null : MuralDaComunidade.slug(conteudo);
		return switch (qual) {
			case "abertas" -> new Fila(abertas(slug));
			case "respondidas" -> new Fila(respondidas(slug));
			default -> throw ErrosDaComunidade.pedidoInvalido("Escolha as perguntas abertas ou as respondidas.");
		};
	}

	/**
	 * Responde, em nome do mentor, uma ou várias perguntas da mesma aula, ainda sem resposta. Quem perguntou e quem
	 * marcou "Eu também" recebem o aviso. Devolve o item da fila já respondido.
	 */
	@Transactional
	public ItemDaFila responder(List<String> ids, String texto) {
		if (ids == null || ids.isEmpty()) {
			throw ErrosDaComunidade.invalido("Escolha ao menos uma pergunta para responder.", "perguntas");
		}
		List<PerguntaDaAula> lista = new ArrayList<>();
		Set<Long> vistos = new HashSet<>();
		for (String id : ids) {
			PerguntaDaAula p = visivel(id);
			if (vistos.add(p.getId())) {
				lista.add(p);
			}
		}
		PerguntaDaAula primeira = lista.getFirst();
		if (lista.stream().anyMatch(p -> !p.mesmaAula(primeira))) {
			throw ErrosDaComunidade.invalido("Uma resposta só cobre perguntas da mesma aula.", "perguntas");
		}
		if (lista.stream().anyMatch(PerguntaDaAula::respondida)) {
			throw ErrosDaComunidade.conflito("Uma dessas perguntas já tem resposta. Atualize a fila.");
		}
		String t = textoDaResposta(texto);
		QuemDaEquipe.Autor autor = equipe.agora();
		RespostaDoMentor r = respostas.save(new RespostaDoMentor(primeira.getConteudo(), primeira.getAula(), t, entrada.agora(), autor.id(),
				autor.nome()));
		lista.forEach(p -> p.responder(r.getId()));
		avisos.mentorRespondeu(r, lista, consultas.quemMarcou(lista.stream().map(PerguntaDaAula::getId).toList()));
		return item(r, lista, catalogo.mapa(), comunidades.titulos(lista.stream().map(PerguntaDaAula::getComunidade).toList()));
	}

	/** Corrige o texto de uma resposta dada (sem avisar de novo). */
	@Transactional
	public ItemDaFila corrigir(String id, String texto) {
		RespostaDoMentor r = respostas.findById(numero(id, "Esta resposta do mentor não existe."))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado("Esta resposta do mentor não existe."));
		r.corrigir(textoDaResposta(texto), entrada.agora(), equipe.agora().nome());
		List<PerguntaDaAula> lista = perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(List.of(r.getId()));
		return item(r, lista, catalogo.mapa(), comunidades.titulos(lista.stream().map(PerguntaDaAula::getComunidade).toList()));
	}

	/** Quantas perguntas esperam resposta (o número da aba do painel). */
	@Transactional(readOnly = true)
	public int abertas() {
		return Math.toIntExact(perguntas.countByRespostaIdIsNullAndApagadaEmIsNull());
	}

	// ------------------------------------------------------------------ a fila

	private List<ItemDaFila> abertas(String slug) {
		List<PerguntaDaAula> lista = slug == null ? perguntas.findByRespostaIdIsNullAndApagadaEmIsNullOrderByCriadoEmAscIdAsc()
				: perguntas.findByConteudoAndRespostaIdIsNullAndApagadaEmIsNullOrderByCriadoEmAscIdAsc(slug);
		if (lista.isEmpty()) {
			return List.of();
		}
		Map<String, CatalogoService.ConteudoNoMapa> mapa = catalogo.mapa();
		Map<String, String> titulos = comunidades.titulos(lista.stream().map(PerguntaDaAula::getComunidade).distinct().toList());
		return agruparPorAula(lista).values()
			.stream()
			.map(daAula -> new ItemDaFila(aulaDoMapa(mapa, daAula.getFirst().getConteudo(), daAula.getFirst().getAula()),
					naFila(daAula, titulos), null))
			.toList();
	}

	private List<ItemDaFila> respondidas(String slug) {
		Instant desde = entrada.agora().minus(RegrasDaComunidade.JANELA_DAS_RESPONDIDAS);
		List<RespostaDoMentor> dadas = slug == null ? respostas.findByRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(desde)
				: respostas.findByConteudoAndRespondidaEmGreaterThanEqualOrderByRespondidaEmDescIdDesc(slug, desde);
		if (dadas.isEmpty()) {
			return List.of();
		}
		List<PerguntaDaAula> cobertas = perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(dadas.stream().map(RespostaDoMentor::getId).toList());
		Map<Long, List<PerguntaDaAula>> porResposta = cobertas.stream()
			.collect(Collectors.groupingBy(PerguntaDaAula::getRespostaId, LinkedHashMap::new, Collectors.toList()));
		Map<String, CatalogoService.ConteudoNoMapa> mapa = catalogo.mapa();
		Map<String, String> titulos = comunidades.titulos(cobertas.stream().map(PerguntaDaAula::getComunidade).distinct().toList());
		return dadas.stream().map(r -> item(r, porResposta.getOrDefault(r.getId(), List.of()), mapa, titulos)).toList();
	}

	/** As perguntas agrupadas por aula, na ordem em que a primeira de cada aula chegou. */
	static Map<String, List<PerguntaDaAula>> agruparPorAula(List<PerguntaDaAula> lista) {
		Map<String, List<PerguntaDaAula>> grupos = new LinkedHashMap<>();
		lista.stream()
			.sorted(Comparator.comparing(PerguntaDaAula::getCriadoEm).thenComparing(PerguntaDaAula::getId))
			.forEach(p -> grupos.computeIfAbsent(p.getConteudo() + " " + p.getAula(), x -> new ArrayList<>()).add(p));
		return grupos;
	}

	private ItemDaFila item(RespostaDoMentor r, List<PerguntaDaAula> lista, Map<String, CatalogoService.ConteudoNoMapa> mapa,
			Map<String, String> titulos) {
		return new ItemDaFila(aulaDoMapa(mapa, r.getConteudo(), r.getAula()), naFila(lista, titulos),
				new RespostaNaFila(String.valueOf(r.getId()), r.getTexto(), r.getRespondidaEm(), r.getRespondidaPor()));
	}

	private static List<PerguntaNaFila> naFila(List<PerguntaDaAula> lista, Map<String, String> titulos) {
		return lista.stream()
			.sorted(NA_FILA)
			.map(p -> new PerguntaNaFila(String.valueOf(p.getId()), p.getTexto(), titulos.get(p.getComunidade()), p.getCriadoEm(),
					p.getNoVideo(), p.getEuTambem()))
			.toList();
	}

	/**
	 * A aula pelo mapa do catálogo (que guarda até os conteúdos que saíram do ar): o número dela no conteúdo e os
	 * nomes. A aula que saiu do conteúdo fica com o número 0.
	 */
	static AulaDaFila aulaDoMapa(Map<String, CatalogoService.ConteudoNoMapa> mapa, String conteudo, String aula) {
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

	/** As perguntas como a aula mostra, na ordem dada. leitor: quem lê (nulo: a equipe). */
	private List<PerguntaAoMentor> paraAula(List<PerguntaDaAula> lista, Long leitor) {
		if (lista.isEmpty()) {
			return List.of();
		}
		Set<Long> marcadas = leitor == null ? Set.of() : consultas.marcadas(leitor, lista.stream().map(PerguntaDaAula::getId).toList());
		List<Long> idsDasRespostas = lista.stream().map(PerguntaDaAula::getRespostaId).filter(Objects::nonNull).distinct().toList();
		Map<Long, RespostaDoMentor> dadas = idsDasRespostas.isEmpty() ? Map.of()
				: respostas.findAllById(idsDasRespostas).stream().collect(Collectors.toMap(RespostaDoMentor::getId, Function.identity()));
		return lista.stream().map(p -> pergunta(p, marcadas.contains(p.getId()), leitor, p.respondida() ? dadas.get(p.getRespostaId()) : null)).toList();
	}

	private static PerguntaAoMentor pergunta(PerguntaDaAula p, boolean marquei, Long leitor, RespostaDoMentor r) {
		return new PerguntaAoMentor(String.valueOf(p.getId()), p.getTexto(), p.getCriadoEm(), p.getNoVideo(), p.getEuTambem(), marquei,
				p.getContaId().equals(leitor), r == null ? null : new RespostaNaAula(r.getTexto(), r.getRespondidaEm()));
	}

	/** A pergunta que ainda está na aula (não apagada). Fora disso, 404. */
	private PerguntaDaAula visivel(String id) {
		return perguntas.findById(numero(id, ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA))
			.filter(PerguntaDaAula::visivel)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA));
	}

	private static String textoDaResposta(String texto) {
		return MuralDaComunidade.texto(texto, RegrasDaComunidade.TEXTO_DA_RESPOSTA_DO_MENTOR, "Escreva a resposta do mentor.",
				"A resposta pode ter até 4.000 caracteres.");
	}

	/** O id de uma aula como o portal usa ("a" e o número). */
	private static String aula(String bruto) {
		String a = bruto == null ? "" : bruto.strip();
		if (!a.matches("a[1-9][0-9]{0,17}")) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.AULA_NAO_ENCONTRADA);
		}
		return a;
	}

	/** Ler as perguntas: o líder ou a equipe. */
	private static void exigirLeitor(PortalService.Pessoa pessoa) {
		if (!pessoa.equipe() && !pessoa.lider()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.SO_LIDERES);
		}
	}

	private static void exigirLider(PortalService.Pessoa pessoa) {
		if (pessoa.equipe()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.EQUIPE_SO_LE);
		}
		if (!pessoa.lider()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.SO_LIDERES);
		}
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
