package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.conteudos.ConteudoDtos.AlternativaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.AulaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CatalogoDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CategoriaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ColecaoDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.FileiraDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ImagemDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MaterialDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MentorDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ModuloDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.PerguntaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TituloDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VideoDoPortal;

/**
 * O catálogo que o Portal do Líder lê, no formato do front: os conteúdos publicados (com as aulas, os
 * vídeos, os materiais e as perguntas) e os "em breve" (sem os vídeos), as categorias, as coleções
 * publicadas, o destaque, as fileiras da home (com as personalizadas) e os endereços das imagens em
 * cada tamanho.
 */
@Service
public class CatalogoService {

	private static final DateTimeFormatter ESTREIA = DateTimeFormatter.ofPattern("d 'de' MMMM", Locale.forLanguageTag("pt-BR"));

	private final ConteudoRepository conteudos;

	private final ColecaoRepository colecoes;

	private final VitrineRepository vitrines;

	private final FileiraPersonalizadaRepository personalizadas;

	private final ArquivosDoCatalogo arquivos;

	private final TemaRepository temas;

	private final CategoriaRepository categorias;

	CatalogoService(ConteudoRepository conteudos, ColecaoRepository colecoes, VitrineRepository vitrines, FileiraPersonalizadaRepository personalizadas,
			ArquivosDoCatalogo arquivos, TemaRepository temas, CategoriaRepository categorias) {
		this.conteudos = conteudos;
		this.colecoes = colecoes;
		this.vitrines = vitrines;
		this.personalizadas = personalizadas;
		this.arquivos = arquivos;
		this.temas = temas;
		this.categorias = categorias;
	}

	@Transactional(readOnly = true)
	public CatalogoDoPortal catalogo() {
		List<Conteudo> visiveis = conteudos.findByEstadoIn(List.of(Conteudo.Estado.PUBLICADO, Conteudo.Estado.EM_BREVE));
		Map<String, ImagemDoPortal> imagens = new LinkedHashMap<>();
		List<TituloDoPortal> titulos = visiveis.stream().map(c -> titulo(c, imagens)).toList();
		Set<String> slugs = visiveis.stream().map(Conteudo::getSlug).collect(Collectors.toSet());

		List<ColecaoDoPortal> colecoesDoPortal = colecoes.findByPublicadaTrue().stream()
			.map(c -> new ColecaoDoPortal(c.getSlug(), c.getNome(), c.getNomeDeCima(), c.getNomeDeBaixo(), c.getDescricao(),
					c.getConteudos().stream().filter(Objects::nonNull).map(Conteudo::getSlug).filter(slugs::contains).toList(), fundo(c, imagens)))
			.filter(c -> !c.itens().isEmpty())
			.toList();
		Set<String> colecoesVisiveis = colecoesDoPortal.stream().map(ColecaoDoPortal::id).collect(Collectors.toSet());

		Vitrine v = vitrines.findById(Vitrine.UNICA).orElse(null);
		String destaque = v == null || v.getDestaque() == null || v.getDestaque().getEstado() != Conteudo.Estado.PUBLICADO ? null
				: v.getDestaque().getSlug();

		// As personalizadas que estão na home e têm o que mostrar (sem nenhum conteúdo visível, a fileira some).
		List<FileiraDoPortal> fileirasDoPortal = new ArrayList<>();
		if (v != null && v.getFileiras().stream().anyMatch(f -> f.startsWith(VitrineAdminService.FILEIRA))) {
			Map<Long, FileiraPersonalizada> porId = personalizadas.findAll().stream()
				.collect(Collectors.toMap(FileiraPersonalizada::getId, Function.identity()));
			for (String codigo : v.getFileiras()) {
				Long id = VitrineAdminService.idDaFileira(codigo);
				FileiraPersonalizada f = id == null ? null : porId.get(id);
				List<String> itens = f == null ? List.of() : itensDaFileira(f, slugs);
				if (!itens.isEmpty()) {
					fileirasDoPortal.add(new FileiraDoPortal(String.valueOf(f.getId()), f.getNome(), f.getFrase(), f.isNumerada(), itens));
				}
			}
		}
		Set<String> personalizadasVisiveis = fileirasDoPortal.stream().map(f -> VitrineAdminService.FILEIRA + f.id()).collect(Collectors.toSet());

		Map<Long, Mentor> mentoresVisiveis = new LinkedHashMap<>();
		visiveis.forEach(c -> c.getMentores().forEach(m -> mentoresVisiveis.putIfAbsent(m.getId(), m)));

		// Todas, na ordem do painel: uma categoria ainda sem conteúdo à mostra tem a página "a caminho".
		List<CategoriaDoPortal> categoriasDoPortal = categorias.findAllByOrderByPosicaoAscIdAsc().stream()
			.map(c -> new CategoriaDoPortal(c.getSlug(), c.getNome(), c.getPlural(), c.getDescricao(), c.getPontos(), c.isNoMenu()))
			.toList();
		Set<String> slugsDasCategorias = categoriasDoPortal.stream().map(CategoriaDoPortal::id).collect(Collectors.toSet());

		List<String> fileiras = v == null ? List.of()
				: fileirasDoPortal(v.getFileiras(), colecoesVisiveis, personalizadasVisiveis, mentoresVisiveis.keySet(), slugsDasCategorias);

		// Na ordem da página Mentores, a do painel.
		List<MentorDoPortal> mentores = new ArrayList<>();
		for (Mentor m : naOrdemDoPainel(mentoresVisiveis.values())) {
			String foto = imagem("arquivo:foto-" + m.getId() + "-v" + m.getFotoVersao(), arquivos.foto(m), imagens);
			String capa = imagem("arquivo:capa-mentor-" + m.getId() + "-v" + m.getCapaVersao(), arquivos.capa(m), imagens);
			mentores.add(new MentorDoPortal(String.valueOf(m.getId()), m.getNome(), m.getMiniBio(), m.getEspecialidade(), m.getBio(), m.getFrase(),
					m.getLinkedin(), m.getInstagram(), m.getSite(), foto, capa));
		}
		// Os temas do painel: o título da fileira de cada um e a dimensão do diagnóstico que ele trabalha.
		List<TemaDoPortal> temasDoPortal = temas.findAll().stream()
			.map(t -> new TemaDoPortal(t.getNome(), t.getNomeNaHome(), t.getDimensao()))
			.toList();
		return new CatalogoDoPortal(titulos, colecoesDoPortal, destaque, v == null ? "" : v.getDestaqueFrase(), fileiras, fileirasDoPortal,
				List.copyOf(imagens.values()), mentores, temasDoPortal, categoriasDoPortal);
	}

