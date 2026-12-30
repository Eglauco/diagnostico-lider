package br.com.diagnosticolider.comunidade;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.Membro;
import br.com.diagnosticolider.comunidade.EntradaNaComunidade.Contexto;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Assinatura;
import br.com.diagnosticolider.comunidade.PerguntasDtos.AulaDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.DeNovo;
import br.com.diagnosticolider.comunidade.PerguntasDtos.EuTambemFeito;
import br.com.diagnosticolider.comunidade.PerguntasDtos.MinhaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.NovaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaAoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasDaAula;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ResolveuFeito;
import br.com.diagnosticolider.comunidade.PerguntasDtos.RespostaNaAula;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As perguntas das aulas, do lado de quem pergunta (o painel Perguntas do player e as "Minhas perguntas"). A pergunta ao
 * mentor fica na aula para todos, sem o nome de quem perguntou, a não ser que a pessoa escolha mostrar (V56). Falar com a
 * equipe é no Suporte (V60): as perguntas particulares à equipe de antes dele continuam nas "Minhas perguntas", com as
 * respostas. Quem responde usa a {@link FilaDasPerguntas}. Sem prazo de resposta prometido.
 */
@Service
class PerguntasAoMentor {

	/** Na aula: as respondidas primeiro, depois as mais marcadas, depois as mais novas. */
	static final Comparator<PerguntaDaAula> NA_AULA = Comparator.comparing(PerguntaDaAula::respondida)
		.thenComparingInt(PerguntaDaAula::getEuTambem)
		.thenComparing(PerguntaDaAula::getCriadoEm)
		.thenComparing(PerguntaDaAula::getId)
		.reversed();

	private static final Comparator<PerguntaDaAula> NA_CONVERSA = Comparator.comparing(PerguntaDaAula::getCriadoEm)
		.thenComparing(PerguntaDaAula::getId);

	private final EntradaNaComunidade entrada;

	private final PerguntaDaAulaRepository perguntas;

	private final RespostaDoMentorRepository respostas;

	private final ConsultasDasPerguntas consultas;

	private final ConsultasDaComunidade comunidade;

	private final CatalogoService catalogo;

	private final AvisosDaComunidade avisos;

	private final QuemResponde quemResponde;

	private final AcessoAosExclusivos acesso;

	PerguntasAoMentor(EntradaNaComunidade entrada, PerguntaDaAulaRepository perguntas, RespostaDoMentorRepository respostas,
			ConsultasDasPerguntas consultas, ConsultasDaComunidade comunidade, CatalogoService catalogo, AvisosDaComunidade avisos,
			QuemResponde quemResponde, AcessoAosExclusivos acesso) {
		this.entrada = entrada;
		this.perguntas = perguntas;
		this.respostas = respostas;
		this.consultas = consultas;
		this.comunidade = comunidade;
		this.catalogo = catalogo;
		this.avisos = avisos;
		this.quemResponde = quemResponde;
		this.acesso = acesso;
	}

	// ------------------------------------------------------------------ ler

	/**
	 * As perguntas de uma aula, para qualquer líder, mentor ou alguém da equipe. As particulares só aparecem para quem
	 * perguntou, e cada um deixa de ver as que denunciou e as de quem bloqueou. "Perguntar de novo" vem dentro da primeira
	 * pergunta.
	 */
	@Transactional(readOnly = true)
	public PerguntasDaAula daAula(PortalService.Pessoa pessoa, String conteudo, String aula) {
		exigirLeitor(pessoa);
		String slug = MuralDaComunidade.slug(conteudo);
		String idDaAula = aula(aula);
		Long leitor = leitor(pessoa);
		List<PerguntaDaAula> lista = perguntas.daAula(slug, idDaAula)
			.stream()
			.filter(p -> p.getComunidade().equals(RegrasDaComunidade.de(pessoa)))
			.filter(p -> !p.isParticular() || p.getContaId().equals(leitor))
			.filter(aVista(leitor))
			.toList();
		Map<Long, List<PerguntaDaAula>> conversas = conversas(lista);
		List<PerguntaDaAula> primeiras = conversas.values().stream().map(List::getFirst).sorted(NA_AULA).toList();
		Vista vista = vista(lista, pessoa);
		return new PerguntasDaAula(primeiras.stream().map(p -> vista.conversa(conversas.get(p.raiz()))).toList(),
				!quemResponde.mentoresDe(slug, RegrasDaComunidade.de(pessoa)).isEmpty(), ensina(pessoa, slug));
	}

