package br.com.diagnosticolider.conteudos;

import java.text.Normalizer;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.AlternativaDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.AlternativaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.AulaDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.AulaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CategoriaDoConteudo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ClipeDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ConteudoDetalhe;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ConteudoResumo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.DadosDoConteudo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.EstruturaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MaterialDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ModuloDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ModuloPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.NovoConteudo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.PerguntaDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.PerguntaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.PublicacaoPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VideoDoPortal;
import br.com.diagnosticolider.conteudos.videos.Provedor;
import br.com.diagnosticolider.conteudos.videos.Video;

/**
 * O cadastro dos conteúdos no painel: criar, editar os dados (com a categoria), montar módulos e aulas
 * (com o vídeo e as perguntas do fim de cada módulo), a capa, os materiais e a publicação.
 * Todo conteúdo tem a mesma estrutura, seja qual for a categoria; o de um vídeo só é um módulo com uma aula.
 */
@Service
public class ConteudoAdminService {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	private static final int MAXIMO_MODULOS = 20;

	private static final int MAXIMO_AULAS = 40;

	private static final int MAXIMO_PERGUNTAS = 10;

	private static final int MAXIMO_MATERIAIS = 8;

	/** A pergunta para começar a conversa (o mesmo LIMITE_DA_PERGUNTA_PARA_COMECAR do painel). */
	static final int PERGUNTA_PARA_COMECAR = 300;

	private static final Map<String, String> TIPOS_DE_MATERIAL = Map.of(
			"pdf", "application/pdf",
			"docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			"xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			"pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation");

	private final ConteudoRepository conteudos;

	private final AulaRepository aulas;

	private final MentorRepository mentores;

	private final ColecaoRepository colecoes;

	private final FileiraPersonalizadaRepository personalizadas;

	private final ArquivosDoCatalogo arquivos;

	private final QuemEsta quem;

	private final TemaRepository temas;

	private final CategoriaRepository categorias;

	public ConteudoAdminService(ConteudoRepository conteudos, AulaRepository aulas, MentorRepository mentores, ColecaoRepository colecoes,
			FileiraPersonalizadaRepository personalizadas, ArquivosDoCatalogo arquivos, QuemEsta quem, TemaRepository temas,
			CategoriaRepository categorias) {
		this.conteudos = conteudos;
		this.aulas = aulas;
		this.mentores = mentores;
		this.colecoes = colecoes;
		this.personalizadas = personalizadas;
		this.arquivos = arquivos;
		this.quem = quem;
		this.temas = temas;
		this.categorias = categorias;
	}

	// ------------------------------------------------------------------ leitura

	@Transactional(readOnly = true)
	public List<ConteudoResumo> lista() {
		return conteudos.findAllByOrderByAtualizadoEmDesc().stream().map(this::resumo).toList();
	}

	@Transactional(readOnly = true)
	public ConteudoDetalhe detalhe(Long id) {
		return detalhe(buscar(id));
	}

	ConteudoResumo resumo(Conteudo c) {
		List<Aula> aulas = c.aulas();
		return new ConteudoResumo(c.getId(), c.getSlug(), CategoriaDoConteudo.de(c.getCategoria()), c.getNome(), c.getEstado(), c.getEstreia(),
				arquivos.imagem(c, LugarDaImagem.CARTAO), (int) Arrays.stream(LugarDaImagem.values()).filter(l -> !c.tem(l)).count(), c.getModulos().size(), aulas.size(), (int) aulas.stream().filter(a -> !a.temVideo()).count(),
				c.getMentores().stream().map(Mentor::getNome).toList(), c.getAtualizadoEm(), c.getAtualizadoPor(), c.isExclusivo(),
				c.getTrailer() != null);
	}