	/** Os mentores na ordem que o painel escolheu (empate, como num mentor recém-importado: pelo nome). */
	static List<Mentor> naOrdemDoPainel(Collection<Mentor> mentores) {
		return mentores.stream()
			.sorted(Comparator.comparingInt(Mentor::getPosicao).thenComparing(Mentor::getNome, String.CASE_INSENSITIVE_ORDER))
			.toList();
	}

	/** Registra a imagem com a chave (que muda com a versão) e devolve a chave, ou nulo sem imagem. */
	private static String imagem(String chave, ConteudoDtos.Imagem imagem, Map<String, ImagemDoPortal> imagens) {
		if (imagem == null) {
			return null;
		}
		imagens.put(chave, new ImagemDoPortal(chave, imagem.urls(), imagem.largura(), imagem.altura(), imagem.focoX(), imagem.focoY()));
		return chave;
	}

	/**
	 * As fileiras da home que o portal recebe, na ordem do painel: sem as coleções e as personalizadas
	 * que não têm o que mostrar, nem a de um mentor que não ensina em nenhum conteúdo à mostra, nem a de uma
	 * categoria que não existe mais.
	 */
	static List<String> fileirasDoPortal(List<String> codigos, Set<String> colecoesVisiveis, Set<String> personalizadasVisiveis,
			Set<Long> mentoresVisiveis, Set<String> categorias) {
		return codigos.stream()
			.filter(f -> !f.startsWith(CategoriaAdminService.CATEGORIA) || categorias.contains(f.substring(CategoriaAdminService.CATEGORIA.length())))
			.filter(f -> !f.startsWith("COLECAO:") || colecoesVisiveis.contains(f.substring(8)))
			.filter(f -> !f.startsWith(VitrineAdminService.FILEIRA) || personalizadasVisiveis.contains(f))
			.filter(f -> !f.startsWith(VitrineAdminService.MENTOR) || mentoresVisiveis.contains(VitrineAdminService.idDoMentor(f)))
			.toList();
	}

