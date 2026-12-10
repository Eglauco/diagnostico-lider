package br.com.diagnosticolider.rh;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.convite.ParticipacaoService.Respondeu;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TituloDoPortal;
import br.com.diagnosticolider.conteudos.TemaAdminService;
import br.com.diagnosticolider.portal.AtividadeNoPortal;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.portal.IndicacoesDoPortal;
import br.com.diagnosticolider.portal.IndicacoesDoPortal.Indicada;
import br.com.diagnosticolider.portal.TentativasNoPortal;
import br.com.diagnosticolider.portal.TentativasNoPortal.AlternativaVista;
import br.com.diagnosticolider.portal.TentativasNoPortal.Resposta;
import br.com.diagnosticolider.portal.TentativasNoPortal.Tentativa;
import br.com.diagnosticolider.portal.TentativasNoPortal.TentativaComRespostas;
import br.com.diagnosticolider.portal.UsoNoPortal;
import br.com.diagnosticolider.portal.UsoNoPortal.UsoDaConta;
import br.com.diagnosticolider.portal.UsoNoPortal.UsoNoConteudo;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.AlternativaDaPergunta;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.AvaliacoesDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.AvaliacoesNoDetalhe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.Conta;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.ConteudoNaEquipe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.Dimensao;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.HistoricoDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.Indicacao;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.LiderNoConteudo;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.PerguntaDoConteudo;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.RespostaNaPrimeira;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.RespostaNoDetalhe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.TentativaDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.TentativaNoDetalhe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.UsoDaEmpresa;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.UsoDoLider;

/**
 * O uso de verdade do Portal do Líder para a aba Desenvolvimento: cada líder que respondeu o
 * diagnóstico da empresa, com a conta do portal (a do e-mail de quem respondeu), as horas assistidas
 * e as visitas dos últimos {@value #DIAS} dias, onde parou em cada conteúdo e as indicações do gestor.
 * A mesma resposta serve o Portal do Gestor e o painel; as contas da aba (período, situação,
 * horários) ficam no front, que já tem o filtro de período e de cargo. O histórico mais longo (até 3
 * anos) e as tentativas das avaliações dos módulos vêm líder a líder, quando o painel de um líder pede
 * ({@link #historico}; {@link #avaliacoes}, só as notas, para o Portal do Gestor, e
 * {@link #avaliacoesNoDetalhe}, com as respostas, para o painel do administrador). O painel de um conteúdo
 * pede o dele, com o tempo de cada aula e as avaliações da equipe ({@link #doConteudo}).
 */
@Service
class UsoDosLideres {

	/** Hoje e os 90 dias antes: o maior período da aba (90 dias) e as 12 semanas dos gráficos. */
	static final int DIAS = 91;

	/** O histórico de um líder vai até 3 anos atrás (os meses, os semestres e os anos do painel dele). */
	static final int DIAS_DO_HISTORICO = 1_096;

	private final ParticipacaoService participacao;

	private final UsoNoPortal uso;

	private final IndicacoesDoPortal indicacoes;

	private final CatalogoService catalogo;

	private final TemaAdminService temas;

	private final TentativasNoPortal tentativas;

	private final CertificadosDoPortal certificados;

	private final Clock clock;

