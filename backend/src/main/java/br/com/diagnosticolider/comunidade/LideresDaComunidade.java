package br.com.diagnosticolider.comunidade;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.portal.PortalService;

/**
 * A comunidade para as Mensagens entre líderes (o pacote mensagens): quem é a pessoa, o cartão de cada líder, o bloqueio
 * (um só: vale no mural e nas conversas), a busca e o que duas pessoas têm em comum. As Mensagens não leem as tabelas da
 * comunidade por conta própria: as regras de quem vê quem continuam todas aqui.
 */
@Service
public class LideresDaComunidade {

	/** Quem está usando as Mensagens. aceitouRegras: as regras da comunidade também valem nas conversas. */
	public record Eu(long contaId, String codigo, String nome, boolean aceitouRegras, boolean mentor) {
	}

	/** Um líder como a comunidade mostra: os mesmos campos do cartão do mural. */
	public record Lider(String codigo, String nome, String linha, String momento, String cor, String foto, String mentor, String foco) {
	}

	/** A conta por trás de um perfil. mentor: tem acesso de mentor hoje. */
	public record Conta(long contaId, String codigo, boolean mentor) {
	}

	/** Uma conta sugerida e por que ela aparece (nulo: sem motivo a dizer). */
	public record Sugestao(Conta conta, String motivo) {
	}

	/**
	 * A outra pessoa de uma conversa. aVista: a conta está ativa, a moderação não escondeu o perfil dela e as duas estão na mesma
	 * comunidade (a de todos ou a das contas de teste). bloqueei: eu bloqueei; bloqueou: ela me bloqueou.
	 */
	public record Outra(Conta conta, Lider cartao, boolean aVista, boolean bloqueei, boolean bloqueou) {
	}

	/** O que os dois já mostram no perfil e têm igual (nada que só um dos dois mostre). conteudos: os endereços. */
	public record EmComum(List<String> temas, List<String> conteudos, String momento, boolean conversaramNoMural) {
	}

	/** O que a ficha da conversa conta de um líder. ajudou: quantas respostas dele ajudaram alguém no mural. */
	public record Ficha(List<String> temas, Instant desde, int ajudou) {
	}

	/** Um tema de "Pergunte-me sobre" e quantos líderes o escolheram. */
	public record Tema(String nome, int lideres) {
	}

	/** Os temas mudam devagar: a lista vale por alguns minutos. */
	private static final Duration TEMAS_VALEM = Duration.ofMinutes(10);

	/** Um tema com uma pessoa só apontaria para ela: aparece a partir de 2. */
	private static final int MINIMO_DO_TEMA = 2;

	/** O começo de um post ou da apresentação, num motivo ou no "sobre" de um pedido. */
	private static final int COMECO = 80;

	private record TemasDeAgora(List<Tema> temas, Instant quando) {
	}

	private final EntradaNaComunidade entrada;

	private final MembroDaComunidadeRepository membros;

	private final ConsultasDaComunidade consultas;

	private final ConsultasDosLideres lideres;

	private final CartoesDaComunidade cartoes;

	/** Os temas de cada comunidade (a de todos e a das contas de teste), por alguns minutos. */
	private final Map<String, TemasDeAgora> temas = new ConcurrentHashMap<>();

	LideresDaComunidade(EntradaNaComunidade entrada, MembroDaComunidadeRepository membros, ConsultasDaComunidade consultas,
			ConsultasDosLideres lideres, CartoesDaComunidade cartoes) {
		this.entrada = entrada;
		this.membros = membros;
		this.consultas = consultas;
		this.lideres = lideres;
		this.cartoes = cartoes;
	}

	/** O líder ou o mentor (a equipe do painel não entra: 403). Cria o perfil dele na comunidade, se é a primeira vez. */
	@Transactional
	public Eu entrar(PortalService.Pessoa pessoa) {
		return eu(entrada.paraDenunciar(pessoa), pessoa);
	}

	/** Aceita as regras da comunidade (quem já aceitou continua como está). */
	@Transactional
	public Eu aceitarRegras(PortalService.Pessoa pessoa) {
		EntradaNaComunidade.Contexto c = entrada.paraAceitarRegras(pessoa);
		c.membro().aceitarRegras(entrada.agora());
		membros.flush();
		return eu(c, pessoa);
	}

	private static Eu eu(EntradaNaComunidade.Contexto c, PortalService.Pessoa pessoa) {
		return new Eu(c.contaId(), c.membro().getCodigo(), c.nome(), c.membro().aceitouRegras(), pessoa.mentor());
	}