	private ConteudoDetalhe detalhe(Conteudo c) {
		List<ModuloDto> modulos = c.getModulos().stream()
			.map(m -> new ModuloDto(m.getId(), m.getNome(), m.getAulas().stream().map(this::aula).toList(),
					m.getPerguntas().stream()
						.map(p -> new PerguntaDto(p.getId(), p.getEnunciado(), p.getExplicacao(),
								p.getAlternativas().stream().map(a -> new AlternativaDto(a.getId(), a.getTexto(), a.isCorreta())).toList()))
						.toList()))
			.toList();
		return new ConteudoDetalhe(c.getId(), c.getSlug(), CategoriaDoConteudo.de(c.getCategoria()), c.getNome(), c.getResumo(), c.getEstado(), c.getEstreia(),
				c.getPublicadoEm(), c.getAno(), c.getNivel(), c.getTemas(), c.getClima(), c.getFaixas(), c.getPremios(), c.getSelo(),
				c.isOriginal(), c.getPopularidade(), imagens(c),
				c.getTrailer() == null ? null : c.getTrailer().link(),
				c.getPerguntaParaComecar(), c.getMentores().stream().map(m -> ConteudoDtos.MentorResumo.de(m, arquivos, 0, null)).toList(),
				modulos, c.getClipes().stream().map(this::clipe).toList(), pendencias(c, Conteudo.Estado.PUBLICADO), c.getAtualizadoEm(),
				c.getAtualizadoPor(), c.isExclusivo());
	}

	/** As imagens que o conteúdo tem, pelo código do lugar, na ordem do painel. */
	private Map<String, ConteudoDtos.Imagem> imagens(Conteudo c) {
		Map<String, ConteudoDtos.Imagem> imagens = new LinkedHashMap<>();
		for (LugarDaImagem lugar : LugarDaImagem.values()) {
			if (c.tem(lugar)) {
				imagens.put(lugar.codigo(), arquivos.imagem(c, lugar));
			}
		}
		return imagens;
	}

	private ClipeDto clipe(Clipe k) {
		return new ClipeDto(k.getId(), k.getVideo().link(), VideoDoPortal.de(k.getVideo()), k.getSegundos(), k.getFrase(),
				k.getMiniatura() == null ? null : arquivos.url(ArquivosDoCatalogo.caminhoDoClipe(k.getMiniatura(), 480)));
	}

	private AulaDto aula(Aula a) {
		return new AulaDto(a.getId(), a.getNome(), a.getResumo(),
				a.temVideo() ? a.getVideo().link() : null, a.getSegundos(), a.getMiniatura(),
				a.getMiniatura() == null ? null : arquivos.url(ArquivosDoCatalogo.caminhoDaMiniatura(a.getMiniatura(), 640)),
				a.getMateriais().stream().map(m -> new MaterialDto(m.getId(), m.getNome(), m.getTipo(), m.getBytes(), arquivos.url(m.getArquivo())))
					.toList());
	}

	// ------------------------------------------------------------------ criar e editar

	@Transactional
	public ConteudoDetalhe criar(NovoConteudo pedido) {
		Instant agora = Instant.now();
		String nome = pedido.nome().strip();
		Conteudo conteudo = new Conteudo(categoria(pedido.categoria()), nome, slugLivre(slugDe(nome), null), Year.now(FUSO).getValue(), agora,
				quem.nome());
		// Já com a primeira aula: no conteúdo de um vídeo só, é só colar o link; nos outros, renomear e somar aulas.
		Modulo modulo = new Modulo(conteudo, 1, "Módulo 1");
		modulo.getAulas().add(new Aula(modulo, 1, nome.length() > 120 ? nome.substring(0, 120) : nome));
		conteudo.getModulos().add(modulo);
		return detalhe(conteudos.save(conteudo));
	}

