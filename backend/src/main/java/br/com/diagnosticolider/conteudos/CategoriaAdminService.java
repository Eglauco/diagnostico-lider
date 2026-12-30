package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CategoriaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CategoriaResumo;

/**
 * As categorias dos conteúdos no painel. O slug nasce do plural e não muda mais (é o endereço da página
 * no portal); a home guarda a fileira da categoria como CATEGORIA:{slug}. Só dá para apagar a
 * categoria sem conteúdos: antes, os conteúdos dela vão para outra.
 */
@Service
public class CategoriaAdminService {

	/** O começo do código da fileira de uma categoria na home: CATEGORIA:{slug}. */
	static final String CATEGORIA = "CATEGORIA:";

	/** Os endereços que o portal já usa: uma categoria não pode ter um deles (a página dela não abriria). */
	static final Set<String> RESERVADOS = Set.of("entrar", "criar-acesso", "esqueci-a-senha", "assistir", "avaliacao", "em-alta",
			"minha-jornada", "temas", "mentores", "mentor", "minhas-perguntas", "mensagens", "suporte", "busca", "conta", "perfil", "meu-perfil", "categorias", "conteudos", "avisos", "descadastro", "ranking", "loja", "store", "comunidade",
			"planos", "plano", "meu-plano", "assinar", "assinatura", "pagamento");

	private final CategoriaRepository categorias;

	private final ConteudoRepository conteudos;

	private final VitrineRepository vitrines;

	CategoriaAdminService(CategoriaRepository categorias, ConteudoRepository conteudos, VitrineRepository vitrines) {
		this.categorias = categorias;
		this.conteudos = conteudos;
		this.vitrines = vitrines;
	}

	@Transactional(readOnly = true)
	public List<CategoriaResumo> lista() {
		Usos usos = usos();
		List<String> naHome = fileirasDaHome();
		return categorias.findAllByOrderByPosicaoAscIdAsc().stream().map(c -> resumo(c, usos, naHome)).toList();
	}

	@Transactional
	public CategoriaResumo criar(CategoriaPedido pedido) {
		Instant agora = Instant.now();
		String plural = limpo(pedido.plural());
		Categoria c = new Categoria(slugLivre(plural), categorias.ultimaPosicao() + 1, agora);
		preencher(c, pedido, agora);
		return resumo(categorias.save(c), usos(), fileirasDaHome());
	}

	@Transactional
	public CategoriaResumo atualizar(Long id, CategoriaPedido pedido) {
		Categoria c = buscar(id);
		preencher(c, pedido, Instant.now());
		return resumo(c, usos(), fileirasDaHome());
	}

	/** Só a categoria vazia: a fileira dela sai da home junto. */
	@Transactional
	public void apagar(Long id) {
		Categoria c = buscar(id);
		long dentro = conteudos.countByCategoria(c);
		if (dentro > 0) {
			throw RegraNegocioException.conflito(dentro == 1 ? "Há 1 conteúdo nesta categoria. Mude o conteúdo de categoria antes de excluir."
					: "Há " + Numeros.milhar(dentro) + " conteúdos nesta categoria. Mude os conteúdos de categoria antes de excluir.");
		}
		Vitrine v = vitrines.findById(Vitrine.UNICA).orElse(null);
		if (v != null && v.getFileiras().contains(CATEGORIA + c.getSlug())) {
			List<String> sem = v.getFileiras().stream().filter(f -> !f.equals(CATEGORIA + c.getSlug())).toList();
			v.dados(v.getDestaque(), v.getDestaqueFrase(), sem, Instant.now());
		}
		categorias.delete(c);
	}

	/** A ordem do menu e das páginas do portal: os ids que vierem, na ordem; as que faltarem vão para o fim. */
	@Transactional
	public List<CategoriaResumo> ordenar(List<Long> ids) {
		List<Categoria> todas = categorias.findAllByOrderByPosicaoAscIdAsc();
		Map<Long, Categoria> porId = new HashMap<>();
		todas.forEach(c -> porId.put(c.getId(), c));
		List<Categoria> ordem = new ArrayList<>();
		for (Long id : ids) {
			Categoria c = id == null ? null : porId.remove(id);
			if (c != null) {
				ordem.add(c);
			}
		}
		todas.stream().filter(c -> porId.containsKey(c.getId())).forEach(ordem::add);
		for (int i = 0; i < ordem.size(); i++) {
			ordem.get(i).posicionar(i + 1);
		}
		return lista();
	}

	private void preencher(Categoria c, CategoriaPedido pedido, Instant agora) {
		String nome = limpo(pedido.nome());
		String plural = limpo(pedido.plural());
		categorias.findFirstByNomeIgnoreCase(nome).filter(outra -> !outra.getId().equals(c.getId())).ifPresent(outra -> {
			throw RegraNegocioException.conflito("Já existe a categoria " + outra.getPlural() + ".").noCampo("nome");
		});
		categorias.findFirstByPluralIgnoreCase(plural).filter(outra -> !outra.getId().equals(c.getId())).ifPresent(outra -> {
			throw RegraNegocioException.conflito("Já existe a categoria " + outra.getPlural() + ".").noCampo("plural");
		});
		String descricao = pedido.descricao() == null ? "" : pedido.descricao().strip().replaceAll("\\s+", " ");
		c.dados(nome, plural, descricao, pedido.pontos(), pedido.noMenu(), agora);
	}

	/** O endereço a partir do plural: sem acento, minúsculo, com hífen; se já existe (ou o portal usa), ganha um número. */
	String slugLivre(String plural) {
		String base = ConteudoAdminService.slugDe(plural);
		if (base.length() > 36) {
			base = base.substring(0, 36).replaceAll("-$", "");
		}
		String slug = base;
		for (int n = 2; RESERVADOS.contains(slug) || categorias.existsBySlug(slug); n++) {
			slug = base + "-" + n;
		}
		return slug;
	}

	private static String limpo(String texto) {
		return texto.strip().replaceAll("\\s+", " ");
	}

	/** Quantos conteúdos há em cada categoria, e quantos deles estão publicados (os que a página e a fileira mostram). */
	private record Usos(Map<Long, Long> todos, Map<Long, Long> publicados) {
	}

	private Usos usos() {
		Usos usos = new Usos(new HashMap<>(), new HashMap<>());
		for (Conteudo c : conteudos.findAll()) {
			usos.todos().merge(c.getCategoria().getId(), 1L, Long::sum);
			if (c.getEstado() == Conteudo.Estado.PUBLICADO) {
				usos.publicados().merge(c.getCategoria().getId(), 1L, Long::sum);
			}
		}
		return usos;
	}

	private List<String> fileirasDaHome() {
		return vitrines.findById(Vitrine.UNICA).map(Vitrine::getFileiras).orElse(List.of());
	}

	private static CategoriaResumo resumo(Categoria c, Usos usos, List<String> naHome) {
		return new CategoriaResumo(c.getId(), c.getSlug(), c.getNome(), c.getPlural(), c.getDescricao(), c.getPontos(), c.isNoMenu(),
				usos.todos().getOrDefault(c.getId(), 0L), usos.publicados().getOrDefault(c.getId(), 0L), naHome.contains(CATEGORIA + c.getSlug()));
	}

	private Categoria buscar(Long id) {
		return categorias.findById(id).orElseThrow(() -> new NaoEncontradoException("Categoria não encontrada."));
	}

}
