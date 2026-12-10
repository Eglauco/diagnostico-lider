package br.com.diagnosticolider.palco;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.apresentador.ApresentadorService;
import br.com.diagnosticolider.campanha.CodigoCampanha;
import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.CalculadoraResultado;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.empresa.LogomarcaService;
import br.com.diagnosticolider.palco.PalcoDtos.AoVivo;
import br.com.diagnosticolider.palco.PalcoDtos.DadosPalco;
import br.com.diagnosticolider.palco.PalcoDtos.Escolha;
import br.com.diagnosticolider.palco.PalcoDtos.Faixa;
import br.com.diagnosticolider.palco.PalcoDtos.FaixaTelao;
import br.com.diagnosticolider.palco.PalcoDtos.OpcaoTelao;
import br.com.diagnosticolider.palco.PalcoDtos.PalcoItem;
import br.com.diagnosticolider.palco.PalcoDtos.PalcoPublico;
import br.com.diagnosticolider.palco.PalcoDtos.PerguntaTelao;
import br.com.diagnosticolider.palco.PalcoDtos.Ponto;
import br.com.diagnosticolider.palco.PalcoDtos.Responder;
import br.com.diagnosticolider.palco.PalcoDtos.Resultado;
import br.com.diagnosticolider.palco.PalcoDtos.Telao;
import br.com.diagnosticolider.questionario.FaixaResultado;
import br.com.diagnosticolider.questionario.Opcao;
import br.com.diagnosticolider.questionario.Pergunta;
import br.com.diagnosticolider.questionario.Questionario;
import br.com.diagnosticolider.questionario.QuestionarioDto;
import br.com.diagnosticolider.questionario.QuestionarioRepository;
import br.com.diagnosticolider.questionario.QuestionarioVersao;
import br.com.diagnosticolider.questionario.QuestionarioVersaoRepository;

/**
 * O Modo Palco: a versão relâmpago do diagnóstico, para o meio da palestra. A plateia responde às
 * perguntas pelo celular, sem se identificar, e vê a própria faixa; o telão mostra a sala chegando
 * e, no fim, o diagnóstico da sala; o painel fica com o resumo e a planilha.
 */
@Service
@Transactional(readOnly = true)
public class PalcoService {

	/** O questionário relâmpago (V19): separado do diagnóstico completo. */
	static final String QUESTIONARIO = "palco-relampago";

	/** Sem vogais (nenhuma palavra se forma no telão) e sem 0/1, que se confundem com O/l. */
	private static final String ALFABETO_CODIGO = "23456789bcdfghjkmnpqrstvwxz";

	private static final String ALFABETO_CHAVE = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";

	private static final int TAMANHO_CODIGO = 5;

	private static final int TAMANHO_CHAVE = 24;

	private static final DateTimeFormatter DATA_HORA = DateTimeFormatter
		.ofPattern("d 'de' MMMM 'de' yyyy, 'às' H'h'mm", Locale.of("pt", "BR"));

	private final SecureRandom aleatorio = new SecureRandom();

	private final PalcoRepository palcos;

	private final PalcoRespostaRepository plateia;

	private final EmpresaRepository empresas;

	private final QuestionarioRepository questionarios;

	private final QuestionarioVersaoRepository versoes;

	private final CalculadoraResultado calculadora;

	private final LogomarcaService logomarcas;

	private final ApresentadorService apresentador;

	private final PlanilhaPalco planilha;

	private final QuemEsta quemEsta;

	private final Clock clock;

	private final String urlPublica;

	PalcoService(PalcoRepository palcos, PalcoRespostaRepository plateia, EmpresaRepository empresas,
			QuestionarioRepository questionarios, QuestionarioVersaoRepository versoes, CalculadoraResultado calculadora,
			LogomarcaService logomarcas, ApresentadorService apresentador, PlanilhaPalco planilha, QuemEsta quemEsta,
			Clock clock, AppProperties propriedades) {
		this.palcos = palcos;
		this.plateia = plateia;
		this.empresas = empresas;
		this.questionarios = questionarios;
		this.versoes = versoes;
		this.calculadora = calculadora;
		this.logomarcas = logomarcas;
		this.apresentador = apresentador;
		this.planilha = planilha;
		this.quemEsta = quemEsta;
		this.clock = clock;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
	}

