package br.com.diagnosticolider.conteudos;

import java.text.Normalizer;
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
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.conteudos.ConteudoDtos.AlternativaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.AulaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ClipeDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CatalogoDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CategoriaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ColecaoDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.FileiraDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ImagemDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MaterialDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MaterialFechado;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MentorDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ModuloDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.PerguntaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TituloDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VideoDoPortal;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.Acesso;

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

	/** As capas do mosaico da entrada do portal (quem ainda não entrou): as dos publicados, as mais vistas primeiro. */
	public record CapasDaEntrada(List<String> capas, List<ImagemDoPortal> imagens) {
	}

	@Transactional(readOnly = true)
	public CapasDaEntrada capasDaEntrada() {
		Map<String, ImagemDoPortal> imagens = new LinkedHashMap<>();
		conteudos.findByEstadoIn(List.of(Conteudo.Estado.PUBLICADO)).stream()
			.filter(c -> c.tem(LugarDaImagem.CARTAO))
			.sorted(Comparator.comparingInt(Conteudo::getPopularidade).reversed().thenComparing(Conteudo::getId))
			.limit(12)
			.forEach(c -> imagem(c, LugarDaImagem.CARTAO, imagens));
		return new CapasDaEntrada(List.copyOf(imagens.keySet()), List.copyOf(imagens.values()));
	}

	/** O catálogo inteiro, sem trava: só para o servidor e para o painel, nunca para um líder. */
	@Transactional(readOnly = true)
	public CatalogoDoPortal catalogo() {
		return catalogo(Acesso.TUDO);
	}

	/**
	 * O catálogo desta pessoa. Todos os conteúdos aparecem, com as aulas; o que ela não pode assistir vem sem o vídeo e sem os materiais. A
	 * trava é esta: o que não sai daqui, nenhuma tela mostra.
	 */
	@Transactional(readOnly = true)
	public CatalogoDoPortal catalogo(Acesso acesso) {
		List<Conteudo> visiveis = conteudos.findByEstadoIn(List.of(Conteudo.Estado.PUBLICADO, Conteudo.Estado.EM_BREVE));
		Map<String, ImagemDoPortal> imagens = new LinkedHashMap<>();
		List<TituloDoPortal> titulos = visiveis.stream().map(c -> titulo(c, acesso, imagens)).toList();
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

	/** A chave da imagem de um conteúdo num lugar, com os endereços dela já registrados (nula sem imagem). */
	private String imagem(Conteudo c, LugarDaImagem lugar, Map<String, ImagemDoPortal> imagens) {
		return imagem("arquivo:" + lugar.arquivo() + "-" + c.getId() + "-v" + c.imagem(lugar).getVersao(), arquivos.imagem(c, lugar), imagens);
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
			mapa.put(c.getSlug(), noMapa(c));
		}
		return mapa;
	}

	/** Uma aula para conferir o que a pessoa já viu: o id que o portal usa ("a" + id), a duração em segundos e se já tem vídeo. */
	public record AulaParaVer(String id, int segundos, boolean comVideo) {
	}

	/**
	 * As aulas destes conteúdos, na ordem, pelo endereço deles. Lê do banco só isto: o player grava a cada 15 segundos. O que saiu do ar
	 * continua aqui, e o que foi excluído fica de fora.
	 */
	@Transactional(readOnly = true)
	public Map<String, List<AulaParaVer>> aulasDe(Collection<String> slugs) {
		return slugs.isEmpty() ? Map.of()
				: conteudos.aulasNaOrdem(slugs)
					.stream()
					.collect(Collectors.groupingBy(ConteudoRepository.AulaNaOrdem::getConteudo,
							Collectors.mapping(a -> new AulaParaVer("a" + a.getId(), a.getSegundos(), a.getProvedor() != null), Collectors.toList())));
	}

	private static ConteudoNoMapa noMapa(Conteudo c) {
		return new ConteudoNoMapa(c.getNome(), c.getCategoria().getNome(),
				c.aulas().stream().map(a -> new AulaNoMapa("a" + a.getId(), a.getNome())).toList());
	}

	/** Um conteúdo achado pela busca do Escrever: o endereço, o nome e a categoria (o nome de um item, "Trilha"). */
	public record ConteudoAchado(String id, String nome, String categoria) {
	}

	private static final Pattern ACENTOS = Pattern.compile("\\p{M}+");

	/** O termo mais longo que a busca lê (o resto é ignorado). */
	private static final int TERMO_MAXIMO = 80;

	/**
	 * A busca do campo "Sobre qual conteúdo" do Escrever da comunidade, enquanto a pessoa digita. Só os conteúdos que um
	 * post pode citar, a mesma regra de {@code conteudos} em {@code comunidade-do-prototipo.ts}: os publicados (sem os em
	 * breve) que têm aulas. Acha quem tem todas as palavras do termo no nome, nos temas, nos mentores ou na categoria, sem
	 * ligar para acentos nem maiúsculas. Primeiro os que começam pelo termo, depois os que o têm no nome, depois os outros;
	 * em cada grupo, os mais vistos. Termo com menos de 2 letras não busca nada.
	 */
	@Transactional(readOnly = true)
	public List<ConteudoAchado> buscar(String termo, int limite) {
		String t = normalizar(termo == null ? "" : termo.strip());
		if (t.length() > TERMO_MAXIMO) {
			t = t.substring(0, TERMO_MAXIMO).strip();
		}
		if (t.length() < 2) {
			return List.of();
		}
		String inteiro = t;
		List<String> partes = List.of(t.split("\\s+"));
		record Achado(Conteudo conteudo, int grupo) {
		}
		return conteudos.findByEstadoIn(List.of(Conteudo.Estado.PUBLICADO)).stream()
			.filter(c -> !c.aulas().isEmpty())
			.map(c -> {
				String nome = normalizar(c.getNome());
				String tudo = nome + " " + normalizar(String.join(" ", c.getTemas())) + " "
						+ normalizar(c.getMentores().stream().map(Mentor::getNome).collect(Collectors.joining(" "))) + " "
						+ normalizar(c.getCategoria().getNome());
				int grupo = nome.startsWith(inteiro) ? 0 : partes.stream().allMatch(nome::contains) ? 1 : partes.stream().allMatch(tudo::contains) ? 2 : -1;
				return new Achado(c, grupo);
			})
			.filter(a -> a.grupo() >= 0)
			.sorted(Comparator.comparingInt(Achado::grupo)
				.thenComparing(a -> a.conteudo().getPopularidade(), Comparator.reverseOrder())
				.thenComparing(a -> normalizar(a.conteudo().getNome())))
			.limit(limite)
			.map(a -> new ConteudoAchado(a.conteudo().getSlug(), a.conteudo().getNome(), a.conteudo().getCategoria().getNome()))
			.toList();
	}

	/**
	 * O conteúdo que um post da comunidade cita, se ele ainda pode ser citado (a mesma regra da busca acima: publicado,
	 * sem os em breve, e com aulas). Vazio: o endereço não existe ou o conteúdo não pode ser citado.
	 */
	@Transactional(readOnly = true)
	public Optional<ConteudoAchado> citavel(String slug) {
		if (slug == null || slug.isBlank()) {
			return Optional.empty();
		}
		return conteudos.findBySlug(slug.strip())
			.filter(c -> c.getEstado() == Conteudo.Estado.PUBLICADO && !c.aulas().isEmpty())
			.map(c -> new ConteudoAchado(c.getSlug(), c.getNome(), c.getCategoria().getNome()));
	}

	/** Os conteúdos pelo endereço que estão no ar e têm aulas (a mesma regra), com as aulas. Os outros ficam de fora. */
	@Transactional(readOnly = true)
	public Map<String, ConteudoNoMapa> citaveis(Collection<String> slugs) {
		Map<String, ConteudoNoMapa> mapa = new HashMap<>();
		conteudos.findBySlugIn(slugs)
			.stream()
			.filter(c -> c.getEstado() == Conteudo.Estado.PUBLICADO && !c.aulas().isEmpty())
			.forEach(c -> mapa.put(c.getSlug(), noMapa(c)));
		return mapa;
	}

	/**
	 * A pergunta que abre as conversas sobre o conteúdo na comunidade, escrita no editor do conteúdo. Nula: o conteúdo
	 * não tem (ou o endereço não existe).
	 */
	@Transactional(readOnly = true)
	public String perguntaParaComecar(String slug) {
		if (slug == null || slug.isBlank()) {
			return null;
		}
		return conteudos.findBySlug(slug.strip()).map(Conteudo::getPerguntaParaComecar).orElse(null);
	}

	/**
	 * O nome de cada conteúdo pelo endereço, até os rascunhos e os arquivados (o que já se conversou sobre ele continua com
	 * nome). Os endereços que não existem ficam de fora.
	 */
	@Transactional(readOnly = true)
	public Map<String, String> nomes(Collection<String> slugs) {
		if (slugs.isEmpty()) {
			return Map.of();
		}
		return conteudos.findBySlugIn(slugs).stream().collect(Collectors.toMap(Conteudo::getSlug, Conteudo::getNome));
	}

	/**
	 * Uma aula de um conteúdo que a comunidade pode citar: o endereço e o nome do conteúdo, o id da aula ("a" + id),
	 * o número dela no conteúdo (a partir de 1, na ordem dos módulos) e o nome.
	 */
	public record AulaCitavel(String conteudo, String conteudoNome, String aula, int numero, String nome) {
	}

	/**
	 * A aula de uma pergunta ao mentor: o conteúdo precisa poder ser citado (a regra de {@link #citavel}) e a aula
	 * precisa ser dele. Vazio: o conteúdo não pode ser citado ou a aula não é dele.
	 */
	@Transactional(readOnly = true)
	public Optional<AulaCitavel> aulaCitavel(String slug, String aula) {
		if (slug == null || slug.isBlank() || aula == null || aula.isBlank()) {
			return Optional.empty();
		}
		String id = aula.strip();
		return conteudos.findBySlug(slug.strip())
			.filter(c -> c.getEstado() == Conteudo.Estado.PUBLICADO && !c.aulas().isEmpty())
			.flatMap(c -> {
				List<Aula> aulas = c.aulas();
				for (int i = 0; i < aulas.size(); i++) {
					if (id.equals("a" + aulas.get(i).getId())) {
						return Optional.of(new AulaCitavel(c.getSlug(), c.getNome(), id, i + 1, aulas.get(i).getNome()));
					}
				}
				return Optional.empty();
			});
	}

	/** Sem acentos e em minúsculas: "Decisões" e "decisoes" são o mesmo termo. */
	static String normalizar(String texto) {
		return ACENTOS.matcher(Normalizer.normalize(texto == null ? "" : texto, Normalizer.Form.NFD)).replaceAll("").toLowerCase(Locale.ROOT);
	}

	/** Um conteúdo com as aulas em ordem e a duração de cada uma, para os pontos do ranking do portal. noAr: dá para assistir a ele hoje. */
	public record ConteudoDosPontos(String id, String nome, boolean noAr, List<AulaDosPontos> aulas) {
	}

	/** Uma aula: o id que o portal usa ("a" + id), o nome e a duração em segundos. */
	public record AulaDosPontos(String id, String nome, int segundos) {
	}

	/**
	 * Todos os conteúdos, até os rascunhos e os arquivados (a aula assistida antes de o conteúdo sair do ar
	 * continua valendo), com as aulas e a duração delas.
	 */
	@Transactional(readOnly = true)
	public List<ConteudoDosPontos> paraPontos() {
		return conteudos.findAll()
			.stream()
			.map(c -> new ConteudoDosPontos(c.getSlug(), c.getNome(), c.getEstado() == Conteudo.Estado.PUBLICADO,
					c.aulas().stream().map(a -> new AulaDosPontos("a" + a.getId(), a.getNome(), a.getSegundos())).toList()))
			.toList();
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

	private TituloDoPortal titulo(Conteudo c, Acesso acesso, Map<String, ImagemDoPortal> imagens) {
		boolean emBreve = c.getEstado() == Conteudo.Estado.EM_BREVE;
		boolean exclusivo = acesso.valendo() && c.isExclusivo();
		boolean bloqueado = exclusivo && !acesso.abre(c.getSlug());
		VideoDoPortal trailer = c.getTrailer() == null ? null : VideoDoPortal.de(c.getTrailer());
		List<ModuloDoPortal> modulos = c.getModulos().stream()
			.map(m -> new ModuloDoPortal(m.getOrdem(), m.getNome(),
					m.getAulas().stream().map(a -> aula(a, emBreve, bloqueado, imagens)).toList(),
					emBreve || bloqueado ? List.of() : m.getPerguntas().stream().map(CatalogoService::pergunta).toList(),
					bloqueado && !emBreve ? m.getPerguntas().size() : 0))
			.toList();
		// A duração do conteúdo inteiro (a do vídeo, no conteúdo de um vídeo só); sem vídeos ainda, nula.
		int segundos = c.aulas().stream().mapToInt(Aula::getSegundos).sum();
		Integer minutos = segundos <= 0 ? null : Math.max(1, Math.round(segundos / 60f));
		String selo = emBreve ? "Em breve" : c.getSelo() == Conteudo.Selo.NOVIDADE ? "Novidade" : c.getSelo() == Conteudo.Selo.NOVO_MODULO ? "Novo módulo" : null;
		return new TituloDoPortal(c.getSlug(), c.getCategoria().getSlug(), c.getNome(), c.getResumo(), imagem(c, LugarDaImagem.CARTAO, imagens),
				imagem(c, LugarDaImagem.POSTER, imagens), imagem(c, LugarDaImagem.DESTAQUE_LARGO, imagens),
				imagem(c, LugarDaImagem.DESTAQUE_EM_PE, imagens), trailer,
				c.getAno(), c.getNivel(), c.getTemas(), c.getClima(), c.getMentores().stream().map(Mentor::getNome).toList(), c.getFaixas(),
				c.getPopularidade(), minutos, modulos, selo, c.isOriginal(), c.getPremios(),
				emBreve && c.getEstreia() != null ? ESTREIA.format(c.getEstreia()) : null,
				emBreve ? null : c.getPublicadoEm(), c.getClipes().stream().map(k -> clipe(k, imagens)).toList(), exclusivo, bloqueado);
	}

	/** Os que ainda vão estrear também têm clipes: são o anúncio deles, como o trailer. */
	private ClipeDoPortal clipe(Clipe k, Map<String, ImagemDoPortal> imagens) {
		String miniatura = null;
		ConteudoDtos.Imagem imagem = arquivos.clipe(k.getMiniatura());
		if (imagem != null) {
			miniatura = "arquivo:clipe-" + k.getMiniatura();
			imagens.put(miniatura, new ImagemDoPortal(miniatura, imagem.urls(), imagem.largura(), imagem.altura(), imagem.focoX(), imagem.focoY()));
		}
		return new ClipeDoPortal("c" + k.getId(), VideoDoPortal.de(k.getVideo()), k.getSegundos(), k.getFrase(), miniatura);
	}

	/**
	 * miniatura: a chave da imagem do vídeo na S3 ("arquivo:miniatura-…", nos endereços de imagens), ou nula. bloqueado: a aula é de um
	 * conteúdo que esta pessoa não assiste, e vai sem o vídeo, com o nome dos materiais e sem o endereço deles.
	 */
	private AulaDoPortal aula(Aula a, boolean emBreve, boolean bloqueado, Map<String, ImagemDoPortal> imagens) {
		VideoDoPortal video = emBreve || bloqueado || !a.temVideo() ? null : VideoDoPortal.de(a.getVideo());
		int minutos = a.getSegundos() <= 0 ? 0 : Math.max(1, Math.round(a.getSegundos() / 60f));
		List<MaterialDoPortal> materiais = emBreve || bloqueado ? List.of()
				: a.getMateriais().stream().map(m -> new MaterialDoPortal(m.getNome(), m.getTipo(), m.getBytes(), arquivos.url(m.getArquivo()))).toList();
		String miniatura = null;
		ConteudoDtos.Imagem imagem = arquivos.miniatura(a.getMiniatura());
		if (imagem != null) {
			miniatura = "arquivo:miniatura-" + a.getMiniatura();
			imagens.putIfAbsent(miniatura,
					new ImagemDoPortal(miniatura, imagem.urls(), imagem.largura(), imagem.altura(), imagem.focoX(), imagem.focoY()));
		}
		List<MaterialFechado> fechados = emBreve || !bloqueado ? List.of()
				: a.getMateriais().stream().map(m -> new MaterialFechado(m.getNome(), m.getTipo(), m.getBytes())).toList();
		return new AulaDoPortal("a" + a.getId(), a.getOrdem(), a.getNome(), a.getResumo(), minutos, a.getSegundos(), video, miniatura,
				materiais, fechados);
	}

	private static PerguntaDoPortal pergunta(Pergunta p) {
		return new PerguntaDoPortal("p" + p.getId(), p.getEnunciado(),
				p.getAlternativas().stream().map(a -> new AlternativaDoPortal("q" + a.getId(), a.getTexto())).toList());
	}

}