	/**
	 * As suas perguntas, de todas as aulas e as feitas à equipe, com a conversa que mexeu por último primeiro (a equipe não
	 * pergunta: vazia).
	 */
	@Transactional(readOnly = true)
	public List<MinhaPergunta> minhas(PortalService.Pessoa pessoa) {
		exigirLeitor(pessoa);
		if (leitor(pessoa) == null) {
			return List.of();
		}
		List<PerguntaDaAula> lista = perguntas.daConta(pessoa.contaId());
		if (lista.isEmpty()) {
			return List.of();
		}
		Vista vista = vista(lista, pessoa);
		Map<String, CatalogoService.ConteudoNoMapa> mapa = catalogo.mapa();
		return conversas(lista).values().stream().map(conversa -> {
			PerguntaDaAula p = conversa.getFirst();
			PerguntaAoMentor f = vista.conversa(conversa);
			AulaDaFila aula = FilaDasPerguntas.aulaDoMapa(mapa, p.getConteudo(), p.getAula());
			return new MinhaPergunta(f.id(), f.texto(), f.criadoEm(), f.noVideo(), f.euTambem(), f.marquei(), f.sua(), f.resposta(),
					f.para(), f.particular(), f.passada(), f.quemVeONome(), f.autor(), f.continuacoes(), p.getConteudo(), p.getAula(),
					aula == null ? null : aula.conteudoNome(), aula == null ? null : aula.nome());
		}).toList();
	}

	// ------------------------------------------------------------------ perguntar

	/**
	 * Pergunta ao mentor da aula (o líder e o mentor, mesmo antes de aceitar as regras da comunidade; a equipe só lê). A pergunta é
	 * sobre a aula: só quem pode assistir pergunta. Os mentores do conteúdo recebem o aviso.
	 */
	@Transactional
	public PerguntaAoMentor perguntar(PortalService.Pessoa pessoa, NovaPergunta pedido) {
		Contexto c = entrada.paraPerguntar(pessoa);
		acesso.exigir(pessoa, pedido.conteudo());
		QuemVeONome quemVe = opcao(QuemVeONome.class, pedido.quemVeONome(), QuemVeONome.NINGUEM, "Escolha quem vê o seu nome.",
				"quemVeONome");
		CatalogoService.AulaCitavel aula = aulaCitavel(pedido);
		if (ensina(pessoa, aula.conteudo())) {
			throw ErrosDaComunidade.regra("Este conteúdo é seu: as perguntas dele chegam em “Perguntas das aulas”.");
		}
		String texto = textoDaPergunta(pedido.texto());
		PerguntaDaAula nova = new PerguntaDaAula(c.contaId(), c.comunidade(), aula.conteudo(), aula.aula(), texto,
				noVideo(pedido.noVideo()), TermosDaBusca.normalizar(texto), entrada.agora());
		nova.mostrarNome(quemVe);
		PerguntaDaAula p = perguntas.save(nova);
		avisos.perguntaNova(p, aula.conteudoNome(), aula.nome(), quemResponde.mentoresDe(aula.conteudo(), c.comunidade()));
		return vista(List.of(p), pessoa).conversa(List.of(p));
	}

	/**
	 * "Perguntar de novo": continua a conversa depois da resposta, com quem respondeu por último e a mesma escolha do nome.
	 * Só quem perguntou, uma pergunta por vez.
	 */
	@Transactional
	public PerguntaAoMentor deNovo(PortalService.Pessoa pessoa, String id, DeNovo pedido) {
		Contexto c = entrada.paraPerguntar(pessoa);
		PerguntaDaAula p = sua(c, id, "Só quem perguntou pode continuar esta conversa.");
		acesso.exigir(pessoa, p.getConteudo());
		String texto = textoDaPergunta(pedido.texto());
		// Dois toques no botão ao mesmo tempo não abrem duas perguntas.
		perguntas.travar(p.raiz());
		List<PerguntaDaAula> conversa = new ArrayList<>(perguntas.conversas(List.of(p.raiz())));
		PerguntaDaAula ultima = conversa.getLast();
		if (ultima.isParticular() && ultima.getDestino() == DestinoDaPergunta.EQUIPE) {
			throw ErrosDaComunidade.regra("Para falar com a equipe, abra o Suporte.");
		}
		if (!ultima.respondida()) {
			throw ErrosDaComunidade.conflito("Espere a resposta da sua última pergunta para perguntar de novo.");
		}
		if (conversa.size() >= RegrasDaComunidade.PERGUNTAS_POR_CONVERSA) {
			throw ErrosDaComunidade.conflito("Esta conversa ficou longa. Faça uma pergunta nova na aula.");
		}
		PerguntaDaAula nova = new PerguntaDaAula(c.contaId(), c.comunidade(), p.getConteudo(), p.getAula(), texto,
				p.getAula() == null ? null : noVideo(pedido.noVideo()), TermosDaBusca.normalizar(texto), entrada.agora());
		nova.continuar(conversa.getFirst(), ultima);
		conversa.add(perguntas.save(nova));
		if (nova.getDestino() == DestinoDaPergunta.MENTOR) {
			AulaDaFila aula = FilaDasPerguntas.aulaDoMapa(catalogo.mapa(), nova.getConteudo(), nova.getAula());
			avisos.perguntaNova(nova, aula.conteudoNome(), aula.nome(), quemResponde.mentoresDe(nova.getConteudo(), nova.getComunidade()));
		}
		return vista(conversa, pessoa).conversa(conversa);
	}