	// ================================================================== painel

	public List<PalcoItem> listar(Long empresaId) {
		empresa(empresaId);
		Map<Long, Resumo> resumos = resumos(plateia.resumoDaEmpresa(empresaId));
		return palcos.daEmpresa(empresaId)
			.stream()
			.map(p -> item(p, resumos.getOrDefault(p.getId(), Resumo.VAZIO)))
			.toList();
	}

	@Transactional
	public PalcoItem criar(Long empresaId, DadosPalco dados) {
		Empresa empresa = empresa(empresaId);
		String titulo = titulo(dados);
		Palco palco = palcos.save(new Palco(empresa, versaoPublicada(), novoCodigo(), novaChave(), titulo,
				quemEsta.nome(), agora()));
		return item(palco, Resumo.VAZIO);
	}

	@Transactional
	public PalcoItem renomear(Long empresaId, Long palcoId, DadosPalco dados) {
		Palco palco = doPainel(empresaId, palcoId);
		palco.renomear(titulo(dados));
		return item(palco);
	}

	/** Para de receber respostas. O telão e o resumo continuam. */
	@Transactional
	public PalcoItem encerrar(Long empresaId, Long palcoId) {
		Palco palco = doPainel(empresaId, palcoId);
		palco.encerrar(agora());
		return item(palco);
	}

	@Transactional
	public PalcoItem reabrir(Long empresaId, Long palcoId) {
		Palco palco = doPainel(empresaId, palcoId);
		palco.reabrir();
		return item(palco);
	}

	/** Apaga o palco e as respostas. */
	@Transactional
	public void excluir(Long empresaId, Long palcoId) {
		Palco palco = doPainel(empresaId, palcoId);
		plateia.apagarDoPalco(palco.getId());
		palcos.delete(palco);
	}

	/** Zera as respostas (as de teste, antes da palestra). O QR Code e o telão continuam os mesmos. */
	@Transactional
	public PalcoItem zerar(Long empresaId, Long palcoId) {
		Palco palco = doPainel(empresaId, palcoId);
		plateia.apagarDoPalco(palco.getId());
		return item(palco, Resumo.VAZIO);
	}

	public record Arquivo(String nome, byte[] conteudo) {
	}

	/** As respostas em Excel, sem identificação: quando, a faixa, o índice e cada escolha. */
	public Arquivo planilha(Long empresaId, Long palcoId) {
		Palco palco = doPainel(empresaId, palcoId);
		List<Pergunta> perguntas = palco.getVersao().getPerguntas();
		Map<Long, String> textos = new HashMap<>();
		perguntas.forEach(p -> p.getOpcoes().forEach(o -> textos.put(o.getId(), o.getTexto())));
		List<PlanilhaPalco.Linha> linhas = plateia.doPalco(palco.getId())
			.stream()
			.map(r -> new PlanilhaPalco.Linha(r.getRespondidoEm(), r.getFaixa().getCodigo(), r.getPontuacao(),
					perguntas.stream().map(p -> textos.get(r.getEscolhas().get(p.getId()))).toList(), r.getVezes()))
			.toList();
		List<String> rotulos = new ArrayList<>();
		for (int i = 0; i < perguntas.size(); i++) {
			Pergunta p = perguntas.get(i);
			rotulos.add(p.getDimensao() != null ? p.getDimensao().getNome() : "Pergunta " + (i + 1));
		}
		int pessoas = linhas.size();
		String subtitulo = (pessoas == 1 ? "1 resposta" : Numeros.milhar(pessoas) + " respostas") + ". Exportado em "
				+ DATA_HORA.format(agora().atZone(Datas.FUSO)).replace("h00", "h") + ".";
		byte[] conteudo = planilha.gerar("Palco · " + palco.getTitulo() + " · " + palco.getEmpresa().getNome(),
				subtitulo, rotulos, linhas);
		String nome = CodigoCampanha.normalizar(palco.getTitulo());
		return new Arquivo("palco-" + (nome.isEmpty() ? palco.getCodigo() : nome) + ".xlsx", conteudo);
	}

