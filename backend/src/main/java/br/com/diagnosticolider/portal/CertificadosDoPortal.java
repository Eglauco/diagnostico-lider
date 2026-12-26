package br.com.diagnosticolider.portal;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.campanha.PaginaDoLink;
import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoDoCertificado;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;
import br.com.diagnosticolider.portal.RegraDoCertificado.Avaliacao;
import br.com.diagnosticolider.portal.RegraDoCertificado.Falta;
import br.com.diagnosticolider.portal.RegraDoCertificado.Nota;

/**
 * Os certificados do Portal do Líder (quem ganha: {@link RegraDoCertificado}). A pessoa vê os que
 * ganhou e o que falta nos conteúdos concluídos ({@link #daPessoa}); o certificado é emitido, com o
 * código, na primeira vez que ela abre ({@link #emitir}), com o retrato daquele dia. Qualquer pessoa
 * com o código confere na verificação pública ({@link #publico}) e baixa o PDF ({@link #noPapel}, com
 * o QR Code da verificação). A verificação mostra o nome, o conteúdo e as datas; o e-mail, nunca. O
 * painel do administrador vê em quais conteúdos cada líder ganhou ({@link #ganhosDosEmails}); nenhuma empresa vê.
 */
@Service
public class CertificadosDoPortal {

	/** Sem vogais (nenhuma palavra se forma) e sem 0/1, que se confundem com O/I/L. */
	static final String ALFABETO = "23456789BCDFGHJKMNPQRSTVWXZ";

	/** 12 letras, mostradas em 3 grupos de 4 ("7KQ9-M2XD-4TBW"). */
	static final int TAMANHO = 12;

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy", PT_BR);

	private static final String LOGO = "relatorio/marca/ale-prates-horizontal.png";

	private static final String SITE = "Portal do Líder";

	/**
	 * Um certificado na lista da pessoa: o conteúdo (o endereço), o nome dele, a categoria, o código
	 * (nulo: ganhou, mas ainda não abriu), quando cumpriu tudo, a carga horária em minutos (0: sem a
	 * duração) e se o conteúdo tinha avaliação.
	 */
	public record Certificado(String conteudo, String nome, String categoria, String codigo, Instant concluidoEm, int minutos,
			boolean avaliado) {
	}

	/** Um conteúdo concluído que ainda não deu o certificado: os módulos em que falta a nota 7,0. */
	public record Pendente(String conteudo, String nome, String categoria, List<Falta> faltam) {
	}

	/**
	 * nome: o que sai nos certificados (o dos já emitidos, que a pessoa pode ter corrigido; sem nenhum, o
	 * da conta). certificados: do mais recente para o mais antigo. pendentes: os concluídos sem a nota.
	 */
	public record DaPessoa(String nome, List<Certificado> certificados, List<Pendente> pendentes) {
	}

	public record Emitido(String codigo) {
	}

	/** Quem emite (os campos vazios vêm nulos): o nome, o CNPJ, a assinatura, o cargo e o id no LinkedIn. */
	public record Emissor(String nome, String cnpj, String assinatura, String cargo, String linkedin) {
	}

	/**
	 * A verificação pública: o código, o nome da pessoa, o conteúdo, a carga em minutos, as datas, o
	 * endereço da verificação, quem emite e se quem abriu é a dona do certificado (seu: a sessão do portal
	 * neste aparelho é a dela), para a página mostrar o compartilhar e o LinkedIn.
	 */
	public record Publico(String codigo, String nome, String conteudo, String conteudoNome, String categoria, List<String> mentores,
			int minutos, boolean avaliado, Instant concluidoEm, Instant emitidoEm, String endereco, Emissor emissor, boolean seu) {
	}

	/** O que o template do PDF (relatorio/certificado.html) usa, tudo já escrito como sai no papel. */
	public record NoPapel(String nome, String conteudo, String categoria, String mentores, String carga, String data,
			boolean avaliado, String codigo, String endereco, String enderecoCurto, int qrTamanho, String qrCaminho, String emissor,
			String cnpj, String assinatura, String cargo, String logo, String nomeArquivo) {
	}

	private final CertificadoPortalRepository certificados;

	private final EstadoPortalRepository estados;

	private final TentativaPortalRepository tentativas;

	private final ContaPortalRepository contas;

	private final AtividadeNoPortal atividade;

	private final CatalogoService catalogo;

	private final PortalService portal;

	private final CertificadoProperties emissor;

	private final String urlPublica;

