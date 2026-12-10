package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.PerguntaDoGabarito;
import tools.jackson.databind.json.JsonMapper;

/**
 * As tentativas das avaliações dos módulos: o portal manda as respostas ao terminar e aqui elas são
 * corrigidas com o gabarito do conteúdo (a nota que o gestor vê não depende do aparelho de ninguém) e
 * guardadas com o tempo, o aparelho e cada pergunta como o líder viu. Refazer é outra tentativa. O líder
 * vê só a nota final e o Portal do Gestor, só as notas ({@link #dosEmails}, {@link #noConteudo}); as
 * respostas, pergunta a pergunta, só o painel do administrador vê ({@link #doEmailNoDetalhe},
 * {@link #primeirasNoConteudo}).
 */
@Service
public class TentativasNoPortal {

	/** O tempo de uma tentativa conta até isto (a página aberta e esquecida não vira horas de prova). */
	static final int MAIOR_DURACAO = 2 * 3600;

	/** O tempo de uma pergunta conta até isto. */
	static final int MAIOR_TEMPO_POR_PERGUNTA = 30 * 60;

	/** O que o portal manda de cada pergunta: a alternativa marcada e os segundos até confirmar. */
	public record Enviada(String pergunta, String alternativa, int segundos) {
	}

	/** O resultado de uma tentativa e o número dela no módulo (1: a primeira vez). */
	public record Resultado(int acertos, int total, int numero) {
	}

	/**
	 * Uma resposta corrigida, como fica guardada: a pergunta ("p" + id), a alternativa marcada ("q" + id;
	 * nula se não respondeu ou se a alternativa não é desta pergunta), se acertou, os segundos até
	 * confirmar e a pergunta como o líder viu (o enunciado, as alternativas na ordem e a explicação), para o
	 * painel do administrador mostrar a tentativa como foi mesmo depois que o conteúdo mudar. As tentativas
	 * de antes de o servidor guardar a pergunta junto vêm sem ela (enunciado, alternativas e explicação
	 * nulos).
	 */
	public record Resposta(String pergunta, String alternativa, boolean certa, int segundos, String enunciado,
			List<AlternativaVista> alternativas, String explicacao) {
	}

	/** Uma alternativa como o líder viu: o id ("q" + id), o texto e se era a certa. */
	public record AlternativaVista(String id, String texto, boolean certa) {
	}

	/** Uma tentativa como o Portal do Gestor lê (só a nota), com o número dela no módulo (1: a primeira vez). */
	public record Tentativa(String conteudo, int modulo, int numero, Instant iniciadaEm, Instant terminadaEm, int acertos,
			int total, UsoNoPortal.Aparelho aparelho) {
	}

	/** Uma tentativa no detalhe, só para o painel do administrador: a nota e cada resposta, na ordem das perguntas. */
	public record TentativaComRespostas(Tentativa tentativa, List<Resposta> respostas) {
	}

	/** Uma tentativa lida do banco, já numerada no módulo. */
	private record Lida(Tentativa tentativa, TentativaPortal gravada) {
	}

	private final TentativaPortalRepository tentativas;

	private final ContaPortalRepository contas;

	private final CatalogoService catalogo;

	private final JsonMapper json;

	private final Clock clock;

	TentativasNoPortal(TentativaPortalRepository tentativas, ContaPortalRepository contas, CatalogoService catalogo,
			JsonMapper json, Clock clock) {
		this.tentativas = tentativas;
		this.contas = contas;
		this.catalogo = catalogo;
		this.json = json;
		this.clock = clock;
	}