	// ================================================================== celular da plateia

	public PalcoPublico abrir(String codigo) {
		Palco palco = porCodigo(codigo);
		return new PalcoPublico(palco.getCodigo(), palco.getTitulo(), palco.aberto(), logomarcas.marca(palco.getEmpresa()),
				apresentador.marca(), QuestionarioDto.de(palco.getVersao()).perguntas());
	}

	/**
	 * Confere as escolhas e calcula a faixa (como no diagnóstico completo). Com o id da resposta que
	 * o celular já deu neste palco, troca a resposta em vez de contar a pessoa duas vezes.
	 */
	@Transactional
	public Resultado responder(String codigo, Responder pedido) {
		Palco palco = porCodigo(codigo);
		if (!palco.aberto()) {
			var erro = RegraNegocioException
				.conflito("Este palco já fechou e não recebe mais respostas. Obrigado por participar!");
			erro.getBody().setProperty("encerrado", true);
			throw erro;
		}
		QuestionarioVersao versao = palco.getVersao();
		Map<Long, Long> pedidas = new HashMap<>();
		if (pedido.respostas() != null) {
			for (Escolha e : pedido.respostas()) {
				if (e != null && e.perguntaId() != null) {
					pedidas.put(e.perguntaId(), e.opcaoId());
				}
			}
		}
		Map<Long, Long> escolhas = new LinkedHashMap<>();
		List<CalculadoraResultado.Item> itens = new ArrayList<>();
		for (Pergunta p : versao.getPerguntas()) {
			Long opcaoId = pedidas.get(p.getId());
			Opcao opcao = p.getOpcoes().stream().filter(o -> o.getId().equals(opcaoId)).findFirst().orElse(null);
			if (opcao == null) {
				throw new RegraNegocioException(
						"Responda às %d perguntas antes de ver o resultado.".formatted(versao.getPerguntas().size()));
			}
			escolhas.put(p.getId(), opcao.getId());
			itens.add(new CalculadoraResultado.Item(p.getDimensao() == null ? null : p.getDimensao().getCodigo(),
					p.pontuacaoMinima(), p.pontuacaoMaxima(), opcao.getPontos()));
		}
		int pontuacao = calculadora.calcular(itens).geral();
		FaixaResultado faixa = versao.faixaPara(pontuacao);
		Instant agora = agora();
		PalcoResposta resposta = (pedido.substitui() == null ? null
				: plateia.findByIdAndPalcoId(pedido.substitui(), palco.getId()).orElse(null));
		if (resposta == null) {
			resposta = new PalcoResposta(palco, agora);
		}
		resposta.responder(pontuacao, faixa, escolhas, agora);
		plateia.save(resposta);
		return resultado(resposta);
	}

	/** O resultado guardado no celular (voltar à página mostra a faixa de novo). */
	public Resultado resultado(String codigo, UUID id) {
		Palco palco = porCodigo(codigo);
		return plateia.findByIdAndPalcoId(id, palco.getId())
			.map(this::resultado)
			.orElseThrow(() -> new NaoEncontradoException("Não achamos a sua resposta neste palco."));
	}

	private Resultado resultado(PalcoResposta r) {
		FaixaResultado f = r.getFaixa();
		Palco palco = r.getPalco();
		return new Resultado(r.getId(), r.getPontuacao(), faixa(f),
				f.getRecomendacoes().isEmpty() ? null : f.getRecomendacoes().getFirst(),
				palco.getVersao().getFaixas().stream().map(PalcoService::faixa).toList(), palco.aberto());
	}

	// ================================================================== telão

