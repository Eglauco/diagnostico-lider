package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.time.Year;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ColecaoDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ColecaoPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ConteudoCurto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ExemploAula;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ExemploColecao;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ExemploConteudo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ExemploModulo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.FileiraDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.FileiraPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ImportacaoPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.Importados;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MentorPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MentorResumo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VitrineDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VitrinePedido;

/**
 * O resto do catálogo no painel: os mentores (com a foto), as coleções da home, o destaque, as
 * fileiras (na ordem, com as personalizadas) e a importação do catálogo de exemplo (entra como
 * rascunho, para a equipe editar).
 */
@Service
public class VitrineAdminService {

	/**
	 * As fileiras automáticas da home (as de coleção, de categoria e de tema vêm com o nome, COLECAO:slug,
	 * CATEGORIA:trilhas e TEMA:Carreira; a de um mentor, com o id: MENTOR:3).
	 */
	static final Set<String> FILEIRAS = Set.of("CONTINUAR", "INDICADOS", "TOP10", "NOVIDADES", "MINHA_LISTA", "ORIGINAIS");

	/** O começo do código de uma fileira personalizada na lista: FILEIRA:{id}. */
	static final String FILEIRA = "FILEIRA:";

	/** O começo do código da fileira de um mentor (os conteúdos em que ele ensina): MENTOR:{id}. */
	static final String MENTOR = "MENTOR:";

	private static final Pattern FILEIRA_DE_COLECAO = Pattern.compile("COLECAO:.{1,80}");

	private static final String SUMIU = "Uma das fileiras não existe mais. Recarregue a página.";

	private static final AcessoNoCadastro.Acesso SEM_ACESSO = new AcessoNoCadastro.Acesso("SEM_ACESSO", null, null, null, 0);

	private final ConteudoRepository conteudos;

	private final MentorRepository mentores;

	private final ColecaoRepository colecoes;

	private final VitrineRepository vitrines;

	private final FileiraPersonalizadaRepository personalizadas;

	private final ArquivosDoCatalogo arquivos;

	private final QuemEsta quem;

	private final TemaRepository temas;

	private final CategoriaRepository categorias;

	private final AcessoNoCadastro acessos;

	VitrineAdminService(ConteudoRepository conteudos, MentorRepository mentores, ColecaoRepository colecoes, VitrineRepository vitrines,
			FileiraPersonalizadaRepository personalizadas, ArquivosDoCatalogo arquivos, QuemEsta quem, TemaRepository temas,
			CategoriaRepository categorias, AcessoNoCadastro acessos) {
		this.conteudos = conteudos;
		this.mentores = mentores;
		this.colecoes = colecoes;
		this.vitrines = vitrines;
		this.personalizadas = personalizadas;
		this.arquivos = arquivos;
		this.quem = quem;
		this.temas = temas;
		this.categorias = categorias;
		this.acessos = acessos;
	}

	/** O id de uma fileira personalizada pelo código da lista (FILEIRA:12 → 12); nulo para as outras. */
	static Long idDaFileira(String codigo) {
		if (codigo == null || !codigo.startsWith(FILEIRA)) {
			return null;
		}
		String id = codigo.substring(FILEIRA.length());
		return id.matches("\\d{1,18}") ? Long.valueOf(id) : null;
	}

	/** O id do mentor pelo código da lista (MENTOR:3 → 3); nulo para as outras fileiras. */
	static Long idDoMentor(String codigo) {
		if (codigo == null || !codigo.startsWith(MENTOR)) {
			return null;
		}
		String id = codigo.substring(MENTOR.length());
		return id.matches("\\d{1,18}") ? Long.valueOf(id) : null;
	}

	// ------------------------------------------------------------------ mentores

	@Transactional(readOnly = true)
	public List<MentorResumo> mentores() {
		Map<Long, Long> usos = new HashMap<>();
		for (Conteudo c : conteudos.findAll()) {
			c.getMentores().forEach(m -> usos.merge(m.getId(), 1L, Long::sum));
		}
		Map<Long, AcessoNoCadastro.Acesso> comAcesso = acessos.todos();
		return mentores.findAllByOrderByPosicaoAscNomeAsc().stream()
			.map(m -> MentorResumo.de(m, arquivos, usos.getOrDefault(m.getId(), 0L), comAcesso.getOrDefault(m.getId(), SEM_ACESSO)))
			.toList();
	}