	// ------------------------------------------------------------------ a outra pessoa

	/** O dono de um código que o leitor pode ver: já aceitou as regras, está à vista e ninguém bloqueou ninguém. */
	@Transactional(readOnly = true)
	public Optional<Conta> doCodigo(long leitor, String codigo) {
		return membros.findByCodigo(codigo == null ? "" : codigo.strip())
			.filter(MembroDaComunidade::aceitouRegras)
			.filter(m -> !m.getContaId().equals(leitor))
			// Quem eu bloqueei continua abrindo, para eu poder desbloquear.
			.filter(m -> lideres.bloqueou(leitor, m.getContaId()) || consultas.quemVe(List.of(m.getContaId()), leitor).contains(m.getContaId()))
			.flatMap(m -> Optional.ofNullable(consultas.cartoes(List.of(m.getContaId())).get(m.getContaId())))
			.map(LideresDaComunidade::conta);
	}

	/** A outra pessoa de uma conversa que já existe (vazio: ela saiu do portal). */
	@Transactional(readOnly = true)
	public Optional<Outra> outra(long eu, long conta) {
		ConsultasDaComunidade.Cartao cartao = consultas.cartoes(List.of(conta)).get(conta);
		if (cartao == null) {
			return Optional.empty();
		}
		boolean aVista = lideres.ativa(conta) && membros.findById(conta)
			.filter(MembroDaComunidade::visivel)
			.filter(m -> m.getComunidade().equals(lideres.comunidadeDe(eu)))
			.isPresent();
		return Optional.of(new Outra(conta(cartao), lider(CartoesDaComunidade.membro(cartao)), aVista, lideres.bloqueou(eu, conta),
				lideres.bloqueou(conta, eu)));
	}

	/** Destas contas, as que a pessoa vê (ninguém bloqueou ninguém, e o perfil está à vista). */
	@Transactional(readOnly = true)
	public Set<Long> quemVe(long eu, Collection<Long> contas) {
		return consultas.quemVe(contas, eu);
	}

	/** Destas contas, as que a pessoa bloqueou (quem a bloqueou não aparece aqui). */
	@Transactional(readOnly = true)
	public Set<Long> bloqueadas(long eu, Collection<Long> contas) {
		return lideres.bloqueadas(eu, contas);
	}

	/** Os cartões de algumas contas (as que saíram da comunidade ficam de fora). */
	@Transactional(readOnly = true)
	public Map<Long, Lider> cartoes(Collection<Long> contas) {
		Map<Long, Lider> mapa = new HashMap<>();
		if (!contas.isEmpty()) {
			cartoes.mapaDeMembros(contas).forEach((conta, m) -> mapa.put(conta, lider(m)));
		}
		return mapa;
	}

	/** Bloqueia: o mesmo bloqueio do mural, nos dois sentidos. */
	@Transactional
	public void bloquear(long quem, long alvo) {
		consultas.bloquear(quem, alvo, entrada.agora());
	}

	// ------------------------------------------------------------------ com quem falar

	/** Líderes pelo nome, pela linha ou pelos temas. */
	@Transactional(readOnly = true)
	public List<Sugestao> buscar(long leitor, String digitado, int quantos) {
		return procurar(leitor, digitado, null, quantos);
	}

	/** O mesmo, só entre estas contas. */
	@Transactional(readOnly = true)
	public List<Sugestao> buscarEntre(long leitor, String digitado, Collection<Long> contas, int quantos) {
		return procurar(leitor, digitado, contas, quantos);
	}

	private List<Sugestao> procurar(long leitor, String digitado, Collection<Long> entre, int quantos) {
		List<String> termos = TermosDaBusca.termos(digitado);
		if (termos.isEmpty()) {
			return List.of();
		}
		List<ConsultasDaComunidade.Cartao> achados = consultas.buscarMembros(lideres.comunidadeDe(leitor), leitor, termos, entre, quantos + 1)
			.stream()
			.filter(c -> !c.contaId().equals(leitor))
			.limit(quantos)
			.toList();
		Map<Long, List<String>> temasDe = new HashMap<>();
		membros.findAllById(achados.stream().map(ConsultasDaComunidade.Cartao::contaId).toList())
			.forEach(m -> temasDe.put(m.getContaId(), JsonDoPerfil.temas(m.getTemas())));
		return achados.stream()
			.map(c -> new Sugestao(conta(c), peloTema(termos, c.nome(), c.linha(), temasDe.getOrDefault(c.contaId(), List.of()))))
			.toList();
	}