	/** O que o telão carrega uma vez: as marcas, o endereço do QR Code, as faixas e as perguntas. */
	public Telao telao(String chave) {
		Palco palco = porChave(chave);
		QuestionarioVersao v = palco.getVersao();
		List<FaixaTelao> faixas = v.getFaixas()
			.stream()
			.map(f -> new FaixaTelao(f.getCodigo(), f.getTitulo(), f.getResumo(), f.getLeituraEmpresa(),
					f.getPontuacaoMinima(), f.getPontuacaoMaxima()))
			.toList();
		String link = link(palco);
		return new Telao(palco.getCodigo(), palco.getTitulo(), link, visivel(link), logomarcas.marca(palco.getEmpresa()),
				apresentador.marca(), faixas, v.getPerguntas().stream().map(PalcoService::perguntaTelao).toList());
	}

	/**
	 * O que muda enquanto a plateia responde: quantos, as faixas, um ponto por pessoa, as escolhas de
	 * cada pergunta e quantos chegaram no último minuto. Sem o id inteiro das respostas (que abre o
	 * resultado de cada pessoa).
	 */
	public AoVivo aoVivo(String chave) {
		Palco palco = porChave(chave);
		List<Object[]> linhas = plateia.pontosDoTelao(palco.getId());
		Map<String, Integer> porFaixa = new LinkedHashMap<>();
		palco.getVersao().getFaixas().forEach(f -> porFaixa.put(f.getCodigo(), 0));
		List<Ponto> pontos = new ArrayList<>(linhas.size());
		long soma = 0;
		for (Object[] l : linhas) {
			int pontuacao = ((Number) l[1]).intValue();
			String faixa = (String) l[2];
			pontos.add(new Ponto(curto((UUID) l[0]), pontuacao, faixa));
			porFaixa.merge(faixa, 1, Integer::sum);
			soma += pontuacao;
		}
		Map<Long, Integer> porOpcao = new HashMap<>();
		plateia.escolhasDoTelao(palco.getId())
			.forEach(l -> porOpcao.put(((Number) l[0]).longValue(), ((Number) l[1]).intValue()));
		Integer media = linhas.isEmpty() ? null : (int) Math.round((double) soma / linhas.size());
		Instant agora = agora();
		int ultimoMinuto = (int) plateia.countByPalcoIdAndRespondidoEmAfter(palco.getId(), agora.minus(Duration.ofMinutes(1)));
		return new AoVivo(palco.aberto(), linhas.size(), media, porFaixa, pontos, porOpcao, ultimoMinuto, agora);
	}

	// ================================================================== apoio

	/** O resumo de um palco: quantas respostas, a média dos índices e quantas em cada faixa. */
	private record Resumo(int respostas, Integer media, Map<String, Integer> porFaixa) {

		static final Resumo VAZIO = new Resumo(0, null, Map.of());

	}

	private static Map<Long, Resumo> resumos(List<Object[]> linhas) {
		Map<Long, Map<String, Integer>> faixas = new HashMap<>();
		Map<Long, long[]> somas = new HashMap<>();
		for (Object[] l : linhas) {
			Long palco = (Long) l[0];
			int quantas = ((Number) l[2]).intValue();
			faixas.computeIfAbsent(palco, k -> new LinkedHashMap<>()).put((String) l[1], quantas);
			long[] s = somas.computeIfAbsent(palco, k -> new long[2]);
			s[0] += quantas;
			s[1] += ((Number) l[3]).longValue();
		}
		Map<Long, Resumo> resumos = new HashMap<>();
		faixas.forEach((palco, porFaixa) -> {
			long[] s = somas.get(palco);
			resumos.put(palco, new Resumo((int) s[0], (int) Math.round((double) s[1] / s[0]), porFaixa));
		});
		return resumos;
	}

	private PalcoItem item(Palco p) {
		return item(p, resumos(plateia.resumoDoPalco(p.getId())).getOrDefault(p.getId(), Resumo.VAZIO));
	}

	private PalcoItem item(Palco p, Resumo r) {
		return new PalcoItem(p.getId(), p.getCodigo(), p.getTitulo(), p.aberto(), p.getCriadoEm(), p.getCriadoPor(),
				p.getEncerradoEm(), r.respostas(), r.media(), r.porFaixa(), link(p),
				urlPublica + "/telao/" + p.getChaveTelao());
	}