	/** O mentor e o acesso dele, juntos: se o e-mail ou a senha não vale, o mentor também não é criado. */
	@Transactional
	public MentorResumo criarMentor(MentorPedido pedido) {
		Instant agora = Instant.now();
		Mentor m = new Mentor(pedido.nome().strip(), agora);
		preencher(m, pedido, agora);
		// Um mentor novo entra no fim da página Mentores (o painel muda a ordem com as setas).
		m.posicionar(mentores.ultimaPosicao() + 1);
		Mentor novo = mentores.save(m);
		guardarAcesso(novo, pedido);
		return mentor(novo);
	}

	@Transactional
	public MentorResumo atualizarMentor(Long id, MentorPedido pedido) {
		Mentor m = buscarMentor(id);
		preencher(m, pedido, Instant.now());
		guardarAcesso(m, pedido);
		return mentor(m);
	}

	private void guardarAcesso(Mentor m, MentorPedido pedido) {
		if (pedido.acesso() != null) {
			acessos.guardar(m.getId(), m.getNome(), pedido.acesso());
		}
	}

	@Transactional
	public MentorResumo mudarSituacaoDoAcesso(Long id, boolean ativo) {
		Mentor m = buscarMentor(id);
		acessos.mudarSituacao(id, ativo);
		return mentor(m);
	}

	/**
	 * A ordem da página Mentores no portal: os ids na ordem pedida e, depois deles, quem ficou de fora
	 * (um mentor criado em outra aba enquanto esta estava aberta), na ordem de antes.
	 */
	@Transactional
	public List<MentorResumo> ordenarMentores(List<Long> ids) {
		List<Mentor> todos = mentores.findAllByOrderByPosicaoAscNomeAsc();
		Map<Long, Mentor> porId = new HashMap<>();
		todos.forEach(m -> porId.put(m.getId(), m));
		List<Mentor> ordem = new ArrayList<>();
		for (Long id : ids) {
			Mentor m = id == null ? null : porId.remove(id);
			if (m != null) {
				ordem.add(m);
			}
		}
		todos.stream().filter(m -> porId.containsKey(m.getId())).forEach(ordem::add);
		for (int i = 0; i < ordem.size(); i++) {
			ordem.get(i).posicionar(i + 1);
		}
		return mentores();
	}

	private void preencher(Mentor m, MentorPedido pedido, Instant agora) {
		m.atualizar(pedido.nome().strip(), texto(pedido.miniBio()), agora);
		m.perfil(linha(pedido.especialidade()), paragrafos(pedido.bio()), semAspas(linha(pedido.frase())), LinksDoMentor.linkedin(pedido.linkedin()),
				LinksDoMentor.instagram(pedido.instagram()), LinksDoMentor.site(pedido.site()), agora);
	}