	/**
	 * Corrige e guarda uma tentativa. A mesma chave de novo (o portal reenviou porque a rede caiu antes da
	 * resposta) devolve o resultado já gravado. A nota é sobre as perguntas de agora: a que ficou sem
	 * resposta (ou com uma alternativa que não é dela) conta como erro.
	 */
	@Transactional
	public Resultado registrar(Long contaId, UUID chave, String conteudo, int modulo, int duracao,
			UsoNoPortal.Aparelho aparelho, List<Enviada> respostas) {
		Optional<TentativaPortal> gravada = tentativas.findByContaIdAndChave(contaId, chave);
		if (gravada.isPresent()) {
			TentativaPortal t = gravada.get();
			return new Resultado(t.getAcertos(), t.getTotal(), numeroDe(t));
		}
		List<PerguntaDoGabarito> gabarito = catalogo.gabarito(conteudo, modulo);
		if (gabarito.isEmpty()) {
			throw new NaoEncontradoException("Esta avaliação não está mais no portal.");
		}
		Map<String, Enviada> porPergunta = new HashMap<>();
		for (Enviada r : respostas) {
			if (r != null && r.pergunta() != null) {
				porPergunta.putIfAbsent(r.pergunta(), r);
			}
		}
		List<Resposta> corrigidas = new ArrayList<>();
		int acertos = 0;
		for (PerguntaDoGabarito p : gabarito) {
			Enviada r = porPergunta.get(p.id());
			String marcada = r != null && p.tem(r.alternativa()) ? r.alternativa() : null;
			boolean certa = marcada != null && marcada.equals(p.certa());
			if (certa) {
				acertos++;
			}
			List<AlternativaVista> vistas = p.alternativas().stream().map(a -> new AlternativaVista(a.id(), a.texto(), a.certa())).toList();
			corrigidas.add(new Resposta(p.id(), marcada, certa, r == null ? 0 : Math.clamp(r.segundos(), 0, MAIOR_TEMPO_POR_PERGUNTA),
					p.enunciado(), vistas, p.explicacao()));
		}
		Instant agora = clock.instant();
		int numero = (int) tentativas.countByContaIdAndConteudoAndModulo(contaId, conteudo, modulo) + 1;
		tentativas.save(new TentativaPortal(contaId, chave, conteudo, modulo, agora.minusSeconds(Math.clamp(duracao, 0, MAIOR_DURACAO)),
				agora, acertos, gabarito.size(), aparelho == null ? UsoNoPortal.Aparelho.COMPUTADOR : aparelho,
				json.writeValueAsString(corrigidas)));
		return new Resultado(acertos, gabarito.size(), numero);
	}

	/**
	 * As tentativas das contas ativas destes e-mails, pela chave de {@link AtividadeNoPortal#chave}, da
	 * mais antiga para a mais nova, só com a nota (o que o Portal do Gestor vê). Quem não criou a conta (ou
	 * nunca fez uma avaliação) fica de fora.
	 */
	@Transactional(readOnly = true)
	public Map<String, List<Tentativa>> dosEmails(Collection<String> emails) {
		Map<String, List<Tentativa>> porEmail = new LinkedHashMap<>();
		lidas(emails).forEach((email, lista) -> porEmail.put(email, lista.stream().map(Lida::tentativa).toList()));
		return porEmail;
	}

	/**
	 * As tentativas da conta ativa deste e-mail no detalhe, só para o painel do administrador: cada uma
	 * com as respostas na ordem das perguntas, da mais antiga para a mais nova ({@link #comRespostas}).
	 */
	@Transactional(readOnly = true)
	public List<TentativaComRespostas> doEmailNoDetalhe(String email) {
		return comRespostas(lidas(List.of(email)).getOrDefault(AtividadeNoPortal.chave(email), List.of()));
	}

	/**
	 * As tentativas de um conteúdo das contas ativas destes e-mails, pela chave de
	 * {@link AtividadeNoPortal#chave}, da mais antiga para a mais nova, só com a nota (o painel de um
	 * conteúdo no Portal do Gestor). Quem não fez nenhuma avaliação do conteúdo fica de fora.
	 */
	@Transactional(readOnly = true)
	public Map<String, List<Tentativa>> noConteudo(Collection<String> emails, String conteudo) {
		Map<String, List<Tentativa>> porEmail = new LinkedHashMap<>();
		lidas(emails).forEach((email, lista) -> {
			List<Tentativa> doConteudo = lista.stream().map(Lida::tentativa).filter(t -> t.conteudo().equals(conteudo)).toList();
			if (!doConteudo.isEmpty()) {
				porEmail.put(email, doConteudo);
			}
		});
		return porEmail;
	}

	/**
	 * A primeira tentativa de cada módulo de um conteúdo, com as respostas, das contas ativas destes
	 * e-mails (pela chave de {@link AtividadeNoPortal#chave}): a que mede o que o conteúdo ensinou, antes de
	 * refazer. Só para o painel do administrador; quem não fez nenhuma fica de fora.
	 */
	@Transactional(readOnly = true)
	public Map<String, List<TentativaComRespostas>> primeirasNoConteudo(Collection<String> emails, String conteudo) {
		Map<String, List<TentativaComRespostas>> porEmail = new LinkedHashMap<>();
		lidas(emails).forEach((email, lista) -> {
			List<Lida> primeiras = lista.stream().filter(l -> l.tentativa().conteudo().equals(conteudo) && l.tentativa().numero() == 1).toList();
			if (!primeiras.isEmpty()) {
				porEmail.put(email, comRespostas(primeiras));
			}
		});
		return porEmail;
	}