	/** O link do trailer já chega como fica guardado ({@link VideosDoCatalogo#enderecoDoTrailer}). */
	@Transactional
	public ConteudoDetalhe atualizar(Long id, DadosDoConteudo d) {
		Conteudo c = buscar(id);
		String pergunta = perguntaParaComecar(d.perguntaParaComecar());
		String slug = d.slug().strip();
		if (!slug.equals(c.getSlug()) && c.getEstado() != Conteudo.Estado.RASCUNHO) {
			throw new RegraNegocioException("O endereço não muda depois de publicado: os links já enviados parariam de abrir.").noCampo("slug");
		}
		if (conteudos.existsBySlugAndIdNot(slug, id)) {
			throw RegraNegocioException.conflito("Já existe um conteúdo com esse endereço. Escolha outro.").noCampo("slug");
		}
		c.categoria(categoria(d.categoria()));
		List<String> faixas = d.faixas() == null ? List.of() : d.faixas().stream().distinct().toList();
		// Só os temas do painel, com o nome escrito como lá (um apagado enquanto o conteúdo estava aberto sai).
		List<String> temasDoConteudo = TemaAdminService.soOsQueExistem(d.temas(), temas.findAll(), 6);
		c.dados(d.nome().strip(), slug, texto(d.resumo()), d.ano(), d.nivel(), temasDoConteudo, limpar(d.clima()), faixas, limpar(d.premios()),
				d.selo(), d.original(), d.popularidade());
		c.trailer(VideosDoCatalogo.noCampo("trailer", () -> video(d.trailer(), videosDe(c))));
		c.perguntaParaComecar(pergunta);
		List<Long> ids = d.mentores() == null ? List.of() : d.mentores().stream().distinct().toList();
		Map<Long, Mentor> porId = mentores.findAllById(ids).stream().collect(Collectors.toMap(Mentor::getId, Function.identity()));
		c.getMentores().clear();
		for (Long mentorId : ids) {
			Mentor m = porId.get(mentorId);
			if (m == null) {
				throw new RegraNegocioException("Um dos mentores escolhidos não existe mais. Recarregue a página.");
			}
			c.getMentores().add(m);
		}
		c.tocar(Instant.now(), quem.nome());
		return detalhe(c);
	}

	/**
	 * O vídeo de um link (nulo: vazio). O que está no Vimeo só fica se já era deste conteúdo: o painel devolve todos os links a cada vez que
	 * salva, e os vídeos novos entram pela Panda Video.
	 */
	static Video video(String link, Set<Video> osDeAntes) {
		if (link == null || link.isBlank()) {
			return null;
		}
		Video video = Video.de(link);
		if (video.provedor() == Provedor.VIMEO && !osDeAntes.contains(video)) {
			throw new RegraNegocioException(VideosDoCatalogo.AGORA_NA_PANDA);
		}
		return video;
	}

	/** Os vídeos que o conteúdo já tem: os das aulas e o do trailer. */
	private static Set<Video> videosDe(Conteudo c) {
		return Stream.concat(Stream.ofNullable(c.getTrailer()), c.aulas().stream().map(Aula::getVideo).filter(Objects::nonNull)).collect(Collectors.toSet());
	}

	/**
	 * A pergunta para começar a conversa sobre o conteúdo na comunidade: sem espaços nas pontas; vazia vira nula; mais
	 * de 300 caracteres é 422 no campo.
	 */
	static String perguntaParaComecar(String bruta) {
		String p = bruta == null ? "" : bruta.replace("\r\n", "\n").strip();
		if (p.isEmpty()) {
			return null;
		}
		if (p.length() > PERGUNTA_PARA_COMECAR) {
			throw new RegraNegocioException("A pergunta pode ter até 300 caracteres.").noCampo("perguntaParaComecar");
		}
		return p;
	}