	UsoDosLideres(ParticipacaoService participacao, UsoNoPortal uso, IndicacoesDoPortal indicacoes, CatalogoService catalogo,
			TemaAdminService temas, TentativasNoPortal tentativas, CertificadosDoPortal certificados, Clock clock) {
		this.participacao = participacao;
		this.uso = uso;
		this.indicacoes = indicacoes;
		this.catalogo = catalogo;
		this.temas = temas;
		this.tentativas = tentativas;
		this.certificados = certificados;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	UsoDaEmpresa daEmpresa(Long empresaId) {
		LocalDate hoje = hoje();
		Instant desde = inicioDoDia(hoje, DIAS);
		List<Respondeu> lideres = participacao.responderam(empresaId);
		Map<String, UsoDaConta> usos = uso.dosEmails(lideres.stream().map(Respondeu::email).toList(), desde);
		Map<String, Set<String>> ganhos = certificados.ganhosDosEmails(lideres.stream().map(Respondeu::email).toList());
		Map<String, List<Indicacao>> indicadas = indicacoes.daEmpresa(empresaId).stream()
			.sorted(Comparator.comparing(Indicada::em).reversed())
			.collect(Collectors.groupingBy(Indicada::email, LinkedHashMap::new,
					Collectors.mapping(i -> new Indicacao(i.conteudo(), i.em()), Collectors.toList())));

		Map<String, Integer> indices = new LinkedHashMap<>();
		List<UsoDoLider> lista = new ArrayList<>();
		for (Respondeu l : lideres) {
			String chave = AtividadeNoPortal.chave(l.email());
			List<Indicacao> doLider = indicadas.getOrDefault(chave, List.of());
			UsoDaConta u = usos.get(chave);
			if (u == null) {
				lista.add(new UsoDoLider(l.id(), null, List.of(), List.of(), 0, Map.of(), Map.of(), doLider, List.of()));
				continue;
			}
			List<int[]> horas = horas(u, hoje, DIAS, indices);
			List<int[]> visitas = new ArrayList<>();
			for (UsoNoPortal.Visita v : u.visitas()) {
				int dias = diasAtras(v.inicio(), hoje);
				if (dias >= 0 && dias < DIAS) {
					visitas.add(new int[] { dias, duracao(v) });
				}
			}
			visitas.sort(Comparator.comparingInt(v -> -v[0]));
			lista.add(new UsoDoLider(l.id(), new Conta(u.contaDesde(), u.ultimoAcesso()), horas, visitas, u.segundosNoTotal(),
					u.estado().progresso(), u.estado().avaliacoes(), doLider, List.copyOf(ganhos.getOrDefault(chave, Set.of()))));
		}
		List<Dimensao> dimensoes = temas.dimensoes().stream().map(d -> new Dimensao(d.codigo(), d.nome())).toList();
		return new UsoDaEmpresa(hoje, List.copyOf(indices.keySet()), lista, catalogo.catalogo(), dimensoes);
	}

	/**
	 * O histórico de um líder da empresa (o id da participação), para o uso por mês, semestre e ano: as
	 * horas e as visitas desde que criou o acesso ao portal, até {@value #DIAS_DO_HISTORICO} dias atrás.
	 * Só de quem respondeu o diagnóstico da empresa; quem não criou o acesso vem sem uso.
	 */
	@Transactional(readOnly = true)
	HistoricoDoLider historico(Long empresaId, Long liderId) {
		String email = emailDoLider(empresaId, liderId);
		LocalDate hoje = hoje();
		UsoDaConta u = uso.dosEmails(List.of(email), inicioDoDia(hoje, DIAS_DO_HISTORICO)).get(AtividadeNoPortal.chave(email));
		if (u == null) {
			return new HistoricoDoLider(hoje, null, List.of(), List.of(), List.of());
		}
		Map<String, Integer> indices = new LinkedHashMap<>();
		List<int[]> horas = horas(u, hoje, DIAS_DO_HISTORICO, indices);
		List<int[]> visitas = new ArrayList<>();
		for (UsoNoPortal.Visita v : u.visitas()) {
			int dias = diasAtras(v.inicio(), hoje);
			if (dias >= 0 && dias < DIAS_DO_HISTORICO) {
				visitas.add(new int[] { dias, v.inicio().atZone(Datas.FUSO).getHour(), duracao(v), Math.max(0, v.segundos()),
						v.aparelho() == UsoNoPortal.Aparelho.CELULAR ? 1 : 0 });
			}
		}
		visitas.sort(Comparator.<int[]>comparingInt(v -> -v[0]).thenComparingInt(v -> v[1]));
		return new HistoricoDoLider(hoje, u.contaDesde(), List.copyOf(indices.keySet()), horas, visitas);
	}

	/**
	 * As avaliações dos módulos de um líder da empresa (o id da participação), para a aba Avaliações do
	 * Portal do Gestor: todas as tentativas, da mais antiga para a mais nova, só com a nota, o tempo e o
	 * aparelho (as respostas ficam de fora). Só de quem respondeu o diagnóstico da empresa; quem não criou
	 * o acesso (ou não fez nenhuma) vem sem tentativas.
	 */
	@Transactional(readOnly = true)
	AvaliacoesDoLider avaliacoes(Long empresaId, Long liderId) {
		String email = emailDoLider(empresaId, liderId);
		List<TentativaDoLider> doLider = tentativas.dosEmails(List.of(email))
			.getOrDefault(AtividadeNoPortal.chave(email), List.of())
			.stream()
			.map(UsoDosLideres::soANota)
			.toList();
		return new AvaliacoesDoLider(hoje(), doLider);
	}

	private static TentativaDoLider soANota(Tentativa t) {
		return new TentativaDoLider(t.conteudo(), t.modulo(), t.numero(), t.iniciadaEm(), t.terminadaEm(), t.acertos(), t.total(),
				t.aparelho().name());
	}

	/**
	 * Um conteúdo na equipe, para o painel do conteúdo da aba: de cada líder que respondeu o diagnóstico da
	 * empresa e assistiu ao conteúdo ou fez uma avaliação dele, quando começou, a última vez, o tempo no
	 * total e em cada aula (desde sempre) e as tentativas das avaliações dos módulos, só com a nota. Com
	 * {@code comRespostas} (só o painel do administrador), também as respostas da primeira tentativa de cada
	 * módulo e as perguntas como os líderes viram por último, na ordem de hoje do conteúdo.
	 */
	@Transactional(readOnly = true)
	ConteudoNaEquipe doConteudo(Long empresaId, String conteudo, boolean comRespostas) {
		List<Respondeu> lideres = participacao.responderam(empresaId);
		List<String> emails = lideres.stream().map(Respondeu::email).toList();
		Map<String, UsoNoConteudo> usos = uso.noConteudo(emails, conteudo);
		Map<String, List<Tentativa>> notas = tentativas.noConteudo(emails, conteudo);
		Map<String, List<TentativaComRespostas>> primeiras = comRespostas ? tentativas.primeirasNoConteudo(emails, conteudo) : Map.of();
		// A pergunta como foi vista na tentativa mais recente (o texto pode ter mudado no painel).
		Map<String, Instant> vistaEm = new HashMap<>();
		Map<String, PerguntaDoConteudo> perguntas = new LinkedHashMap<>();
		List<LiderNoConteudo> lista = new ArrayList<>();
		for (Respondeu l : lideres) {
			String chave = AtividadeNoPortal.chave(l.email());
			UsoNoConteudo u = usos.get(chave);
			List<Tentativa> feitas = notas.getOrDefault(chave, List.of());
			if (u == null && feitas.isEmpty()) {
				continue;
			}
			List<RespostaNaPrimeira> respostas = null;
			if (comRespostas) {
				respostas = new ArrayList<>();
				for (TentativaComRespostas t : primeiras.getOrDefault(chave, List.of())) {
					int modulo = t.tentativa().modulo();
					for (Resposta r : t.respostas()) {
						respostas.add(new RespostaNaPrimeira(modulo, r.pergunta(), r.alternativa(), r.certa(), r.segundos()));
						String id = modulo + ":" + r.pergunta();
						Instant quando = t.tentativa().terminadaEm();
						if (r.enunciado() != null && (!vistaEm.containsKey(id) || vistaEm.get(id).isBefore(quando))) {
							vistaEm.put(id, quando);
							List<AlternativaVista> vistas = r.alternativas() == null ? List.of() : r.alternativas();
							perguntas.put(id, new PerguntaDoConteudo(modulo, r.pergunta(), r.enunciado(),
									vistas.stream().map(a -> new AlternativaDaPergunta(a.id(), a.texto(), a.certa())).toList(),
									r.explicacao() == null || r.explicacao().isBlank() ? null : r.explicacao()));
						}
					}
				}
			}
			lista.add(new LiderNoConteudo(l.id(), u == null ? null : u.comecou(), u == null ? null : u.ultimaVez(),
					u == null ? 0 : u.segundos(), u == null ? Map.of() : u.aulas(), feitas.stream().map(UsoDosLideres::soANota).toList(),
					respostas == null ? null : List.copyOf(respostas)));
		}
		return new ConteudoNaEquipe(hoje(), lista, comRespostas ? naOrdemDeHoje(conteudo, perguntas.values()) : null);
	}

	/** As perguntas por módulo, na ordem de hoje do conteúdo; as que saíram dele vão para o fim do módulo. */
	private List<PerguntaDoConteudo> naOrdemDeHoje(String conteudo, Collection<PerguntaDoConteudo> perguntas) {
		Map<Integer, List<String>> ordem = new HashMap<>();
		for (PerguntaDoConteudo p : perguntas) {
			ordem.computeIfAbsent(p.modulo(), m -> catalogo.gabarito(conteudo, m).stream().map(g -> g.id()).toList());
		}
		Comparator<PerguntaDoConteudo> naOrdem = Comparator.<PerguntaDoConteudo>comparingInt(PerguntaDoConteudo::modulo)
			.thenComparingInt(p -> {
				int i = ordem.get(p.modulo()).indexOf(p.id());
				return i < 0 ? Integer.MAX_VALUE : i;
			});
		return perguntas.stream().sorted(naOrdem).toList();
	}

	/**
	 * As avaliações dos módulos de um líder no detalhe, só para o painel do administrador: as mesmas
	 * tentativas de {@link #avaliacoes}, cada uma com as respostas, pergunta a pergunta, como o líder viu
	 * (o enunciado, as alternativas, a marcada, a certa, o tempo e a explicação).
	 */
	@Transactional(readOnly = true)
	AvaliacoesNoDetalhe avaliacoesNoDetalhe(Long empresaId, Long liderId) {
		List<TentativaNoDetalhe> doLider = tentativas.doEmailNoDetalhe(emailDoLider(empresaId, liderId)).stream()
			.map(UsoDosLideres::noDetalhe)
			.toList();
		return new AvaliacoesNoDetalhe(hoje(), doLider);
	}

	private static TentativaNoDetalhe noDetalhe(TentativaComRespostas c) {
		Tentativa t = c.tentativa();
		return new TentativaNoDetalhe(t.conteudo(), t.modulo(), t.numero(), t.iniciadaEm(), t.terminadaEm(), t.acertos(), t.total(),
				t.aparelho().name(), c.respostas().stream().map(UsoDosLideres::respostaNoDetalhe).toList());
	}

	/** A resposta guardada no formato do painel: as alternativas só com o texto e a marcada e a certa pela posição. */
	private static RespostaNoDetalhe respostaNoDetalhe(Resposta r) {
		List<AlternativaVista> alternativas = r.alternativas() == null ? List.of() : r.alternativas();
		Integer marcada = null;
		Integer certa = null;
		for (int i = 0; i < alternativas.size(); i++) {
			AlternativaVista a = alternativas.get(i);
			if (marcada == null && a.id() != null && a.id().equals(r.alternativa())) {
				marcada = i;
			}
			if (certa == null && a.certa()) {
				certa = i;
			}
		}
		String explicacao = r.explicacao() == null || r.explicacao().isBlank() ? null : r.explicacao();
		return new RespostaNoDetalhe(r.pergunta(), r.enunciado(), alternativas.stream().map(AlternativaVista::texto).toList(), marcada,
				certa, r.alternativa() != null, r.certa(), r.segundos(), explicacao);
	}

	/** O e-mail de um líder da empresa (o id da participação); só de quem respondeu o diagnóstico. */
	private String emailDoLider(Long empresaId, Long liderId) {
		String email = emailsDosLideres(empresaId).get(liderId);
		if (email == null) {
			throw new NaoEncontradoException("Líder não encontrado.");
		}
		return email;
	}

	/**
	 * As horas assistidas dos últimos {@code dias} dias: [dias atrás, hora em Brasília, segundos, 1 no
	 * celular ou 0 no computador, índice do conteúdo], do dia mais antigo para o mais novo. O índice de
	 * cada conteúdo entra em {@code indices} na ordem em que aparece.
	 */
	private static List<int[]> horas(UsoDaConta u, LocalDate hoje, int dias, Map<String, Integer> indices) {
		List<int[]> horas = new ArrayList<>();
		for (UsoNoPortal.Hora h : u.horas()) {
			ZonedDateTime quando = h.hora().atZone(Datas.FUSO);
			int atras = (int) ChronoUnit.DAYS.between(quando.toLocalDate(), hoje);
			if (atras >= 0 && atras < dias && h.segundos() > 0) {
				int conteudo = indices.computeIfAbsent(h.conteudo(), c -> indices.size());
				horas.add(new int[] { atras, quando.getHour(), h.segundos(), h.aparelho() == UsoNoPortal.Aparelho.CELULAR ? 1 : 0, conteudo });
			}
		}
		horas.sort(Comparator.<int[]>comparingInt(h -> -h[0]).thenComparingInt(h -> h[1]));
		return horas;
	}

	private LocalDate hoje() {
		return clock.instant().atZone(Datas.FUSO).toLocalDate();
	}

	/** O começo (meia-noite em Brasília) do dia mais antigo de um período de {@code dias} dias que termina hoje. */
	private static Instant inicioDoDia(LocalDate hoje, int dias) {
		return hoje.minusDays(dias - 1L).atStartOfDay(Datas.FUSO).toInstant();
	}

	private static int diasAtras(Instant instante, LocalDate hoje) {
		return (int) ChronoUnit.DAYS.between(instante.atZone(Datas.FUSO).toLocalDate(), hoje);
	}

	/** A duração da visita, em segundos (nunca negativa). */
	private static int duracao(UsoNoPortal.Visita v) {
		return Math.clamp(Duration.between(v.inicio(), v.fim()).toSeconds(), 0, Integer.MAX_VALUE);
	}

	/**
	 * Indica o conteúdo aos líderes da empresa (só a quem respondeu o diagnóstico; o conteúdo precisa estar
	 * no portal). Indicar de novo traz a indicação para a frente.
	 */
	@Transactional
	void indicar(Long empresaId, Collection<Long> ids, String conteudo, String por) {
		Set<String> noPortal = catalogo.catalogo().titulos().stream().map(TituloDoPortal::id).collect(Collectors.toSet());
		if (!noPortal.contains(conteudo)) {
			throw new NaoEncontradoException("Este conteúdo não está no portal.");
		}
		Map<Long, String> emails = emailsDosLideres(empresaId);
		List<String> escolhidos = ids.stream().distinct().map(emails::get).toList();
		if (escolhidos.contains(null)) {
			throw RegraNegocioException.conflito("Só dá para indicar a quem já respondeu o diagnóstico.");
		}
		indicacoes.indicar(empresaId, escolhidos, conteudo, por);
	}

	@Transactional
	void tirar(Long empresaId, Long lider, String conteudo) {
		String email = emailDoLider(empresaId, lider);
		indicacoes.tirar(empresaId, email, conteudo);
	}

	private Map<Long, String> emailsDosLideres(Long empresaId) {
		Map<Long, String> emails = new LinkedHashMap<>();
		participacao.responderam(empresaId).forEach(l -> emails.put(l.id(), l.email()));
		return emails;
	}

}