	/**
	 * Os títulos de uma fileira personalizada, na ordem do painel: só os que o portal mostra (publicados
	 * e em breve) e, na numerada, até o 10º.
	 */
	static List<String> itensDaFileira(FileiraPersonalizada f, Set<String> slugsVisiveis) {
		return f.getConteudos().stream()
			.filter(Objects::nonNull)
			.map(Conteudo::getSlug)
			.filter(slugsVisiveis::contains)
			.limit(f.isNumerada() ? FileiraPersonalizada.MAXIMO_DA_NUMERADA : FileiraPersonalizada.MAXIMO_DE_CONTEUDOS)
			.toList();
	}

	/**
	 * Um conteúdo pelo endereço (slug), para ler o que alguém fez nele: a categoria (o nome de um item,
	 * "Palestra") e as aulas em ordem.
	 */
	public record ConteudoNoMapa(String nome, String categoria, List<AulaNoMapa> aulas) {
	}

	/** Uma aula com o id que o portal usa ("a" + id). */
	public record AulaNoMapa(String id, String nome) {
	}

	/**
	 * Todos os conteúdos pelo endereço, até os rascunhos e os arquivados: o progresso de quem já assistiu
	 * continua com nome mesmo depois que o conteúdo sai do ar.
	 */
	@Transactional(readOnly = true)
	public Map<String, ConteudoNoMapa> mapa() {
		Map<String, ConteudoNoMapa> mapa = new HashMap<>();
		for (Conteudo c : conteudos.findAll()) {
			List<AulaNoMapa> aulas = c.aulas().stream().map(a -> new AulaNoMapa("a" + a.getId(), a.getNome())).toList();
			mapa.put(c.getSlug(), new ConteudoNoMapa(c.getNome(), c.getCategoria().getNome(), aulas));
		}
		return mapa;
	}

	/**
	 * O que o certificado precisa de um conteúdo publicado: o nome, a categoria (o nome de um item,
	 * "Trilha"), os mentores, a duração somada das aulas (a carga horária) e os módulos que têm avaliação,
	 * pelo número que o portal e as tentativas usam.
	 */
	public record ConteudoDoCertificado(String id, String nome, String categoria, List<String> mentores, int segundos,
			List<ModuloAvaliado> avaliados) {
	}

	/** Um módulo com avaliação: o número (o que o portal usa) e o nome. */
	public record ModuloAvaliado(int numero, String nome) {
	}

	/**
	 * Os conteúdos publicados pelo endereço, com o que o certificado precisa. Só os publicados: o rascunho,
	 * o arquivado e o "em breve" não dão certificado novo (os já emitidos continuam valendo).
	 */
	@Transactional(readOnly = true)
	public Map<String, ConteudoDoCertificado> doCertificado() {
		Map<String, ConteudoDoCertificado> mapa = new LinkedHashMap<>();
		for (Conteudo c : conteudos.findByEstadoIn(List.of(Conteudo.Estado.PUBLICADO))) {
			List<ModuloAvaliado> avaliados = c.getModulos().stream()
				.filter(m -> !m.getPerguntas().isEmpty())
				.map(m -> new ModuloAvaliado(m.getOrdem(), m.getNome()))
				.toList();
			mapa.put(c.getSlug(), new ConteudoDoCertificado(c.getSlug(), c.getNome(), c.getCategoria().getNome(),
					c.getMentores().stream().map(Mentor::getNome).toList(), c.aulas().stream().mapToInt(Aula::getSegundos).sum(), avaliados));
		}
		return mapa;
	}

	/**
	 * O que os avisos do portal (o sino e o e-mail "Sua semana") precisam de um conteúdo à mostra: o
	 * estado, a estreia, quando foi publicado, o selo, as faixas indicadas, os módulos (pelo número que o
	 * portal usa) e as aulas ("a" + id, o nome e a duração).
	 */
	public record ConteudoDoAviso(String id, String nome, String categoria, Conteudo.Estado estado, LocalDate estreia,
			Instant publicadoEm, Conteudo.Selo selo, List<String> faixas, List<ModuloAvaliado> modulos, List<AulaDoAviso> aulas) {
	}