	/**
	 * Os módulos, as aulas e as perguntas como o painel mostra (a lista inteira, na ordem). O que tem
	 * id continua o mesmo (com os materiais); o que sumiu sai; uma aula pode mudar de módulo. Os links dos
	 * vídeos já chegam como ficam guardados ({@link VideosDoCatalogo#enderecos}).
	 */
	@Transactional
	public ConteudoDetalhe salvarEstrutura(Long id, EstruturaPedido pedido) {
		Conteudo c = buscar(id);
		List<ModuloPedido> novos = pedido.modulos();
		if (novos.isEmpty()) {
			throw new RegraNegocioException("O conteúdo precisa de pelo menos um módulo.");
		}
		if (novos.size() > MAXIMO_MODULOS) {
			throw new RegraNegocioException("Use até " + MAXIMO_MODULOS + " módulos.");
		}

		Map<Long, Modulo> modulosAtuais = new HashMap<>();
		Map<Long, Aula> aulasAtuais = new HashMap<>();
		for (Modulo m : c.getModulos()) {
			modulosAtuais.put(m.getId(), m);
			for (Aula a : m.getAulas()) {
				aulasAtuais.put(a.getId(), a);
			}
		}
		Set<String> miniaturasAntes = aulasAtuais.values().stream().map(Aula::getMiniatura).filter(Objects::nonNull)
			.collect(Collectors.toSet());
		Set<Video> videosAntes = videosDe(c);
		Set<Long> aulasMantidas = new HashSet<>();
		List<Modulo> ordenados = new ArrayList<>();
		List<String> materiaisQueSaem = new ArrayList<>();

		int ordemModulo = 0;
		for (ModuloPedido mp : novos) {
			if (mp.aulas().size() > MAXIMO_AULAS) {
				throw new RegraNegocioException("Use até " + MAXIMO_AULAS + " aulas por módulo.");
			}
			Modulo modulo = mp.id() == null ? null : modulosAtuais.get(mp.id());
			if (modulo == null) {
				modulo = new Modulo(c, ordemModulo + 1, mp.nome().strip());
			}
			modulo.dados(++ordemModulo, mp.nome().strip());
			ordenados.add(modulo);

			List<Aula> aulasDoModulo = new ArrayList<>();
			int ordemAula = 0;
			for (AulaPedido ap : mp.aulas()) {
				Aula aula = ap.id() == null ? null : aulasAtuais.get(ap.id());
				if (aula != null && !aulasMantidas.add(aula.getId())) {
					throw new RegraNegocioException("Uma aula apareceu duas vezes. Recarregue a página.");
				}
				if (aula == null) {
					aula = new Aula(modulo, ordemAula + 1, ap.nome().strip());
				}
				else if (aula.getModulo() != modulo) {
					aula.getModulo().getAulas().remove(aula);
					aula.mudarDeModulo(modulo);
				}
				Video video = VideosDoCatalogo.naAula(ap.nome(), () -> video(ap.video(), videosAntes));
				aula.dados(++ordemAula, ap.nome().strip(), texto(ap.resumo()), video, ap.segundos(),
						video == null ? null : chaveDaMiniatura(ap.miniatura()));
				aulasDoModulo.add(aula);
			}
			modulo.getAulas().clear();
			modulo.getAulas().addAll(aulasDoModulo);
			salvarPerguntas(modulo, mp.perguntas() == null ? List.of() : mp.perguntas());
		}

		// As aulas que sumiram saem (com os arquivos dos materiais, depois do commit).
		for (Aula a : aulasAtuais.values()) {
			if (!aulasMantidas.contains(a.getId())) {
				a.getMateriais().forEach(m -> materiaisQueSaem.add(m.getArquivo()));
				a.getModulo().getAulas().remove(a);
				aulas.delete(a);
			}
		}
		c.getModulos().clear();
		c.getModulos().addAll(ordenados);
		c.tocar(Instant.now(), quem.nome());
		arquivos.apagarDepoisDoCommit(materiaisQueSaem);
		conteudos.flush();
		// As miniaturas que nenhuma aula usa mais saem do bucket (uma chave pode valer para várias aulas do mesmo vídeo).
		arquivos.apagarDepoisDoCommit(miniaturasAntes.stream()
			.filter(chave -> !aulas.existsByMiniatura(chave))
			.flatMap(chave -> ArquivosDoCatalogo.caminhosDaMiniatura(chave).stream())
			.toList());
		return detalhe(c);
	}

	private void salvarPerguntas(Modulo modulo, List<PerguntaPedido> pedidas) {
		if (pedidas.size() > MAXIMO_PERGUNTAS) {
			throw new RegraNegocioException("Use até " + MAXIMO_PERGUNTAS + " perguntas por módulo.");
		}
		Map<Long, Pergunta> atuais = modulo.getPerguntas().stream().filter(p -> p.getId() != null)
			.collect(Collectors.toMap(Pergunta::getId, Function.identity()));
		List<Pergunta> novas = new ArrayList<>();
		int ordem = 0;
		for (PerguntaPedido pp : pedidas) {
			List<AlternativaPedido> alternativas = pp.alternativas() == null ? List.of() : pp.alternativas();
			if (alternativas.stream().filter(AlternativaPedido::correta).count() != 1) {
				throw new RegraNegocioException("Marque uma alternativa certa em \"" + pp.enunciado().strip() + "\".");
			}
			Pergunta p = pp.id() == null ? null : atuais.get(pp.id());
			if (p == null) {
				p = new Pergunta(modulo, ordem + 1, pp.enunciado().strip());
			}
			p.dados(++ordem, pp.enunciado().strip(), texto(pp.explicacao()));
			Map<Long, Alternativa> alternativasAtuais = p.getAlternativas().stream().filter(a -> a.getId() != null)
				.collect(Collectors.toMap(Alternativa::getId, Function.identity()));
			List<Alternativa> novasAlternativas = new ArrayList<>();
			int ordemAlternativa = 0;
			for (AlternativaPedido ap : alternativas) {
				Alternativa a = ap.id() == null ? null : alternativasAtuais.get(ap.id());
				if (a == null) {
					a = new Alternativa(p, ordemAlternativa + 1, ap.texto().strip(), ap.correta());
				}
				a.dados(++ordemAlternativa, ap.texto().strip(), ap.correta());
				novasAlternativas.add(a);
			}
			p.getAlternativas().clear();
			p.getAlternativas().addAll(novasAlternativas);
			novas.add(p);
		}
		modulo.getPerguntas().clear();
		modulo.getPerguntas().addAll(novas);
	}