	private final Clock clock;

	private final SecureRandom aleatorio = new SecureRandom();

	private volatile String logo;

	CertificadosDoPortal(CertificadoPortalRepository certificados, EstadoPortalRepository estados, TentativaPortalRepository tentativas,
			ContaPortalRepository contas, AtividadeNoPortal atividade, CatalogoService catalogo, PortalService portal,
			CertificadoProperties emissor, AppProperties app, Clock clock) {
		this.certificados = certificados;
		this.estados = estados;
		this.tentativas = tentativas;
		this.contas = contas;
		this.atividade = atividade;
		this.catalogo = catalogo;
		this.portal = portal;
		this.emissor = emissor;
		this.urlPublica = app.urlPublica().replaceAll("/+$", "");
		this.clock = clock;
	}

	// ------------------------------------------------------------------ a pessoa

	@Transactional(readOnly = true)
	public DaPessoa daPessoa(PortalService.Pessoa pessoa) {
		Map<String, ConteudoDoCertificado> doCatalogo = catalogo.doCertificado();
		List<CertificadoPortal> emitidos = certificados.findByContaIdOrderByConcluidoEmDescIdDesc(pessoa.contaId());
		Set<String> jaEmitidos = emitidos.stream().map(CertificadoPortal::getConteudo).collect(Collectors.toSet());
		Map<String, List<Nota>> notas = notasDa(pessoa.contaId());

		List<Certificado> lista = new ArrayList<>(emitidos.stream().map(CertificadosDoPortal::naLista).toList());
		record Concluido(Pendente pendente, long em) {
		}
		List<Concluido> concluidos = new ArrayList<>();
		progressoDa(pessoa.contaId()).forEach((slug, p) -> {
			ConteudoDoCertificado c = doCatalogo.get(slug);
			Long concluiuEm = p.dataDaConclusao();
			if (c == null || concluiuEm == null || jaEmitidos.contains(slug)) {
				return;
			}
			Avaliacao a = RegraDoCertificado.avaliar(Instant.ofEpochMilli(concluiuEm), c.avaliados(), notas.getOrDefault(slug, List.of()));
			if (a.ganhou()) {
				lista.add(new Certificado(slug, c.nome(), c.categoria(), null, a.cumpriuEm(), minutos(c.segundos()), !c.avaliados().isEmpty()));
			}
			else {
				concluidos.add(new Concluido(new Pendente(slug, c.nome(), c.categoria(), a.faltam()), concluiuEm));
			}
		});
		lista.sort(Comparator.comparing(Certificado::concluidoEm).reversed());
		List<Pendente> pendentes = concluidos.stream()
			.sorted(Comparator.comparingLong(Concluido::em).reversed())
			.map(Concluido::pendente)
			.toList();
		return new DaPessoa(nomeNosCertificados(pessoa), List.copyOf(lista), pendentes);
	}

	/** Um certificado emitido, como o perfil da comunidade mostra: o conteúdo (o endereço), o nome dele e quando saiu. */
	public record NoPerfil(String conteudo, String nome, Instant emitidoEm) {
	}

	/**
	 * Os certificados já emitidos de uma conta, do mais recente para o mais antigo. O perfil da comunidade mostra os de
	 * quem escolheu mostrar (a própria pessoa sempre vê os seus).
	 */
	@Transactional(readOnly = true)
	public List<NoPerfil> emitidosDaConta(Long contaId) {
		return certificados.findByContaIdOrderByConcluidoEmDescIdDesc(contaId)
			.stream()
			.map(c -> new NoPerfil(c.getConteudo(), c.getConteudoNome(), c.getEmitidoEm()))
			.toList();
	}