	/** Uma aula: o id que o portal usa ("a" + id), o nome, a duração em segundos e o número do módulo. */
	public record AulaDoAviso(String id, String nome, int segundos, int modulo) {
	}

	/** Os conteúdos publicados e os em breve, com o que os avisos precisam (sem imagens nem perguntas). */
	@Transactional(readOnly = true)
	public List<ConteudoDoAviso> paraAvisos() {
		return conteudos.findByEstadoIn(List.of(Conteudo.Estado.PUBLICADO, Conteudo.Estado.EM_BREVE))
			.stream()
			.map(c -> new ConteudoDoAviso(c.getSlug(), c.getNome(), c.getCategoria().getNome(), c.getEstado(), c.getEstreia(),
					c.getPublicadoEm(), c.getSelo(), List.copyOf(c.getFaixas()),
					c.getModulos().stream().map(m -> new ModuloAvaliado(m.getOrdem(), m.getNome())).toList(),
					c.getModulos().stream()
						.flatMap(m -> m.getAulas().stream().map(a -> new AulaDoAviso("a" + a.getId(), a.getNome(), a.getSegundos(), m.getOrdem())))
						.toList()))
			.toList();
	}

	/**
	 * Uma pergunta da avaliação de um módulo, para corrigir e guardar como o líder viu: o id que o portal usa
	 * ("p" + id), o enunciado, as alternativas na ordem do portal (A, B, C...) e a explicação (o líder nunca
	 * vê; o painel do administrador, sim).
	 */
	public record PerguntaDoGabarito(String id, String enunciado, List<AlternativaDoGabarito> alternativas, String explicacao) {

		/** O id da alternativa certa ("q" + id), ou nulo se o painel deixou a pergunta sem certa. */
		public String certa() {
			return alternativas.stream().filter(AlternativaDoGabarito::certa).map(AlternativaDoGabarito::id).findFirst().orElse(null);
		}

		/** Se a alternativa ("q" + id) é desta pergunta. */
		public boolean tem(String alternativa) {
			return alternativa != null && alternativas.stream().anyMatch(a -> a.id().equals(alternativa));
		}
	}

	/** Uma alternativa: o id que o portal usa ("q" + id), o texto e se é a certa. */
	public record AlternativaDoGabarito(String id, String texto, boolean certa) {
	}

	/**
	 * O gabarito da avaliação de um módulo (o número que o portal usa) de um conteúdo publicado, na ordem
	 * das perguntas. Vazio: o conteúdo não está no portal ou o módulo não tem avaliação.
	 */
	@Transactional(readOnly = true)
	public List<PerguntaDoGabarito> gabarito(String slug, int modulo) {
		return conteudos.findBySlug(slug)
			.filter(c -> c.getEstado() == Conteudo.Estado.PUBLICADO)
			.flatMap(c -> c.getModulos().stream().filter(m -> m.getOrdem() == modulo).findFirst())
			.map(m -> m.getPerguntas().stream().map(CatalogoService::doGabarito).toList())
			.orElse(List.of());
	}

	/**
	 * As perguntas de hoje destes conteúdos (pelo endereço), em qualquer estado, pelo id que o portal usa
	 * ("p" + id): o painel do administrador completa com elas as tentativas de antes de o servidor guardar a
	 * pergunta junto com a resposta.
	 */
	@Transactional(readOnly = true)
	public Map<String, PerguntaDoGabarito> perguntasDos(Collection<String> slugs) {
		Map<String, PerguntaDoGabarito> perguntas = new HashMap<>();
		for (String slug : Set.copyOf(slugs)) {
			conteudos.findBySlug(slug).ifPresent(c -> c.getModulos().forEach(m -> m.getPerguntas().forEach(p -> {
				PerguntaDoGabarito g = doGabarito(p);
				perguntas.put(g.id(), g);
			})));
		}
		return perguntas;
	}

	private static PerguntaDoGabarito doGabarito(Pergunta p) {
		return new PerguntaDoGabarito("p" + p.getId(), p.getEnunciado(),
				p.getAlternativas().stream().map(a -> new AlternativaDoGabarito("q" + a.getId(), a.getTexto(), a.isCorreta())).toList(),
				p.getExplicacao());
	}