	/** O tema que trouxe a pessoa para a busca. Nulo quando o nome e a linha, que já estão na tela, explicam. */
	static String peloTema(List<String> termos, String nome, String linha, List<String> temas) {
		String naTela = TermosDaBusca.normalizar(nome, linha == null ? "" : linha);
		List<String> faltam = termos.stream().filter(t -> !TermosDaBusca.casa(naTela, List.of(t))).toList();
		return temas.stream()
			.filter(tema -> faltam.stream().anyMatch(t -> TermosDaBusca.casa(TermosDaBusca.normalizar(tema), List.of(t))))
			.findFirst()
			.map(tema -> "Topa ajudar com " + noMeioDaFrase(tema.strip()))
			.orElse(null);
	}

	/** "Delegação" vira "delegação"; uma sigla ("PDCA") fica como está. */
	private static String noMeioDaFrase(String tema) {
		boolean sigla = tema.length() > 1 && Character.isUpperCase(tema.charAt(0)) && Character.isUpperCase(tema.charAt(1));
		return sigla || tema.isEmpty() ? tema : Character.toLowerCase(tema.charAt(0)) + tema.substring(1);
	}

	/** Quem escolheu este tema em "Pergunte-me sobre" e o leitor vê: quem mais ajudou no mural primeiro. */
	@Transactional(readOnly = true)
	public List<Sugestao> doTema(long leitor, String tema, int quantos) {
		Map<Long, String> motivos = new LinkedHashMap<>();
		for (ConsultasDosLideres.ComTema l : lideres.doTema(lideres.comunidadeDe(leitor), TermosDaBusca.normalizar(tema), leitor, quantos)) {
			motivos.put(l.conta(), switch (l.ajudou()) {
				case 0 -> l.sobre() == null || l.sobre().isBlank() ? null : RegrasDaComunidade.comeco(l.sobre(), COMECO);
				case 1 -> "Uma resposta já ajudou alguém no mural";
				default -> l.ajudou() + " respostas que ajudaram no mural";
			});
		}
		return visiveis(motivos, leitor, quantos);
	}

	/** Quem já trocou respostas com a pessoa no mural, o mais recente primeiro. */
	@Transactional(readOnly = true)
	public List<Sugestao> jaConversaram(long leitor, int quantos) {
		Map<Long, String> motivos = new LinkedHashMap<>();
		for (ConsultasDosLideres.NoMural l : lideres.jaConversaram(leitor, quantos * 2)) {
			String comeco = "“" + RegrasDaComunidade.comeco(l.texto(), COMECO) + "”";
			motivos.put(l.conta(), (l.euRespondi() ? "Você respondeu: " : l.noMeuPost() ? "Respondeu na sua conversa: " : "Respondeu a você: ") + comeco);
		}
		return visiveis(motivos, leitor, quantos);
	}

	/** Os dois já trocaram respostas no mural. */
	@Transactional(readOnly = true)
	public boolean conversaram(long a, long b) {
		return lideres.conversaram(a, b);
	}

	/** Os temas com mais gente na comunidade do leitor (o nome como a maioria escreveu). */
	@Transactional(readOnly = true)
	public List<Tema> temas(long leitor, int quantos) {
		String comunidade = lideres.comunidadeDe(leitor);
		TemasDeAgora de = temas.get(comunidade);
		Instant agora = entrada.agora();
		if (de == null || de.quando().plus(TEMAS_VALEM).isBefore(agora)) {
			de = new TemasDeAgora(contarTemas(lideres.temasDeTodos(comunidade)), agora);
			temas.put(comunidade, de);
		}
		return de.temas().stream().limit(quantos).toList();
	}

	/** Agrupa os temas sem ligar para acento e maiúscula; o nome que aparece é o mais usado. */
	static List<Tema> contarTemas(List<List<String>> deCadaUm) {
		Map<String, Map<String, Integer>> grupos = new LinkedHashMap<>();
		for (List<String> doLider : deCadaUm) {
			Set<String> meus = new HashSet<>();
			for (String tema : doLider) {
				String chave = TermosDaBusca.normalizar(tema);
				if (!chave.isEmpty() && meus.add(chave)) {
					grupos.computeIfAbsent(chave, k -> new LinkedHashMap<>()).merge(tema.strip(), 1, Integer::sum);
				}
			}
		}
		List<Tema> lista = new ArrayList<>();
		grupos.forEach((chave, nomes) -> {
			int total = nomes.values().stream().mapToInt(Integer::intValue).sum();
			if (total >= MINIMO_DO_TEMA) {
				lista.add(new Tema(nomes.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow().getKey(), total));
			}
		});
		lista.sort(Comparator.comparingInt(Tema::lideres).reversed().thenComparing(Tema::nome));
		return lista;
	}