	// ------------------------------------------------------------------ publicação

	@Transactional
	public ConteudoDetalhe publicar(Long id, PublicacaoPedido pedido) {
		Conteudo c = buscar(id);
		List<String> faltam = pendencias(c, pedido.estado());
		if (pedido.estado() == Conteudo.Estado.EM_BREVE) {
			if (pedido.estreia() == null) {
				faltam = new ArrayList<>(faltam);
				faltam.add("a data de estreia");
			}
			else if (!pedido.estreia().isAfter(LocalDate.now(FUSO))) {
				throw new RegraNegocioException("A estreia precisa ser depois de hoje.").noCampo("estreia");
			}
		}
		if (!faltam.isEmpty()) {
			throw new RegraNegocioException("Para " + (pedido.estado() == Conteudo.Estado.EM_BREVE ? "anunciar" : "publicar") + ", falta "
					+ juntar(faltam) + ".");
		}
		c.publicacao(pedido.estado(), pedido.estreia(), Instant.now());
		c.tocar(Instant.now(), quem.nome());
		return detalhe(c);
	}

	/** Quem pode assistir: todos, ou só quem tem o plano pago. */
	@Transactional
	public ConteudoDetalhe acesso(Long id, boolean exclusivo) {
		Conteudo c = buscar(id);
		mudarAcesso(c, exclusivo);
		return detalhe(c);
	}

	/** O mesmo para vários de uma vez. Devolve a lista inteira, como a tela dos planos mostra. */
	@Transactional
	public List<ConteudoResumo> acesso(List<Long> ids, boolean exclusivo) {
		conteudos.findAllById(ids).forEach(c -> mudarAcesso(c, exclusivo));
		conteudos.flush();
		return lista();
	}

	private void mudarAcesso(Conteudo c, boolean exclusivo) {
		if (c.isExclusivo() != exclusivo) {
			c.exclusivo(exclusivo, Instant.now());
			c.tocar(Instant.now(), quem.nome());
		}
	}

	/** O que falta para o conteúdo ficar no estado pedido (vazio: pode). */
	static List<String> pendencias(Conteudo c, Conteudo.Estado estado) {
		List<String> faltam = new ArrayList<>();
		if (estado == Conteudo.Estado.RASCUNHO) {
			return faltam;
		}
		if (c.getResumo().isBlank()) {
			faltam.add("o resumo");
		}
		// As outras imagens podem vir depois: enquanto falta uma, a tela corta a do cartão.
		if (!c.tem(LugarDaImagem.CARTAO)) {
			faltam.add("a imagem do cartão");
		}
		if (estado == Conteudo.Estado.PUBLICADO) {
			List<Aula> aulas = c.aulas();
			if (aulas.isEmpty()) {
				faltam.add("pelo menos uma aula");
			}
			long semVideo = aulas.stream().filter(a -> !a.temVideo()).count();
			if (semVideo > 0) {
				faltam.add(aulas.size() == 1 ? "o vídeo" : semVideo == 1 ? "o vídeo de 1 aula" : "o vídeo de " + semVideo + " aulas");
			}
			if (!aulas.isEmpty() && c.getModulos().stream().anyMatch(m -> m.getAulas().isEmpty())) {
				faltam.add("aulas em todos os módulos");
			}
		}
		return faltam;
	}