	/**
	 * Muda quem vê o seu nome na conversa inteira (vale na hora, também nas perguntas já respondidas). Esconder o nome não depende
	 * dos Termos de uso.
	 */
	@Transactional
	public PerguntaAoMentor mostrarNome(PortalService.Pessoa pessoa, String id, String quem) {
		Contexto c = entrada.paraDenunciar(pessoa);
		PerguntaDaAula p = sua(c, id, "Só quem perguntou escolhe quem vê o nome.");
		if (p.isParticular()) {
			throw ErrosDaComunidade.regra("As perguntas à equipe são particulares: só você e a equipe veem.");
		}
		QuemVeONome quemVe = opcao(QuemVeONome.class, quem, null, "Escolha quem vê o seu nome.", "quemVeONome");
		List<PerguntaDaAula> conversa = perguntas.conversas(List.of(p.raiz()));
		conversa.forEach(x -> x.mostrarNome(quemVe));
		return vista(conversa, pessoa).conversa(conversa);
	}

	/** Marca ou desmarca o "Eu também" numa pergunta de um colega (na sua, não). */
	@Transactional
	public EuTambemFeito euTambem(PortalService.Pessoa pessoa, String id, boolean marcado) {
		Contexto c = entrada.paraPerguntar(pessoa);
		PerguntaDaAula p = visivel(c, id);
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

	/**
	 * "Resolveu minha dúvida": qualquer líder marca a resposta que ajudou, não só quem perguntou. O mentor que respondeu
	 * recebe um aviso na primeira vez, sem o nome de quem marcou.
	 */
	@Transactional
	public ResolveuFeito resolveu(PortalService.Pessoa pessoa, String idDaResposta, boolean marcado) {
		Contexto c = entrada.paraPerguntar(pessoa);
		String naoExiste = "Esta resposta não está mais na aula.";
		RespostaDoMentor r = respostas.findById(numero(idDaResposta, naoExiste)).orElseThrow(() -> ErrosDaComunidade.naoEncontrado(naoExiste));
		PerguntaDaAula p = perguntas.findByRespostaIdInOrderByCriadoEmAscIdAsc(List.of(r.getId()))
			.stream()
			.filter(podeVer(c))
			.findFirst()
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(naoExiste));
		if (r.doMentor() && pessoa.mentor() && Objects.equals(r.getMentorId(), pessoa.comoMentor().id())) {
			throw ErrosDaComunidade.proibido("Esta resposta é sua.");
		}
		if (marcado) {
			if (consultas.marcarResolveu(c.contaId(), r.getId(), entrada.agora()) && r.doMentor()) {
				quemResponde.mentoresDe(r.getConteudo(), p.getComunidade())
					.stream()
					.filter(m -> Objects.equals(m.mentorId(), r.getMentorId()))
					.map(ComAcesso::contaId)
					.filter(Objects::nonNull)
					.forEach(conta -> avisos.resolveuADuvida(conta, r, p.getTexto()));
			}
		}
		else {
			consultas.desmarcarResolveu(c.contaId(), r.getId());
		}
		return new ResolveuFeito(consultas.recontarResolveu(r.getId()), marcado);
	}

	/** Apaga uma pergunta sua, enquanto ela não tem resposta (depois, ela fica guardada). */
	@Transactional
	public void apagar(PortalService.Pessoa pessoa, String id) {
		PerguntaDaAula p = sua(entrada.paraDenunciar(pessoa), id, "Só quem perguntou pode apagar esta pergunta.");
		if (p.respondida()) {
			throw ErrosDaComunidade.conflito("Esta pergunta já tem resposta e fica guardada.");
		}
		p.apagar(entrada.agora());
		avisos.perguntaSaiuDaFila(p.getId());
	}

	// ------------------------------------------------------------------ como cada um vê