	@Transactional
	public void apagarMentor(Long id) {
		Mentor m = buscarMentor(id);
		long usos = conteudos.countByMentoresContains(m);
		if (usos > 0) {
			throw RegraNegocioException.conflito(usos == 1 ? "Tire o mentor do conteúdo em que ele aparece antes de apagar."
					: "Tire o mentor dos " + usos + " conteúdos em que ele aparece antes de apagar.");
		}
		// A fileira dele sai da home junto (senão a lista guardaria um código que não existe mais).
		Vitrine v = vitrine();
		List<String> sem = v.getFileiras().stream().filter(f -> !id.equals(idDoMentor(f))).toList();
		if (sem.size() != v.getFileiras().size()) {
			v.dados(v.getDestaque(), v.getDestaqueFrase(), sem, Instant.now());
		}
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDaFoto(id, m.temFoto() ? m.getFotoVersao() : null));
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDaCapaDoMentor(id, m.temCapa() ? m.getCapaVersao() : null));
		mentores.delete(m);
	}

	@Transactional
	public MentorResumo enviarFoto(Long id, Map<Integer, byte[]> tamanhos, int focoX, int focoY) {
		Mentor m = buscarMentor(id);
		int versao = Math.abs(m.getFotoVersao()) + 1;
		int[] medida = arquivos.gravarImagem(tamanhos, ArquivosDoCatalogo.LARGURAS_DA_FOTO, l -> ArquivosDoCatalogo.caminhoDaFoto(id, versao, l),
				"foto");
		Integer anterior = m.trocarFoto(medida[0], medida[1], limitar(focoX), limitar(focoY), Instant.now());
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDaFoto(id, anterior));
		return mentor(m);
	}

	@Transactional
	public MentorResumo removerFoto(Long id) {
		Mentor m = buscarMentor(id);
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDaFoto(id, m.removerFoto(Instant.now())));
		return mentor(m);
	}

	/** A capa larga da página do mentor em três larguras (o painel prepara os JPEGs) e o ponto de foco. */
	@Transactional
	public MentorResumo enviarCapa(Long id, Map<Integer, byte[]> tamanhos, int focoX, int focoY) {
		Mentor m = buscarMentor(id);
		int versao = Math.abs(m.getCapaVersao()) + 1;
		int[] medida = arquivos.gravarImagem(tamanhos, ArquivosDoCatalogo.LARGURAS_DA_CAPA_DO_MENTOR,
				l -> ArquivosDoCatalogo.caminhoDaCapaDoMentor(id, versao, l), "capa");
		Integer anterior = m.trocarCapa(medida[0], medida[1], limitar(focoX), limitar(focoY), Instant.now());
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDaCapaDoMentor(id, anterior));
		return mentor(m);
	}

	@Transactional
	public MentorResumo focarCapa(Long id, int focoX, int focoY) {
		Mentor m = buscarMentor(id);
		if (!m.temCapa()) {
			throw new RegraNegocioException("O mentor ainda não tem capa.");
		}
		m.focarCapa(limitar(focoX), limitar(focoY), Instant.now());
		return mentor(m);
	}

	@Transactional
	public MentorResumo removerCapa(Long id) {
		Mentor m = buscarMentor(id);
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDaCapaDoMentor(id, m.removerCapa(Instant.now())));
		return mentor(m);
	}

	private MentorResumo mentor(Mentor m) {
		return MentorResumo.de(m, arquivos, conteudos.countByMentoresContains(m), acessos.de(m.getId()));
	}

	private Mentor buscarMentor(Long id) {
		return mentores.findById(id).orElseThrow(() -> new NaoEncontradoException("Mentor não encontrado."));
	}

	// ------------------------------------------------------------------ coleções

	@Transactional(readOnly = true)
	public List<ColecaoDto> colecoes() {
		return colecoes.findAllByOrderByNomeAsc().stream().map(this::colecao).toList();
	}

	@Transactional
	public ColecaoDto criarColecao(ColecaoPedido pedido) {
		String base = ConteudoAdminService.slugDe(pedido.nome());
		String slug = base;
		for (int n = 2; colecoes.existsBySlug(slug); n++) {
			slug = base + "-" + n;
		}
		Colecao c = colecoes.save(new Colecao(slug, pedido.nome().strip(), Instant.now()));
		preencher(c, pedido);
		return colecao(c);
	}

	@Transactional
	public ColecaoDto atualizarColecao(Long id, ColecaoPedido pedido) {
		Colecao c = buscarColecao(id);
		preencher(c, pedido);
		return colecao(c);
	}

	@Transactional
	public void apagarColecao(Long id) {
		Colecao c = buscarColecao(id);
		Vitrine v = vitrine();
		List<String> sem = v.getFileiras().stream().filter(f -> !f.equals("COLECAO:" + c.getSlug())).toList();
		if (sem.size() != v.getFileiras().size()) {
			v.dados(v.getDestaque(), v.getDestaqueFrase(), sem, Instant.now());
		}
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDoFundo(id, c.temFundo() ? c.getFundoVersao() : null));
		colecoes.delete(c);
	}

	/** O fundo da faixa em três larguras (o painel prepara os JPEGs) e o ponto de foco. */
	@Transactional
	public ColecaoDto enviarFundo(Long id, Map<Integer, byte[]> tamanhos, int focoX, int focoY) {
		Colecao c = buscarColecao(id);
		int versao = Math.abs(c.getFundoVersao()) + 1;
		int[] medida = arquivos.gravarImagem(tamanhos, ArquivosDoCatalogo.LARGURAS_DO_FUNDO,
				l -> ArquivosDoCatalogo.caminhoDoFundo(id, versao, l), "imagem de fundo");
		Integer anterior = c.trocarFundo(medida[0], medida[1], limitar(focoX), limitar(focoY), Instant.now());
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDoFundo(id, anterior));
		return colecao(c);
	}

	@Transactional
	public ColecaoDto focarFundo(Long id, int focoX, int focoY) {
		Colecao c = buscarColecao(id);
		if (!c.temFundo()) {
			throw new RegraNegocioException("A coleção ainda não tem imagem de fundo.");
		}
		c.focarFundo(limitar(focoX), limitar(focoY), Instant.now());
		return colecao(c);
	}

	@Transactional
	public ColecaoDto removerFundo(Long id) {
		Colecao c = buscarColecao(id);
		arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDoFundo(id, c.removerFundo(Instant.now())));
		return colecao(c);
	}

	private Colecao buscarColecao(Long id) {
		return colecoes.findById(id).orElseThrow(() -> new NaoEncontradoException("Coleção não encontrada."));
	}

	private void preencher(Colecao c, ColecaoPedido pedido) {
		String nome = pedido.nome().strip();
		String cima = texto(pedido.nomeDeCima());
		String baixo = texto(pedido.nomeDeBaixo());
		c.dados(nome, cima.isEmpty() && baixo.isEmpty() ? "" : cima, baixo.isEmpty() ? nome : baixo, texto(pedido.descricao()), pedido.publicada(),
				escolhidos(pedido.conteudos()), Instant.now());
	}

	/** Os conteúdos pelos ids, na ordem pedida, sem repetir (os que não existem mais ficam de fora). */
	private List<Conteudo> escolhidos(List<Long> ids) {
		List<Long> unicos = ids == null ? List.of() : ids.stream().filter(Objects::nonNull).distinct().toList();
		Map<Long, Conteudo> porId = conteudos.findAllById(unicos).stream().collect(Collectors.toMap(Conteudo::getId, Function.identity()));
		return unicos.stream().map(porId::get).filter(Objects::nonNull).toList();
	}

	private ColecaoDto colecao(Colecao c) {
		return new ColecaoDto(c.getId(), c.getSlug(), c.getNome(), c.getNomeDeCima(), c.getNomeDeBaixo(), c.getDescricao(), c.isPublicada(),
				c.getConteudos().stream().filter(Objects::nonNull).map(this::curto).toList(), arquivos.fundo(c));
	}

	ConteudoCurto curto(Conteudo c) {
		return new ConteudoCurto(c.getId(), c.getNome(), ConteudoDtos.CategoriaDoConteudo.de(c.getCategoria()), c.getEstado(), arquivos.capa(c));
	}

	// ------------------------------------------------------------------ a home

	@Transactional(readOnly = true)
	public VitrineDto vitrineDto() {
		Vitrine v = vitrine();
		Map<Long, FileiraPersonalizada> porId = personalizadasPorId();
		Set<Long> mentoresQueExistem = mentoresQueExistem(v.getFileiras());
		Set<String> temasQueExistem = temas.findAll().stream().map(Tema::getNome).collect(Collectors.toSet());
		Set<String> categoriasQueExistem = slugsDasCategorias();
		// Um FILEIRA:{id}, MENTOR:{id}, TEMA:{nome} ou CATEGORIA:{slug} que não existe mais sai da lista (salvar de novo o limpa de vez).
		List<String> fileiras = v.getFileiras().stream()
			.filter(f -> !f.startsWith(FILEIRA) || porId.containsKey(idDaFileira(f)))
			.filter(f -> !f.startsWith(MENTOR) || mentoresQueExistem.contains(idDoMentor(f)))
			.filter(f -> !f.startsWith(TemaAdminService.TEMA) || temasQueExistem.contains(f.substring(TemaAdminService.TEMA.length())))
			.filter(f -> !f.startsWith(CategoriaAdminService.CATEGORIA)
					|| categoriasQueExistem.contains(f.substring(CategoriaAdminService.CATEGORIA.length())))
			.toList();
		List<FileiraDto> dasFileiras = fileiras.stream().filter(f -> f.startsWith(FILEIRA)).map(f -> fileira(porId.get(idDaFileira(f)))).toList();
		return new VitrineDto(v.getDestaque() == null ? null : curto(v.getDestaque()), v.getDestaqueFrase(), fileiras, dasFileiras);
	}

	/**
	 * Salva a home inteira: o destaque, a frase e as fileiras na ordem. As personalizadas vêm junto,
	 * ligadas à lista pelo FILEIRA:{chave}: as novas ganham um id, as que já existiam são trocadas e as
	 * que saíram da lista saem do banco.
	 */
	@Transactional
	public VitrineDto salvarVitrine(VitrinePedido pedido) {
		Conteudo destaque = pedido.destaque() == null ? null
				: conteudos.findById(pedido.destaque()).orElseThrow(() -> new RegraNegocioException("O conteúdo do destaque não existe mais."));
		Set<String> slugsDeColecao = colecoes.findAll().stream().map(Colecao::getSlug).collect(Collectors.toSet());
		Map<String, FileiraPedido> pedidas = new HashMap<>();
		if (pedido.personalizadas() != null) {
			pedido.personalizadas().forEach(p -> pedidas.putIfAbsent(p.chave(), p));
		}
		Map<Long, FileiraPersonalizada> existentes = personalizadasPorId();
		Set<Long> mentoresQueExistem = mentoresQueExistem(pedido.fileiras());
		List<Tema> todosOsTemas = pedido.fileiras().stream().anyMatch(f -> f != null && f.strip().startsWith(TemaAdminService.TEMA))
				? temas.findAll() : List.of();
		Set<String> categoriasQueExistem = slugsDasCategorias();
		Map<String, String> salvas = new HashMap<>();
		Instant agora = Instant.now();
		List<String> fileiras = new ArrayList<>();
		for (String f : pedido.fileiras()) {
			String fileira = f == null ? "" : f.strip();
			if (fileira.startsWith(FILEIRA)) {
				String chave = fileira.substring(FILEIRA.length());
				fileira = salvas.containsKey(chave) ? salvas.get(chave) : salvarPersonalizada(chave, pedidas.get(chave), existentes, agora);
				salvas.put(chave, fileira);
			}
			else if (fileira.startsWith(MENTOR)) {
				Long id = idDoMentor(fileira);
				if (id == null || !mentoresQueExistem.contains(id)) {
					throw new RegraNegocioException(SUMIU);
				}
				fileira = MENTOR + id;
			}
			else if (fileira.startsWith(TemaAdminService.TEMA)) {
				// O tema pelo nome escrito como no painel; um apagado (ou renomeado) por outra pessoa não entra.
				List<String> tema = TemaAdminService.soOsQueExistem(List.of(fileira.substring(TemaAdminService.TEMA.length())), todosOsTemas, 1);
				if (tema.isEmpty()) {
					throw new RegraNegocioException(SUMIU);
				}
				fileira = TemaAdminService.TEMA + tema.getFirst();
			}
			else if (fileira.startsWith(CategoriaAdminService.CATEGORIA)) {
				if (!categoriasQueExistem.contains(fileira.substring(CategoriaAdminService.CATEGORIA.length()))) {
					throw new RegraNegocioException(SUMIU);
				}
			}
			else if (!FILEIRAS.contains(fileira)
					&& !(FILEIRA_DE_COLECAO.matcher(fileira).matches() && slugsDeColecao.contains(fileira.substring(8)))) {
				throw new RegraNegocioException(SUMIU);
			}
			if (!fileiras.contains(fileira)) {
				fileiras.add(fileira);
			}
		}
		Set<String> ficaram = Set.copyOf(fileiras);
		existentes.values().stream().filter(x -> !ficaram.contains(FILEIRA + x.getId())).forEach(personalizadas::delete);
		vitrine().dados(destaque, texto(pedido.frase()), fileiras, agora);
		return vitrineDto();
	}

	/** Cria ou troca uma fileira personalizada e devolve o código dela na lista (FILEIRA:{id}). */
	private String salvarPersonalizada(String chave, FileiraPedido pedida, Map<Long, FileiraPersonalizada> existentes, Instant agora) {
		if (pedida == null) {
			throw new RegraNegocioException(SUMIU);
		}
		Long id = idDaFileira(FILEIRA + chave);
		FileiraPersonalizada f = id == null ? new FileiraPersonalizada(agora) : existentes.get(id);
		if (f == null) {
			throw new RegraNegocioException("Uma das fileiras personalizadas foi apagada no painel por outra pessoa. Recarregue a página.");
		}
		f.dados(pedida.nome().strip(), texto(pedida.frase()), pedida.numerada(), escolhidos(pedida.conteudos()), agora);
		if (f.getId() == null) {
			f = personalizadas.save(f);
		}
		return FILEIRA + f.getId();
	}

	/** Os ids dos mentores cadastrados (só lê o banco se a lista tiver a fileira de algum mentor). */
	private Set<Long> mentoresQueExistem(List<String> fileiras) {
		if (fileiras == null || fileiras.stream().noneMatch(f -> f != null && f.strip().startsWith(MENTOR))) {
			return Set.of();
		}
		return mentores.findAll().stream().map(Mentor::getId).collect(Collectors.toSet());
	}

	private Set<String> slugsDasCategorias() {
		return categorias.findAll().stream().map(Categoria::getSlug).collect(Collectors.toSet());
	}

	private Map<Long, FileiraPersonalizada> personalizadasPorId() {
		return personalizadas.findAll().stream().collect(Collectors.toMap(FileiraPersonalizada::getId, Function.identity()));
	}

	private FileiraDto fileira(FileiraPersonalizada f) {
		return new FileiraDto(f.getId(), f.getNome(), f.getFrase(), f.isNumerada(),
				f.getConteudos().stream().filter(Objects::nonNull).map(this::curto).toList());
	}

	Vitrine vitrine() {
		return vitrines.findById(Vitrine.UNICA).orElseThrow(() -> new IllegalStateException("A linha da vitrine sumiu (V21)."));
	}

	// ------------------------------------------------------------------ o catálogo de exemplo

	/**
	 * Traz o catálogo de exemplo do portal para o banco, como rascunho: cada conteúdo na categoria do
	 * exemplo (pelo endereço dela; sem ela, na primeira), os mentores pelo nome, os módulos e as aulas
	 * (sem vídeo: vocês colam os do Vimeo; o exemplo de um vídeo só vira um módulo com uma aula), a foto
	 * e o trailer de exemplo até a troca. O que já existe (mesmo endereço) fica como está.
	 */
	@Transactional
	public Importados importarExemplo(ImportacaoPedido pedido) {
		Instant agora = Instant.now();
		int criados = 0;
		int ignorados = 0;
		int mentoresNovos = 0;
		Map<String, Mentor> mentoresPorNome = new HashMap<>();
		mentores.findAll().forEach(m -> mentoresPorNome.put(m.getNome().toLowerCase(), m));
		Map<String, Conteudo> criadosPorSlug = new HashMap<>();
		List<Tema> todosOsTemas = temas.findAll();
		List<Categoria> todasAsCategorias = categorias.findAllByOrderByPosicaoAscIdAsc();
		if (todasAsCategorias.isEmpty()) {
			throw new RegraNegocioException("Crie uma categoria antes de trazer os conteúdos de exemplo.");
		}
		Map<String, Categoria> categoriaPorSlug = todasAsCategorias.stream().collect(Collectors.toMap(Categoria::getSlug, Function.identity()));
		for (ExemploConteudo e : pedido.conteudos()) {
			String slug = ConteudoAdminService.slugDe(e.id() == null ? e.nome() : e.id());
			if (conteudos.existsBySlug(slug)) {
				ignorados++;
				conteudos.findBySlug(slug).ifPresent(c -> criadosPorSlug.put(slug, c));
				continue;
			}
			Categoria categoria = categoriaPorSlug.getOrDefault(e.categoria() == null ? "" : e.categoria(), todasAsCategorias.getFirst());
			Conteudo c = new Conteudo(categoria, corte(e.nome(), 120), slug, e.ano() > 0 ? e.ano() : Year.now(ConteudoAdminService.FUSO).getValue(), agora,
					quem.nome());
			Conteudo.Selo selo = "Novidade".equals(e.selo()) ? Conteudo.Selo.NOVIDADE : "Novo módulo".equals(e.selo()) ? Conteudo.Selo.NOVO_MODULO : null;
			c.dados(corte(e.nome(), 120), slug, corte(e.resumo(), 600), c.getAno(), Math.max(1, Math.min(3, e.nivel())),
					TemaAdminService.soOsQueExistem(e.temas(), todosOsTemas, 6),
					lista(e.clima(), 4), e.faixas() == null ? List.of() : e.faixas().stream().filter(f -> f.matches("TRAVADA|PLATO|ASCENSAO")).toList(),
					lista(e.premios(), 2), selo, Boolean.TRUE.equals(e.original()), Math.max(0, Math.min(100, e.popularidade())));
			// Sem capa (a capa vai para a S3 pelo painel antes de publicar); o trailer é o link de exemplo do Vimeo.
			VimeoService.Video trailer = e.video() == null ? null : VimeoService.ler(e.video());
			if (trailer != null) {
				c.trailer(trailer.id(), trailer.hash());
			}
			for (String nome : e.mentores() == null ? List.<String>of() : e.mentores()) {
				Mentor m = mentoresPorNome.get(nome.toLowerCase());
				if (m == null) {
					m = new Mentor(corte(nome, 120), agora);
					m.posicionar(mentores.ultimaPosicao() + 1);
					m = mentores.save(m);
					mentoresPorNome.put(nome.toLowerCase(), m);
					mentoresNovos++;
				}
				if (!c.getMentores().contains(m) && c.getMentores().size() < 4) {
					c.getMentores().add(m);
				}
			}
			if (e.modulos() == null || e.modulos().isEmpty()) {
				Modulo modulo = new Modulo(c, 1, "Módulo 1");
				Aula aula = new Aula(modulo, 1, corte(e.nome(), 120));
				aula.dados(1, corte(e.nome(), 120), "", null, null, (e.minutos() == null ? 0 : e.minutos()) * 60, null);
				modulo.getAulas().add(aula);
				c.getModulos().add(modulo);
			}
			else {
				int ordemModulo = 0;
				for (ExemploModulo em : e.modulos() == null ? List.<ExemploModulo>of() : e.modulos()) {
					Modulo modulo = new Modulo(c, ++ordemModulo, corte(em.nome(), 120));
					int ordemAula = 0;
					for (ExemploAula ea : em.aulas() == null ? List.<ExemploAula>of() : em.aulas()) {
						Aula aula = new Aula(modulo, ++ordemAula, corte(ea.nome(), 120));
						aula.dados(ordemAula, corte(ea.nome(), 120), corte(ea.resumo(), 400), null, null, ea.minutos() * 60, null);
						modulo.getAulas().add(aula);
					}
					c.getModulos().add(modulo);
				}
				if (c.getModulos().isEmpty()) {
					c.getModulos().add(new Modulo(c, 1, "Módulo 1"));
				}
			}
			conteudos.save(c);
			criadosPorSlug.put(slug, c);
			criados++;
		}
		int colecoesNovas = 0;
		for (ExemploColecao ec : pedido.colecoes() == null ? List.<ExemploColecao>of() : pedido.colecoes()) {
			String slug = ConteudoAdminService.slugDe(ec.id() == null ? ec.nome() : ec.id());
			if (colecoes.existsBySlug(slug)) {
				continue;
			}
			Colecao col = colecoes.save(new Colecao(slug, corte(ec.nome(), 80), agora));
			List<Conteudo> itens = (ec.itens() == null ? List.<String>of() : ec.itens()).stream()
				.map(i -> criadosPorSlug.get(ConteudoAdminService.slugDe(i)))
				.filter(x -> x != null)
				.limit(30)
				.toList();
			col.dados(corte(ec.nome(), 80), corte(ec.nomeDeCima(), 40), corte(ec.nomeDeBaixo(), 40), corte(ec.descricao(), 400), false, itens, agora);
			colecoesNovas++;
		}
		return new Importados(criados, mentoresNovos, colecoesNovas, ignorados);
	}

	// ------------------------------------------------------------------ apoio

	private static List<String> lista(List<String> valores, int maximo) {
		return valores == null ? List.of() : valores.stream().filter(v -> v != null && !v.isBlank()).map(v -> corte(v.strip(), 40)).distinct()
			.limit(maximo).toList();
	}

	private static String corte(String valor, int maximo) {
		if (valor == null) {
			return "";
		}
		String limpo = valor.strip();
		return limpo.length() > maximo ? limpo.substring(0, maximo) : limpo;
	}

	private static String texto(String valor) {
		return valor == null ? "" : valor.strip();
	}

	/** Uma linha só (a especialidade, a frase): quebras de linha e espaços repetidos viram um espaço. */
	static String linha(String valor) {
		return texto(valor).replaceAll("\\s+", " ");
	}

	/** A bio completa: os parágrafos ficam, mas sem linhas em branco a mais nem espaço no fim da linha. */
	static String paragrafos(String valor) {
		return texto(valor).replaceAll("\\R", "\n").replaceAll("[ \\t]+\n", "\n").replaceAll("\n{3,}", "\n\n");
	}

	/** A frase em destaque já ganha aspas no portal: as que vierem coladas nas pontas saem. */
	static String semAspas(String frase) {
		return frase.replaceAll("^[\"“”'‘’«»]+|[\"“”'‘’«»]+$", "").strip();
	}

	private static int limitar(int valor) {
		return Math.max(0, Math.min(100, valor));
	}

}