	/**
	 * As tentativas com as respostas na ordem das perguntas. As de antes de o servidor guardar a pergunta
	 * junto ganham o texto de hoje do conteúdo, sem mudar a correção daquela hora (a pergunta que saiu do
	 * conteúdo fica sem texto).
	 */
	private List<TentativaComRespostas> comRespostas(List<Lida> lista) {
		List<TentativaComRespostas> detalhe = new ArrayList<>();
		Map<String, PerguntaDoGabarito> deHoje = null;
		for (Lida l : lista) {
			List<Resposta> respostas = List.of(json.readValue(l.gravada().getRespostas(), Resposta[].class));
			if (respostas.stream().anyMatch(r -> r.enunciado() == null)) {
				if (deHoje == null) {
					deHoje = catalogo.perguntasDos(lista.stream().map(x -> x.tentativa().conteudo()).collect(Collectors.toSet()));
				}
				Map<String, PerguntaDoGabarito> perguntas = deHoje;
				respostas = respostas.stream().map(r -> comOTextoDeHoje(r, perguntas.get(r.pergunta()))).toList();
			}
			detalhe.add(new TentativaComRespostas(l.tentativa(), respostas));
		}
		return detalhe;
	}

	/**
	 * Uma resposta de antes de o servidor guardar a pergunta, com o texto de hoje. A correção daquela hora
	 * vale: se acertou, a certa é a marcada; se errou, é a certa de hoje (a menos que seja a marcada, e
	 * então não se sabe mais qual era). A pergunta que saiu do conteúdo continua sem texto.
	 */
	private static Resposta comOTextoDeHoje(Resposta r, PerguntaDoGabarito hoje) {
		if (r.enunciado() != null || hoje == null) {
			return r;
		}
		List<AlternativaVista> vistas = hoje.alternativas().stream()
			.map(a -> new AlternativaVista(a.id(), a.texto(), r.certa() ? a.id().equals(r.alternativa()) : a.certa() && !a.id().equals(r.alternativa())))
			.toList();
		return new Resposta(r.pergunta(), r.alternativa(), r.certa(), r.segundos(), hoje.enunciado(), vistas, hoje.explicacao());
	}

	/**
	 * As tentativas das contas ativas destes e-mails, pela chave de {@link AtividadeNoPortal#chave}, da
	 * mais antiga para a mais nova, numeradas módulo a módulo.
	 */
	private Map<String, List<Lida>> lidas(Collection<String> emails) {
		Set<String> chaves = emails.stream().map(AtividadeNoPortal::chave).filter(e -> !e.isEmpty())
			.collect(Collectors.toSet());
		if (chaves.isEmpty()) {
			return Map.of();
		}
		Map<Long, String> emailDaConta = new HashMap<>();
		contas.findByEmailIn(chaves).stream().filter(ContaPortal::isAtiva).forEach(c -> emailDaConta.put(c.getId(), c.getEmail()));
		if (emailDaConta.isEmpty()) {
			return Map.of();
		}
		Map<String, List<Lida>> porEmail = new LinkedHashMap<>();
		Map<String, Integer> vezes = new HashMap<>();
		for (TentativaPortal t : tentativas.findByContaIdInOrderByTerminadaEmAscIdAsc(emailDaConta.keySet())) {
			int numero = vezes.merge(t.getContaId() + ":" + t.getConteudo() + ":" + t.getModulo(), 1, Integer::sum);
			porEmail.computeIfAbsent(emailDaConta.get(t.getContaId()), e -> new ArrayList<>())
				.add(new Lida(new Tentativa(t.getConteudo(), t.getModulo(), numero, t.getIniciadaEm(), t.getTerminadaEm(), t.getAcertos(),
						t.getTotal(), t.getAparelho()), t));
		}
		return porEmail;
	}

	/** O número de uma tentativa já gravada (as do mesmo módulo até ela, na ordem em que terminaram). */
	private int numeroDe(TentativaPortal t) {
		return (int) tentativas.findByContaIdInOrderByTerminadaEmAscIdAsc(List.of(t.getContaId())).stream()
			.filter(x -> x.getConteudo().equals(t.getConteudo()) && x.getModulo() == t.getModulo())
			.takeWhile(x -> !x.getId().equals(t.getId()))
			.count() + 1;
	}

}