	// ------------------------------------------------------------------ de onde veio a conversa

	/** O tema do líder que é este (sem ligar para acento e maiúscula), como ele escreveu. */
	@Transactional(readOnly = true)
	public Optional<String> temaDe(long conta, String tema) {
		String procurado = TermosDaBusca.normalizar(tema == null ? "" : tema);
		return procurado.isEmpty() ? Optional.empty()
				: membros.findById(conta)
					.stream()
					.flatMap(m -> JsonDoPerfil.temas(m.getTemas()).stream())
					.filter(t -> TermosDaBusca.normalizar(t).equals(procurado))
					.findFirst();
	}

	/**
	 * Uma conversa do mural que está no ar e que os dois veem (vazio: não existe, saiu, é da própria comunidade ou um dos dois não a
	 * vê): o começo dela vai aparecer para os dois.
	 */
	@Transactional(readOnly = true)
	public Optional<Long> post(String id, long um, long outro) {
		if (id == null || !id.strip().matches("\\d{1,18}")) {
			return Optional.empty();
		}
		long post = Long.parseLong(id.strip());
		return lideres.comecosDosPosts(List.of(post)).containsKey(post) && consultas.vePost(post, um) && consultas.vePost(post, outro)
				? Optional.of(post)
				: Optional.empty();
	}

	/** O começo de cada post que ainda está no ar. */
	@Transactional(readOnly = true)
	public Map<Long, String> comecosDosPosts(Collection<Long> posts) {
		Map<Long, String> mapa = new HashMap<>();
		if (!posts.isEmpty()) {
			lideres.comecosDosPosts(posts).forEach((id, texto) -> mapa.put(id, RegrasDaComunidade.comeco(texto, COMECO)));
		}
		return mapa;
	}

	// ------------------------------------------------------------------ a ficha

	/** Só o que os dois mostram no perfil. */
	@Transactional(readOnly = true)
	public EmComum emComum(long a, long b) {
		MembroDaComunidade um = membros.findById(a).orElse(null);
		MembroDaComunidade outro = membros.findById(b).orElse(null);
		if (um == null || outro == null) {
			return new EmComum(List.of(), List.of(), null, false);
		}
		Set<String> doUm = new HashSet<>();
		JsonDoPerfil.temas(um.getTemas()).forEach(t -> doUm.add(TermosDaBusca.normalizar(t)));
		List<String> osDois = JsonDoPerfil.temas(outro.getTemas()).stream().filter(t -> doUm.contains(TermosDaBusca.normalizar(t))).toList();
		List<String> conteudos = um.isMostrarCertificados() && outro.isMostrarCertificados() ? lideres.certificadosDosDois(a, b) : List.of();
		String momento = um.getMomento() != null && um.getMomento().equals(outro.getMomento()) ? um.getMomento() : null;
		return new EmComum(osDois, conteudos, momento, lideres.conversaram(a, b));
	}

	@Transactional(readOnly = true)
	public Ficha ficha(long conta) {
		return membros.findById(conta)
			.map(m -> new Ficha(JsonDoPerfil.temas(m.getTemas()), m.desde(), lideres.respostasQueAjudaram(conta)))
			.orElse(new Ficha(List.of(), null, 0));
	}

	// ------------------------------------------------------------------ apoio

	/** Só quem o leitor vê, na ordem em que veio. */
	private List<Sugestao> visiveis(Map<Long, String> motivos, long leitor, int quantos) {
		if (motivos.isEmpty()) {
			return List.of();
		}
		Map<Long, ConsultasDaComunidade.Cartao> mapa = consultas.cartoes(consultas.quemVe(motivos.keySet(), leitor));
		return motivos.entrySet()
			.stream()
			.filter(m -> mapa.containsKey(m.getKey()))
			.limit(quantos)
			.map(m -> new Sugestao(conta(mapa.get(m.getKey())), m.getValue()))
			.toList();
	}

	private static Conta conta(ConsultasDaComunidade.Cartao c) {
		return new Conta(c.contaId(), c.codigo(), c.mentor() != null);
	}

	private static Lider lider(ComunidadeDtos.Membro m) {
		return new Lider(m.codigo(), m.nome(), m.linha(), m.momento(), m.cor(), m.foto(), m.mentor(), m.foco());
	}

}