	// ------------------------------------------------------------------ imagens e materiais

	/** A imagem de um lugar, um JPEG em cada largura dele (o painel os prepara). A de antes sai da S3 quando o banco confirma a troca. */
	@Transactional
	public ConteudoDetalhe enviarImagem(Long id, String onde, Map<Integer, byte[]> tamanhos) {
		LugarDaImagem lugar = LugarDaImagem.de(onde);
		Conteudo c = buscar(id);
		int[] medida = arquivos.gravarImagem(id, lugar, c.imagem(lugar).proximaVersao(), tamanhos);
		Integer anterior = c.trocarImagem(lugar, medida[0], medida[1]);
		c.tocar(Instant.now(), quem.nome());
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDaImagem(id, lugar, anterior));
		return detalhe(c);
	}

	@Transactional
	public ConteudoDetalhe removerImagem(Long id, String onde) {
		LugarDaImagem lugar = LugarDaImagem.de(onde);
		Conteudo c = buscar(id);
		if (lugar == LugarDaImagem.CARTAO && c.getEstado() != Conteudo.Estado.RASCUNHO) {
			throw new RegraNegocioException("Um conteúdo publicado precisa da imagem do cartão: envie outra no lugar.");
		}
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDaImagem(id, lugar, c.imagem(lugar).tirar()));
		c.tocar(Instant.now(), quem.nome());
		return detalhe(c);
	}

	@Transactional
	public ConteudoDetalhe enviarMaterial(Long conteudoId, Long aulaId, String nomeDoArquivo, byte[] conteudo) {
		Conteudo c = buscar(conteudoId);
		Aula aula = c.aulas().stream().filter(a -> a.getId().equals(aulaId)).findFirst()
			.orElseThrow(() -> new NaoEncontradoException("Aula não encontrada. Recarregue a página."));
		if (aula.getMateriais().size() >= MAXIMO_MATERIAIS) {
			throw new RegraNegocioException("Use até " + MAXIMO_MATERIAIS + " materiais por aula.");
		}
		if (conteudo == null || conteudo.length == 0) {
			throw new RegraNegocioException("Envie o arquivo do material.");
		}
		if (conteudo.length > ArquivosDoCatalogo.MAXIMO_MATERIAL) {
			throw new RegraNegocioException("O material passa de 20 MB. Use um arquivo menor.");
		}
		String nome = nomeDoArquivo == null ? "material" : nomeDoArquivo.strip();
		String extensao = nome.contains(".") ? nome.substring(nome.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
		String tipo = TIPOS_DE_MATERIAL.get(extensao);
		boolean pdf = conteudo.length > 4 && conteudo[0] == '%' && conteudo[1] == 'P' && conteudo[2] == 'D' && conteudo[3] == 'F';
		boolean office = conteudo.length > 2 && conteudo[0] == 'P' && conteudo[1] == 'K';
		if (tipo == null || ("pdf".equals(extensao) ? !pdf : !office)) {
			throw new RegraNegocioException("Envie o material em PDF, Word, Excel ou PowerPoint.");
		}
		String caminho = arquivos.gravarMaterial(conteudoId, aulaId, nome, tipo, conteudo);
		String titulo = nome.contains(".") ? nome.substring(0, nome.lastIndexOf('.')) : nome;
		titulo = titulo.length() > 120 ? titulo.substring(0, 120) : titulo;
		aula.getMateriais().add(new Material(aula, aula.getMateriais().size() + 1, titulo, caminho, tipo, conteudo.length, Instant.now()));
		c.tocar(Instant.now(), quem.nome());
		conteudos.flush();
		return detalhe(c);
	}

	@Transactional
	public ConteudoDetalhe renomearMaterial(Long conteudoId, Long materialId, String nome) {
		Conteudo c = buscar(conteudoId);
		material(c, materialId).renomear(nome.strip());
		c.tocar(Instant.now(), quem.nome());
		return detalhe(c);
	}

	@Transactional
	public ConteudoDetalhe apagarMaterial(Long conteudoId, Long materialId) {
		Conteudo c = buscar(conteudoId);
		Material m = material(c, materialId);
		m.getAula().getMateriais().remove(m);
		arquivos.apagarDepoisDoCommit(List.of(m.getArquivo()));
		c.tocar(Instant.now(), quem.nome());
		return detalhe(c);
	}

	@Transactional
	public void apagar(Long id) {
		Conteudo c = buscar(id);
		List<String> caminhos = new ArrayList<>(ArquivosDoCatalogo.caminhosDasImagens(c));
		c.aulas().forEach(a -> a.getMateriais().forEach(m -> caminhos.add(m.getArquivo())));
		c.getClipes().stream().map(Clipe::getMiniatura).filter(Objects::nonNull)
			.forEach(chave -> caminhos.addAll(ArquivosDoCatalogo.caminhosDoClipe(chave)));
		Set<String> miniaturas = c.aulas().stream().map(Aula::getMiniatura).filter(Objects::nonNull).collect(Collectors.toSet());
		// Sai das coleções e das fileiras personalizadas pelo JPA, que renumera as posições. Só com o
		// cascade do banco, a lista ficaria com um buraco, e o Hibernate leria um conteúdo nulo no lugar.
		colecoes.findByConteudosContains(c).forEach(x -> x.getConteudos().remove(c));
		personalizadas.findByConteudosContains(c).forEach(x -> x.getConteudos().remove(c));
		conteudos.delete(c);
		conteudos.flush();
		miniaturas.stream().filter(chave -> !aulas.existsByMiniatura(chave))
			.forEach(chave -> caminhos.addAll(ArquivosDoCatalogo.caminhosDaMiniatura(chave)));
		arquivos.apagarDepoisDoCommit(caminhos);
	}

	/** A chave da miniatura que o painel manda (a que veio ao colar o link); qualquer outra coisa vira nula. */
	static String chaveDaMiniatura(String valor) {
		return valor != null && valor.matches("[0-9a-f]{16}") ? valor : null;
	}

	// ------------------------------------------------------------------ apoio

	Conteudo buscar(Long id) {
		return conteudos.findById(id).orElseThrow(() -> new NaoEncontradoException("Conteúdo não encontrado."));
	}

	/** A categoria escolhida; uma apagada por outra pessoa enquanto o conteúdo estava aberto não serve. */
	private Categoria categoria(Long id) {
		return categorias.findById(id)
			.orElseThrow(() -> new RegraNegocioException("Essa categoria não existe mais. Recarregue a página.").noCampo("categoria"));
	}

	private static Material material(Conteudo c, Long materialId) {
		return c.aulas().stream().flatMap(a -> a.getMateriais().stream()).filter(m -> m.getId().equals(materialId)).findFirst()
			.orElseThrow(() -> new NaoEncontradoException("Material não encontrado. Recarregue a página."));
	}

	/** Um endereço livre a partir do nome ("destrave-a-sua-carreira", "-2", "-3"...). */
	String slugLivre(String base, Long ignorar) {
		String slug = base;
		for (int n = 2; ignorar == null ? conteudos.existsBySlug(slug) : conteudos.existsBySlugAndIdNot(slug, ignorar); n++) {
			slug = base + "-" + n;
		}
		return slug;
	}

	/** "Destrave a sua carreira!" → "destrave-a-sua-carreira". */
	static String slugDe(String nome) {
		String slug = Normalizer.normalize(nome, Normalizer.Form.NFD)
			.replaceAll("\\p{M}", "")
			.toLowerCase(Locale.ROOT)
			.replaceAll("[^a-z0-9]+", "-")
			.replaceAll("(^-|-$)", "");
		if (slug.length() > 70) {
			slug = slug.substring(0, 70).replaceAll("-$", "");
		}
		return slug.isEmpty() ? "conteudo" : slug;
	}

	private static List<String> limpar(List<String> lista) {
		return lista == null ? List.of() : lista.stream().filter(Objects::nonNull).map(String::strip).filter(s -> !s.isEmpty()).distinct().toList();
	}

	private static String texto(String valor) {
		return valor == null ? "" : valor.strip();
	}

	/** "o resumo, a imagem do cartão e o vídeo de 2 aulas". */
	private static String juntar(List<String> itens) {
		if (itens.size() == 1) {
			return itens.get(0);
		}
		return String.join(", ", itens.subList(0, itens.size() - 1)) + " e " + itens.get(itens.size() - 1);
	}

}
