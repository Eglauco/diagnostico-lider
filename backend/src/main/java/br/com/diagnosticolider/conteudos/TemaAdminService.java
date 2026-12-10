package br.com.diagnosticolider.conteudos;

import java.text.Collator;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.DimensaoDoTema;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemaResumo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemasDto;
import br.com.diagnosticolider.questionario.Dimensao;

/**
 * Os temas do portal no painel. Os conteúdos citam o tema pelo nome e a home guarda a fileira dele como
 * TEMA:{nome}: renomear troca o nome nos dois e apagar tira o tema dos conteúdos e a fileira da home.
 */
@Service
public class TemaAdminService {

	/** O começo do código da fileira de um tema na home: TEMA:{nome}. */
	static final String TEMA = "TEMA:";

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private final TemaRepository temas;

	private final ConteudoRepository conteudos;

	private final VitrineRepository vitrines;

	private final DimensoesDoDiagnostico dimensoesDoDiagnostico;

	TemaAdminService(TemaRepository temas, ConteudoRepository conteudos, VitrineRepository vitrines, DimensoesDoDiagnostico dimensoesDoDiagnostico) {
		this.temas = temas;
		this.conteudos = conteudos;
		this.vitrines = vitrines;
		this.dimensoesDoDiagnostico = dimensoesDoDiagnostico;
	}

	/**
	 * Os nomes que existem como tema, escritos como no painel (maiúsculas e acentos de lá), sem repetir
	 * e até o máximo; os que não existem saem (um tema apagado no painel enquanto o conteúdo estava aberto).
	 */
	static List<String> soOsQueExistem(List<String> nomes, Collection<Tema> existentes, int maximo) {
		if (nomes == null) {
			return List.of();
		}
		Map<String, String> porNome = new HashMap<>();
		existentes.forEach(t -> porNome.put(chave(t.getNome()), t.getNome()));
		return nomes.stream().filter(Objects::nonNull).map(n -> porNome.get(chave(n))).filter(Objects::nonNull).distinct().limit(maximo)
			.toList();
	}

	private static String chave(String nome) {
		return nome.strip().replaceAll("\\s+", " ").toLowerCase(PT_BR);
	}

	@Transactional(readOnly = true)
	public TemasDto lista() {
		List<DimensaoDoTema> dimensoes = dimensoes();
		Usos usos = usos();
		List<String> naHome = fileirasDaHome();
		List<TemaResumo> lista = ordenados(temas.findAll(), dimensoes).stream().map(t -> resumo(t, usos, naHome)).toList();
		return new TemasDto(lista, dimensoes);
	}

	@Transactional
	public TemaResumo criar(TemaPedido pedido) {
		Tema t = new Tema(Instant.now());
		preencher(t, pedido);
		return resumo(temas.save(t), usos(), fileirasDaHome());
	}

	@Transactional
	public TemaResumo atualizar(Long id, TemaPedido pedido) {
		Tema t = buscar(id);
		String antes = t.getNome();
		preencher(t, pedido);
		if (!antes.equals(t.getNome())) {
			trocarNosConteudosENaHome(antes, t.getNome());
		}
		return resumo(t, usos(), fileirasDaHome());
	}

	@Transactional
	public void apagar(Long id) {
		Tema t = buscar(id);
		trocarNosConteudosENaHome(t.getNome(), null);
		temas.delete(t);
	}

	/** As dimensões do diagnóstico, uma por código (com o nome da versão mais nova do questionário), na ordem dele. */
	public List<DimensaoDoTema> dimensoes() {
		Map<String, Dimensao> porCodigo = new LinkedHashMap<>();
		dimensoesDoDiagnostico.findAll(Sort.by(Sort.Direction.DESC, "id")).forEach(d -> porCodigo.putIfAbsent(d.getCodigo(), d));
		return porCodigo.values().stream()
			.sorted(Comparator.comparingInt(Dimensao::getOrdem))
			.map(d -> new DimensaoDoTema(d.getCodigo(), d.getNome(), d.getDescricao() == null ? "" : d.getDescricao()))
			.toList();
	}