	/** As perguntas como a tela mostra a uma pessoa: o que ela marcou, quem assina cada resposta e os nomes à vista. */
	private record Vista(Long leitor, Set<Long> marcadas, Map<Long, RespostaDoMentor> dadas, Map<Long, Assinatura> assinaturas,
			Set<Long> resolvidas, Map<Long, Membro> autores) {

		PerguntaAoMentor conversa(List<PerguntaDaAula> conversa) {
			return pergunta(conversa.getFirst(), conversa.stream().skip(1).map(p -> pergunta(p, List.of())).toList());
		}

		private PerguntaAoMentor pergunta(PerguntaDaAula p, List<PerguntaAoMentor> continuacoes) {
			boolean sua = p.getContaId().equals(leitor);
			RespostaDoMentor r = p.respondida() ? dadas.get(p.getRespostaId()) : null;
			return new PerguntaAoMentor(String.valueOf(p.getId()), p.getTexto(), p.getCriadoEm(), p.getNoVideo(), p.getEuTambem(),
					marcadas.contains(p.getId()), sua, r == null ? null : new RespostaNaAula(String.valueOf(r.getId()), r.getTexto(),
							r.getRespondidaEm(), assinaturas.get(r.getId()), r.getResolveu(), resolvidas.contains(r.getId())),
					p.getDestino().name(), p.isParticular(), p.getPassadaPor() != null, sua ? p.getQuemVeONome().name() : null,
					mostraONome(p) ? autores.get(p.getContaId()) : null, continuacoes);
		}

	}

	private Vista vista(List<PerguntaDaAula> lista, PortalService.Pessoa pessoa) {
		Long leitor = leitor(pessoa);
		if (lista.isEmpty()) {
			return new Vista(leitor, Set.of(), Map.of(), Map.of(), Set.of(), Map.of());
		}
		Set<Long> marcadas = leitor == null ? Set.of() : consultas.marcadas(leitor, lista.stream().map(PerguntaDaAula::getId).toList());
		List<Long> idsDasRespostas = lista.stream().map(PerguntaDaAula::getRespostaId).filter(Objects::nonNull).distinct().toList();
		Map<Long, RespostaDoMentor> dadas = idsDasRespostas.isEmpty() ? Map.of()
				: respostas.findAllById(idsDasRespostas).stream().collect(Collectors.toMap(RespostaDoMentor::getId, Function.identity()));
		Set<Long> resolvidas = leitor == null || dadas.isEmpty() ? Set.of() : consultas.resolveram(leitor, dadas.keySet());
		return new Vista(leitor, marcadas, dadas, dadas.isEmpty() ? Map.of() : quemResponde.assinaturas(dadas.values()), resolvidas,
				autores(lista.stream().filter(PerguntasAoMentor::mostraONome).map(PerguntaDaAula::getContaId).distinct().toList(),
						pessoa.contaId()));
	}

	private static boolean mostraONome(PerguntaDaAula p) {
		return p.getQuemVeONome() == QuemVeONome.TODOS && !p.isParticular();
	}

	/** Quem mostra o nome a todos, menos quem o leitor não vê na comunidade (um bloqueou o outro, o perfil escondido). */
	private Map<Long, Membro> autores(List<Long> contas, Long leitor) {
		if (contas.isEmpty()) {
			return Map.of();
		}
		Set<Long> aVista = comunidade.quemVe(contas, leitor);
		return comunidade.cartoes(contas)
			.entrySet()
			.stream()
			.filter(e -> aVista.contains(e.getKey()) || e.getKey().equals(leitor))
			.collect(Collectors.toMap(Map.Entry::getKey, e -> CartoesDaComunidade.membro(e.getValue())));
	}

	/** As perguntas por conversa (a primeira e as que a continuam, em ordem), na ordem em que cada uma aparece na lista. */
	private static Map<Long, List<PerguntaDaAula>> conversas(List<PerguntaDaAula> lista) {
		Map<Long, List<PerguntaDaAula>> mapa = new LinkedHashMap<>();
		lista.forEach(p -> mapa.computeIfAbsent(p.raiz(), x -> new ArrayList<>()).add(p));
		mapa.values().forEach(c -> c.sort(NA_CONVERSA));
		return mapa;
	}

	// ------------------------------------------------------------------ apoio

	/** Quem lê, para o que é "seu": nulo para a equipe, que não pergunta nem marca. */
	private static Long leitor(PortalService.Pessoa pessoa) {
		return pessoa.equipe() && !pessoa.mentor() ? null : pessoa.contaId();
	}