	/**
	 * Emite o certificado de um conteúdo (ou devolve o que já existe): confere a regra no servidor e
	 * guarda o retrato de hoje, com o nome que a pessoa escolheu para os certificados. Sem cumprir a
	 * regra, 409 com o que falta.
	 */
	@Transactional
	public Emitido emitir(PortalService.Pessoa pessoa, String conteudo) {
		var ja = certificados.findByContaIdAndConteudo(pessoa.contaId(), conteudo);
		if (ja.isPresent()) {
			return new Emitido(formatar(ja.get().getCodigo()));
		}
		ConteudoDoCertificado c = catalogo.doCertificado().get(conteudo);
		if (c == null) {
			throw new NaoEncontradoException("Este conteúdo não está mais no portal.");
		}
		Progresso p = progressoDa(pessoa.contaId()).get(conteudo);
		Long concluiuEm = p == null ? null : p.dataDaConclusao();
		Avaliacao a = RegraDoCertificado.avaliar(concluiuEm == null ? null : Instant.ofEpochMilli(concluiuEm), c.avaliados(),
				notasDa(pessoa.contaId()).getOrDefault(conteudo, List.of()));
		if (!a.ganhou()) {
			throw RegraNegocioException.comStatus(HttpStatus.CONFLICT, oQueFalta(a));
		}
		CertificadoPortal novo = certificados.save(new CertificadoPortal(novoCodigo(), pessoa.contaId(), conteudo,
				nomeNosCertificados(pessoa), c.nome(), c.categoria(), c.mentores(), c.segundos(), !c.avaliados().isEmpty(),
				a.cumpriuEm(), clock.instant()));
		return new Emitido(formatar(novo.getCodigo()));
	}

	/**
	 * Corrige o nome em todos os certificados da pessoa e guarda a escolha na conta: os próximos saem com
	 * ele, mesmo que ela corrija antes de abrir o primeiro.
	 */
	@Transactional
	public void corrigirNome(PortalService.Pessoa pessoa, String nome) {
		String limpo = nomeLimpo(nome);
		if (limpo.length() < 2 || limpo.length() > 120) {
			throw new RegraNegocioException("Escreva o seu nome como ele deve sair no certificado (de 2 a 120 letras).").noCampo("nome");
		}
		contas.findById(pessoa.contaId()).ifPresent(conta -> conta.escolherNomeNoCertificado(limpo));
		certificados.findByContaIdOrderByConcluidoEmDescIdDesc(pessoa.contaId()).forEach(c -> c.corrigirNome(limpo));
	}

	/** O nome que sai nos certificados: o que a pessoa escolheu ao corrigir ou, sem escolha, o da conta. */
	private String nomeNosCertificados(PortalService.Pessoa pessoa) {
		return contas.findById(pessoa.contaId())
			.map(ContaPortal::getNomeNoCertificado)
			.filter(nome -> !nome.isBlank())
			.orElseGet(() -> nomeLimpo(pessoa.nome()));
	}

	// ------------------------------------------------------------------ a verificação pública

	/** token: o do cookie do portal neste aparelho (nulo: ninguém conectado), só para saber se é a dona. */
	@Transactional
	public Publico publico(String codigo, String token) {
		CertificadoPortal c = doCodigo(codigo);
		boolean seu = token != null
				&& portal.pessoa(token).map(PortalService.Pessoa::contaId).filter(c.getContaId()::equals).isPresent();
		return new Publico(formatar(c.getCodigo()), c.getNome(), c.getConteudo(), c.getConteudoNome(), c.getCategoria(), c.getMentores(),
				minutos(c.getSegundos()), c.isAvaliado(), c.getConcluidoEm(), c.getEmitidoEm(), endereco(c.getCodigo()), emissor(), seu);
	}

	@Transactional(readOnly = true)
	public NoPapel noPapel(String codigo) {
		CertificadoPortal c = doCodigo(codigo);
		String endereco = endereco(c.getCodigo());
		QrDoCertificado.Desenho qr = QrDoCertificado.desenhar(endereco);
		Emissor e = emissor();
		return new NoPapel(c.getNome(), c.getConteudoNome(), c.getCategoria(), juntar(c.getMentores()), carga(c.getSegundos()),
				DIA.format(c.getConcluidoEm().atZone(Datas.FUSO)), c.isAvaliado(), formatar(c.getCodigo()), endereco,
				endereco.replaceFirst("^https?://", ""), qr.tamanho(), qr.caminho(), e.nome(), e.cnpj(), e.assinatura(), e.cargo(), logo(),
				nomeDoArquivo(c));
	}

	/**
	 * As tags da prévia do link da verificação (WhatsApp, LinkedIn): quem monta a prévia não roda
	 * JavaScript. Código que não existe: as tags gerais (a página diz que não achou).
	 */
	@Transactional(readOnly = true)
	public String tagsDaPagina(String codigo) {
		CertificadoPortal c;
		try {
			c = doCodigo(codigo);
		}
		catch (NaoEncontradoException e) {
			return PaginaDoLink.tags(urlPublica + "/certificado", "Certificado do Portal do Líder",
					"Confira a autenticidade de um certificado do Portal do Líder pelo código.", null, null, SITE);
		}
		String data = DIA.format(c.getConcluidoEm().atZone(Datas.FUSO));
		return PaginaDoLink.tags(endereco(c.getCodigo()), "Certificado: " + c.getConteudoNome(), c.getNome() + " concluiu "
				+ c.getConteudoNome() + " no Portal do Líder em " + data + ". Confira a autenticidade.", null, null, SITE);
	}