	private static Faixa faixa(FaixaResultado f) {
		return new Faixa(f.getCodigo(), f.getTitulo(), f.getResumo(), f.getPontuacaoMinima(), f.getPontuacaoMaxima());
	}

	private static PerguntaTelao perguntaTelao(Pergunta p) {
		int minimo = p.pontuacaoMinima();
		int maximo = p.pontuacaoMaxima();
		return new PerguntaTelao(p.getId(), p.getCodigo(), p.getDimensao() == null ? null : p.getDimensao().getNome(),
				p.getEnunciado(), p.getAlerta(),
				p.getOpcoes()
					.stream()
					.map(o -> new OpcaoTelao(o.getId(), o.getTexto(),
							maximo == minimo ? 100 : (int) Math.round(100.0 * (o.getPontos() - minimo) / (maximo - minimo))))
					.toList());
	}

	private String link(Palco p) {
		return urlPublica + "/p/" + p.getCodigo();
	}

	/** "https://www.site.com.br/p/k7m2q" → "site.com.br/p/k7m2q": o que cabe no telão para digitar. */
	static String visivel(String link) {
		return link.replaceFirst("^https?://", "").replaceFirst("^www\\.", "");
	}

	/** O começo do id: basta para o telão, e sozinho não abre o resultado de ninguém. */
	private static String curto(UUID id) {
		return id.toString().substring(0, 8);
	}

	private static String titulo(DadosPalco dados) {
		String titulo = dados == null || dados.titulo() == null ? "" : dados.titulo().strip().replaceAll("\\s+", " ");
		if (titulo.length() < 3) {
			throw new RegraNegocioException("Dê um nome ao palco, como o nome do evento.").noCampo("titulo");
		}
		if (titulo.length() > 120) {
			throw new RegraNegocioException("Use até 120 caracteres no nome.").noCampo("titulo");
		}
		return titulo;
	}

	private QuestionarioVersao versaoPublicada() {
		Questionario questionario = questionarios.findByCodigo(QUESTIONARIO)
			.orElseThrow(() -> new IllegalStateException("O questionário do palco não está no banco (V19)."));
		return versoes.findFirstByQuestionarioIdAndStatus(questionario.getId(), QuestionarioVersao.Status.PUBLICADA)
			.orElseThrow(() -> new IllegalStateException("O questionário do palco não tem versão publicada."));
	}

	private Palco porCodigo(String codigo) {
		String limpo = codigo == null ? "" : codigo.strip().toLowerCase(Locale.ROOT);
		return palcos.findByCodigo(limpo)
			.orElseThrow(() -> new NaoEncontradoException("Este endereço não abre nenhum palco. Confira o que está no telão."));
	}

	private Palco porChave(String chave) {
		return palcos.findByChaveTelao(chave)
			.orElseThrow(() -> new NaoEncontradoException("Este telão não existe mais. Abra de novo pelo painel."));
	}

	private Palco doPainel(Long empresaId, Long palcoId) {
		return palcos.findByIdAndEmpresaId(palcoId, empresaId)
			.orElseThrow(() -> new NaoEncontradoException("Palco não encontrado."));
	}

	private Empresa empresa(Long id) {
		return empresas.findById(id).orElseThrow(() -> new NaoEncontradoException("Empresa não encontrada."));
	}

	private String novoCodigo() {
		return gerar(ALFABETO_CODIGO, TAMANHO_CODIGO, palcos::existsByCodigo);
	}

	private String novaChave() {
		return gerar(ALFABETO_CHAVE, TAMANHO_CHAVE, palcos::existsByChaveTelao);
	}

	private String gerar(String alfabeto, int tamanho, Predicate<String> existe) {
		for (int tentativa = 0; tentativa < 8; tentativa++) {
			var sb = new StringBuilder(tamanho);
			for (int i = 0; i < tamanho; i++) {
				sb.append(alfabeto.charAt(aleatorio.nextInt(alfabeto.length())));
			}
			if (!existe.test(sb.toString())) {
				return sb.toString();
			}
		}
		throw new IllegalStateException("Não foi possível gerar um código único para o palco.");
	}

	private Instant agora() {
		return Instant.now(clock);
	}

}