	/** A chave do fundo da faixa (e a imagem nos endereços), ou nulo: a faixa usa o fundo desenhado. */
	private String fundo(Colecao c, Map<String, ImagemDoPortal> imagens) {
		ConteudoDtos.Imagem fundo = arquivos.fundo(c);
		if (fundo == null) {
			return null;
		}
		String chave = "arquivo:fundo-" + c.getId() + "-v" + c.getFundoVersao();
		imagens.put(chave, new ImagemDoPortal(chave, fundo.urls(), fundo.largura(), fundo.altura(), fundo.focoX(), fundo.focoY()));
		return chave;
	}

	private TituloDoPortal titulo(Conteudo c, Map<String, ImagemDoPortal> imagens) {
		String foto = c.getCapaExemplo();
		ConteudoDtos.Imagem capa = arquivos.capa(c);
		if (capa != null) {
			foto = "arquivo:capa-" + c.getId() + "-v" + c.getCapaVersao();
			imagens.put(foto, new ImagemDoPortal(foto, capa.urls(), capa.largura(), capa.altura(), capa.focoX(), capa.focoY()));
		}
		boolean emBreve = c.getEstado() == Conteudo.Estado.EM_BREVE;
		VideoDoPortal trailer = c.getTrailerVimeo() != null ? new VideoDoPortal(c.getTrailerVimeo(), c.getTrailerHash(), null)
				: c.getTrailerExemplo() != null ? new VideoDoPortal(null, null, c.getTrailerExemplo()) : null;
		List<ModuloDoPortal> modulos = c.getModulos().stream()
			.map(m -> new ModuloDoPortal(m.getOrdem(), m.getNome(), m.getAulas().stream().map(a -> aula(a, emBreve)).toList(),
					emBreve ? List.of() : m.getPerguntas().stream().map(CatalogoService::pergunta).toList()))
			.toList();
		// A duração do conteúdo inteiro (a do vídeo, no conteúdo de um vídeo só); sem vídeos ainda, nula.
		int segundos = c.aulas().stream().mapToInt(Aula::getSegundos).sum();
		Integer minutos = segundos <= 0 ? null : Math.max(1, Math.round(segundos / 60f));
		String selo = emBreve ? "Em breve" : c.getSelo() == Conteudo.Selo.NOVIDADE ? "Novidade" : c.getSelo() == Conteudo.Selo.NOVO_MODULO ? "Novo módulo" : null;
		return new TituloDoPortal(c.getSlug(), c.getCategoria().getSlug(), c.getNome(), c.getResumo(), foto, trailer,
				c.getAno(), c.getNivel(), c.getTemas(), c.getClima(), c.getMentores().stream().map(Mentor::getNome).toList(), c.getFaixas(),
				c.getPopularidade(), minutos, modulos, selo, c.isOriginal(), c.getPremios(),
				emBreve && c.getEstreia() != null ? ESTREIA.format(c.getEstreia()) : null, c.getMissao().isBlank() ? null : c.getMissao(),
				emBreve ? null : c.getPublicadoEm());
	}

	private AulaDoPortal aula(Aula a, boolean emBreve) {
		VideoDoPortal video = emBreve || !a.temVideo() ? null : new VideoDoPortal(a.getVimeoId(), a.getVimeoHash(), null);
		int minutos = a.getSegundos() <= 0 ? 0 : Math.max(1, Math.round(a.getSegundos() / 60f));
		List<MaterialDoPortal> materiais = emBreve ? List.of()
				: a.getMateriais().stream().map(m -> new MaterialDoPortal(m.getNome(), m.getTipo(), m.getBytes(), arquivos.url(m.getArquivo()))).toList();
		return new AulaDoPortal("a" + a.getId(), a.getOrdem(), a.getNome(), a.getResumo(), minutos, a.getSegundos(), video, a.getMiniatura(),
				materiais);
	}

	private static PerguntaDoPortal pergunta(Pergunta p) {
		return new PerguntaDoPortal("p" + p.getId(), p.getEnunciado(),
				p.getAlternativas().stream().map(a -> new AlternativaDoPortal("q" + a.getId(), a.getTexto())).toList());
	}

}