	// ------------------------------------------------------------------ o Desenvolvimento do painel

	/**
	 * Os conteúdos em que cada conta ativa destes e-mails ganhou o certificado (emitido ou ainda não), pela
	 * chave de {@link AtividadeNoPortal#chave}. Quem não ganhou nenhum fica de fora.
	 */
	@Transactional(readOnly = true)
	public Map<String, Set<String>> ganhosDosEmails(Collection<String> emails) {
		Set<String> chaves = emails.stream().map(AtividadeNoPortal::chave).filter(e -> !e.isEmpty()).collect(Collectors.toSet());
		if (chaves.isEmpty()) {
			return Map.of();
		}
		Map<Long, String> emailDaConta = new HashMap<>();
		contas.findByEmailIn(chaves).stream().filter(ContaPortal::isAtiva).forEach(c -> emailDaConta.put(c.getId(), c.getEmail()));
		if (emailDaConta.isEmpty()) {
			return Map.of();
		}
		Map<String, ConteudoDoCertificado> doCatalogo = catalogo.doCertificado();
		Map<Long, Map<String, List<Nota>>> notas = notasDas(emailDaConta.keySet());
		Map<String, Set<String>> ganhos = new LinkedHashMap<>();
		certificados.findByContaIdIn(emailDaConta.keySet())
			.forEach(c -> ganhos.computeIfAbsent(emailDaConta.get(c.getContaId()), k -> new LinkedHashSet<>()).add(c.getConteudo()));
		estados.findAllById(emailDaConta.keySet()).forEach(e -> atividade.ler(e.getDados()).progresso().forEach((slug, p) -> {
			ConteudoDoCertificado c = doCatalogo.get(slug);
			Long concluiuEm = p.dataDaConclusao();
			if (c != null && concluiuEm != null && RegraDoCertificado
				.avaliar(Instant.ofEpochMilli(concluiuEm), c.avaliados(), notas.getOrDefault(e.getContaId(), Map.of()).getOrDefault(slug, List.of()))
				.ganhou()) {
				ganhos.computeIfAbsent(emailDaConta.get(e.getContaId()), k -> new LinkedHashSet<>()).add(slug);
			}
		}));
		return ganhos;
	}

	// ------------------------------------------------------------------ apoio

	private Map<String, Progresso> progressoDa(Long contaId) {
		return atividade.ler(estados.findById(contaId).map(EstadoPortal::getDados).orElse(null)).progresso();
	}

	private Map<String, List<Nota>> notasDa(Long contaId) {
		return notasDas(List.of(contaId)).getOrDefault(contaId, Map.of());
	}

	/** As tentativas de cada conta, por conteúdo. */
	private Map<Long, Map<String, List<Nota>>> notasDas(Collection<Long> contaIds) {
		Map<Long, Map<String, List<Nota>>> notas = new HashMap<>();
		for (TentativaPortal t : tentativas.findByContaIdInOrderByTerminadaEmAscIdAsc(contaIds)) {
			notas.computeIfAbsent(t.getContaId(), k -> new HashMap<>())
				.computeIfAbsent(t.getConteudo(), k -> new ArrayList<>())
				.add(new Nota(t.getModulo(), t.getTerminadaEm(), t.getAcertos(), t.getTotal()));
		}
		return notas;
	}

	private CertificadoPortal doCodigo(String codigo) {
		String limpo = codigo == null ? "" : codigo.toUpperCase(Locale.ROOT).replaceAll("[^0-9A-Z]", "");
		return (limpo.length() == TAMANHO ? certificados.findByCodigo(limpo) : Optional.<CertificadoPortal>empty())
			.orElseThrow(() -> new NaoEncontradoException("Não encontramos um certificado com este código."));
	}

	private String novoCodigo() {
		for (int tentativa = 0; tentativa < 8; tentativa++) {
			StringBuilder codigo = new StringBuilder(TAMANHO);
			for (int i = 0; i < TAMANHO; i++) {
				codigo.append(ALFABETO.charAt(aleatorio.nextInt(ALFABETO.length())));
			}
			if (!certificados.existsByCodigo(codigo.toString())) {
				return codigo.toString();
			}
		}
		throw new IllegalStateException("Não deu para gerar um código de certificado livre.");
	}