	/**
	 * Quem ensina o conteúdo não pergunta nele: responde. O mentor de demonstração não ensina em nenhum, só responde as contas de teste, e
	 * por isso também pergunta.
	 */
	private boolean ensina(PortalService.Pessoa pessoa, String slug) {
		return pessoa.mentor() && !pessoa.teste() && quemResponde.conteudosDe(pessoa.comoMentor().id()).contains(slug);
	}

	private CatalogoService.AulaCitavel aulaCitavel(NovaPergunta pedido) {
		String slug = MuralDaComunidade.slug(pedido.conteudo());
		Optional<CatalogoService.AulaCitavel> aula = catalogo.aulaCitavel(slug, pedido.aula());
		return aula.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(catalogo.citavel(slug).isPresent() ? ErrosDaComunidade.AULA_NAO_ENCONTRADA
				: ErrosDaComunidade.CONTEUDO_NAO_ENCONTRADO));
	}

	/** No ar, da comunidade da pessoa e à vista dela; a particular, só a dela. */
	private Predicate<PerguntaDaAula> podeVer(Contexto c) {
		Predicate<PerguntaDaAula> daPessoa = p -> p.visivel() && p.getComunidade().equals(c.comunidade())
				&& (!p.isParticular() || p.getContaId().equals(c.contaId()));
		return daPessoa.and(aVista(c.contaId()));
	}

	/**
	 * Menos as perguntas que a pessoa denunciou (a primeira leva as que a continuam) e as de quem ela bloqueou ou a bloqueou. Do
	 * bloqueio, só as que mostram o nome a todos: se as sem nome também sumissem, bloquear alguém contaria quem as fez.
	 */
	private Predicate<PerguntaDaAula> aVista(Long leitor) {
		if (leitor == null) {
			return p -> true;
		}
		Set<Long> denunciadas = comunidade.ocultosPara(leitor, CartoesDaComunidade.PERGUNTA);
		Set<Long> bloqueios = comunidade.bloqueiosDe(leitor);
		return p -> p.getContaId().equals(leitor) || !p.daConversaDe(denunciadas) && !(mostraONome(p) && bloqueios.contains(p.getContaId()));
	}

	/** A pergunta que a pessoa ainda pode ver. Fora disso, 404. */
	private PerguntaDaAula visivel(Contexto c, String id) {
		return perguntas.findById(numero(id, ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA))
			.filter(podeVer(c))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA));
	}

	private PerguntaDaAula sua(Contexto c, String id, String recusa) {
		PerguntaDaAula p = visivel(c, id);
		if (!p.getContaId().equals(c.contaId())) {
			throw ErrosDaComunidade.proibido(recusa);
		}
		return p;
	}

	private static String textoDaPergunta(String texto) {
		return MuralDaComunidade.texto(texto, RegrasDaComunidade.TEXTO_DA_PERGUNTA, "Escreva a sua pergunta.",
				"A pergunta pode ter até 600 caracteres.");
	}

	private static Integer noVideo(Integer noVideo) {
		if (noVideo != null && (noVideo < 0 || noVideo > RegrasDaComunidade.NO_VIDEO_MAXIMO)) {
			throw ErrosDaComunidade.invalido("O ponto do vídeo não está nesta aula.", "noVideo");
		}
		return noVideo;
	}

	/** Uma das opções pelo nome. Vazio: o padrão (sem padrão, é um erro). */
	private static <E extends Enum<E>> E opcao(Class<E> tipo, String valor, E padrao, String erro, String campo) {
		if (vazio(valor) && padrao != null) {
			return padrao;
		}
		for (E e : tipo.getEnumConstants()) {
			if (valor != null && e.name().equals(valor.strip())) {
				return e;
			}
		}
		throw ErrosDaComunidade.invalido(erro, campo);
	}

	private static boolean vazio(String texto) {
		return texto == null || texto.isBlank();
	}

	/** O id de uma aula como o portal usa ("a" e o número). */
	private static String aula(String bruto) {
		String a = bruto == null ? "" : bruto.strip();
		if (!a.matches("a[1-9][0-9]{0,17}")) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.AULA_NAO_ENCONTRADA);
		}
		return a;
	}

	/** Ler as perguntas: o líder, o mentor ou a equipe. */
	private static void exigirLeitor(PortalService.Pessoa pessoa) {
		if (!pessoa.equipe() && !pessoa.lider() && !pessoa.mentor()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.SO_LIDERES);
		}
	}

	static long numero(String id, String mensagem) {
		try {
			return Long.parseLong(id == null ? "" : id.strip());
		}
		catch (NumberFormatException e) {
			throw ErrosDaComunidade.naoEncontrado(mensagem);
		}
	}

}