	private void preencher(Tema t, TemaPedido pedido) {
		String nome = pedido.nome().strip().replaceAll("\\s+", " ");
		temas.findFirstByNomeIgnoreCase(nome).filter(outro -> !outro.getId().equals(t.getId())).ifPresent(outro -> {
			throw RegraNegocioException.conflito("Já existe o tema " + outro.getNome() + ".").noCampo("nome");
		});
		String dimensao = pedido.dimensao() == null || pedido.dimensao().isBlank() ? null : pedido.dimensao().strip();
		if (dimensao != null && dimensoes().stream().noneMatch(d -> d.codigo().equals(dimensao))) {
			throw new RegraNegocioException("Essa dimensão não existe no diagnóstico. Recarregue a página.").noCampo("dimensao");
		}
		String nomeNaHome = pedido.nomeNaHome() == null ? "" : pedido.nomeNaHome().strip().replaceAll("\\s+", " ");
		t.dados(nome, nomeNaHome.equals(nome) ? "" : nomeNaHome, dimensao, Instant.now());
	}

	/** Troca o nome do tema nos conteúdos e na fileira da home; com "para" nulo, tira o tema dos dois. */
	private void trocarNosConteudosENaHome(String de, String para) {
		conteudos.findAll().forEach(c -> c.trocarTema(de, para));
		Vitrine v = vitrines.findById(Vitrine.UNICA).orElse(null);
		if (v == null || !v.getFileiras().contains(TEMA + de)) {
			return;
		}
		List<String> fileiras = new ArrayList<>();
		for (String f : v.getFileiras()) {
			String nova = !f.equals(TEMA + de) ? f : para == null ? null : TEMA + para;
			if (nova != null && !fileiras.contains(nova)) {
				fileiras.add(nova);
			}
		}
		v.dados(v.getDestaque(), v.getDestaqueFrase(), fileiras, Instant.now());
	}

	/** Quantos conteúdos usam cada tema, e quantos deles estão publicados (os que a fileira do tema mostra). */
	private record Usos(Map<String, Long> todos, Map<String, Long> publicados) {
	}

	private Usos usos() {
		Usos usos = new Usos(new HashMap<>(), new HashMap<>());
		for (Conteudo c : conteudos.findAll()) {
			for (String t : c.getTemas()) {
				usos.todos().merge(t, 1L, Long::sum);
				if (c.getEstado() == Conteudo.Estado.PUBLICADO) {
					usos.publicados().merge(t, 1L, Long::sum);
				}
			}
		}
		return usos;
	}

	private List<String> fileirasDaHome() {
		return vitrines.findById(Vitrine.UNICA).map(Vitrine::getFileiras).orElse(List.of());
	}

	private static TemaResumo resumo(Tema t, Usos usos, List<String> naHome) {
		return new TemaResumo(t.getId(), t.getNome(), t.getNomeNaHome(), t.getDimensao(), usos.todos().getOrDefault(t.getNome(), 0L),
				usos.publicados().getOrDefault(t.getNome(), 0L), naHome.contains(TEMA + t.getNome()));
	}

	/** Pela dimensão (na ordem do diagnóstico; sem dimensão no fim), depois pelo nome. */
	static List<Tema> ordenados(Collection<Tema> lista, List<DimensaoDoTema> dimensoes) {
		Map<String, Integer> ordem = new HashMap<>();
		for (int i = 0; i < dimensoes.size(); i++) {
			ordem.put(dimensoes.get(i).codigo(), i);
		}
		Collator collator = Collator.getInstance(PT_BR);
		return lista.stream()
			.sorted(Comparator.comparingInt((Tema t) -> t.getDimensao() == null ? Integer.MAX_VALUE : ordem.getOrDefault(t.getDimensao(), Integer.MAX_VALUE - 1))
				.thenComparing(Tema::getNome, collator))
			.toList();
	}

	private Tema buscar(Long id) {
		return temas.findById(id).orElseThrow(() -> new NaoEncontradoException("Tema não encontrado."));
	}

}