	private String endereco(String codigo) {
		return urlPublica + "/certificado/" + formatar(codigo);
	}

	private Emissor emissor() {
		return new Emissor(vazioNulo(emissor.emissor()), cnpj(emissor.cnpj()), vazioNulo(emissor.assinatura()), vazioNulo(emissor.cargo()),
				vazioNulo(emissor.linkedinOrganizacao()));
	}

	/** A logo horizontal do Alê Prates, embutida no HTML do PDF (lida uma vez). */
	private String logo() {
		String lida = logo;
		if (lida == null) {
			try (InputStream in = new ClassPathResource(LOGO).getInputStream()) {
				lida = "data:image/png;base64," + Base64.getEncoder().encodeToString(in.readAllBytes());
			}
			catch (IOException e) {
				throw new UncheckedIOException(e);
			}
			logo = lida;
		}
		return lida;
	}

	private static Certificado naLista(CertificadoPortal c) {
		return new Certificado(c.getConteudo(), c.getConteudoNome(), c.getCategoria(), formatar(c.getCodigo()), c.getConcluidoEm(),
				minutos(c.getSegundos()), c.isAvaliado());
	}

	/** O que falta, para a mensagem do 409 (o portal mostra o mesmo, com o botão para a avaliação). */
	static String oQueFalta(Avaliacao a) {
		if (!a.concluiu()) {
			return "Termine as aulas deste conteúdo para ganhar o certificado.";
		}
		if (a.faltam().size() == 1) {
			Falta f = a.faltam().getFirst();
			return f.melhorEmDecimos() == null
					? "Falta a avaliação do módulo " + f.modulo() + ": o certificado pede nota 7,0."
					: "Falta a nota 7,0 na avaliação do módulo " + f.modulo() + " (a sua melhor é " + nota(f.melhorEmDecimos()) + ").";
		}
		return "Faltam as avaliações dos módulos " + juntar(a.faltam().stream().map(f -> String.valueOf(f.modulo())).toList())
				+ ": o certificado pede nota 7,0 em cada uma.";
	}

	/** "7KQ9M2XD4TBW" → "7KQ9-M2XD-4TBW". */
	static String formatar(String codigo) {
		return codigo.substring(0, 4) + "-" + codigo.substring(4, 8) + "-" + codigo.substring(8);
	}

	static int minutos(int segundos) {
		return segundos <= 0 ? 0 : Math.max(1, Math.round(segundos / 60f));
	}

	/** A carga horária como sai no papel: "47 min", "2h", "2h30" (nula: o conteúdo não tinha a duração). */
	static String carga(int segundos) {
		int m = minutos(segundos);
		if (m == 0) {
			return null;
		}
		if (m < 60) {
			return m + " min";
		}
		return m % 60 == 0 ? m / 60 + "h" : m / 60 + "h" + "%02d".formatted(m % 60);
	}

	/** "Ana", "Ana e Bia", "Ana, Bia e Caio" (nulo: ninguém). */
	static String juntar(List<String> nomes) {
		if (nomes.isEmpty()) {
			return null;
		}
		if (nomes.size() == 1) {
			return nomes.getFirst();
		}
		return String.join(", ", nomes.subList(0, nomes.size() - 1)) + " e " + nomes.getLast();
	}

	static String nomeLimpo(String nome) {
		return nome == null ? "" : nome.strip().replaceAll("\\s+", " ");
	}

	private static String nota(int decimos) {
		return decimos / 10 + "," + decimos % 10;
	}

	/** O CNPJ com a máscara (só com os 14 números; outro formato sai como veio). Vazio: nulo. */
	static String cnpj(String cnpj) {
		String valor = vazioNulo(cnpj);
		if (valor == null) {
			return null;
		}
		String n = valor.replaceAll("\\D", "");
		return n.length() == 14 ? "%s.%s.%s/%s-%s".formatted(n.substring(0, 2), n.substring(2, 5), n.substring(5, 8), n.substring(8, 12),
				n.substring(12)) : valor;
	}

	private static String vazioNulo(String valor) {
		return valor == null || valor.isBlank() ? null : valor.strip();
	}

	private static String nomeDoArquivo(CertificadoPortal c) {
		return ("Certificado - " + c.getConteudoNome() + " - " + c.getNome()).replaceAll("[\\\\/:*?\"<>|]+", " ").replaceAll("\\s+", " ").strip()
				+ ".pdf";
	}

}
