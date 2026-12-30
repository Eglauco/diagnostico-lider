package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.portal.UsoNoPortal.UsoDaConta;

/**
 * A Minha jornada do Portal do Líder: o que a própria pessoa fez no portal, para ela ver o mesmo que a
 * empresa vê (e um pouco mais). As horas assistidas e as visitas (até {@value #DIAS} dias, no formato do
 * histórico do painel de cada líder), as notas das avaliações dos módulos (só as notas, nunca as
 * respostas), os diagnósticos individuais concluídos (o mais recente com as dimensões, para a curva, e os de
 * antes para a evolução; o da empresa não entra no portal desde 20/12/2026) e as indicações com a data. Só da conta
 * conectada: a rota não recebe id de ninguém. Com o diagnóstico individual desligado (DiagnosticoIndividual), a jornada vai sem ele, e o
 * site e o app escondem a curva sozinhos.
 */
@Service
public class JornadaDoLider {

	/** Até 3 anos, contando hoje (como o histórico do painel de cada líder). */
	static final int DIAS = 1_096;

	/** Uma tentativa conta no máximo isto de tempo de estudo: a avaliação esquecida aberta não vira uma hora. */
	static final int MAXIMO_DA_TENTATIVA = 1_800;

	/**
	 * hoje: a data de hoje em Brasília (os "dias atrás" contam a partir dela). desde: quando a conta foi
	 * criada. conteudos: os endereços (slugs) das horas, na posição do índice delas. horas: [dias atrás,
	 * hora em Brasília, segundos assistidos, 1 no celular ou 0 no computador, índice do conteúdo].
	 * visitas: [dias atrás, hora em que começou, duração em segundos, segundos assistidos nela, 1 no
	 * celular ou 0 no computador]. notas: as tentativas das avaliações, da mais antiga para a mais nova.
	 * diagnostico: o individual mais recente (nulo: não fez, ou ele está desligado). medidas: os diagnósticos individuais, do mais
	 * antigo para o mais novo.
	 */
	record Jornada(LocalDate hoje, Instant desde, List<String> conteudos, List<int[]> horas, List<int[]> visitas,
			List<Nota> notas, DiagnosticoDaJornada diagnostico, List<Medida> medidas, List<Indicacao> indicacoes) {
	}

	/** Uma tentativa: o conteúdo (slug), o módulo, o número dela no módulo, quando terminou, a nota e o tempo (s). */
	record Nota(String conteudo, int modulo, int numero, Instant em, int acertos, int total, int segundos) {
	}

	/**
	 * O diagnóstico mais recente: a pontuação (o índice de movimento, de 0 a 100), a faixa com o começo e o
	 * fim dela, e as dimensões na ordem do questionário. id: o do resultado (/resultado/{id}), o mesmo do
	 * e-mail que a pessoa recebeu.
	 */
	record DiagnosticoDaJornada(UUID id, Instant concluidoEm, int pontuacao, String faixa, String faixaTitulo,
			String faixaResumo, int faixaMinima, int faixaMaxima, List<Dimensao> dimensoes) {
	}

	record Dimensao(String codigo, String nome, String descricao, int pontuacao) {
	}

	/** Um diagnóstico concluído, para a evolução: quando, a pontuação e a faixa. */
	record Medida(Instant em, int pontuacao, String faixa) {
	}

	/** Um conteúdo que o gestor indicou e quando (a indicação mais recente). */
	record Indicacao(String conteudo, Instant em) {
	}

	private final UsoNoPortal uso;

	private final TentativasNoPortal tentativas;

	private final IndicacoesDoPortal indicacoes;

	private final DiagnosticoRepository diagnosticos;

	private final DiagnosticoIndividual individual;

	private final Clock clock;

	JornadaDoLider(UsoNoPortal uso, TentativasNoPortal tentativas, IndicacoesDoPortal indicacoes,
			DiagnosticoRepository diagnosticos, DiagnosticoIndividual individual, Clock clock) {
		this.uso = uso;
		this.tentativas = tentativas;
		this.indicacoes = indicacoes;
		this.diagnosticos = diagnosticos;
		this.individual = individual;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public Jornada daPessoa(PortalService.Pessoa pessoa) {
		return doEmail(pessoa.email());
	}

	/** A jornada da conta deste e-mail, para o que roda sem ninguém conectado (os pontos do ranking). */
	@Transactional(readOnly = true)
	public Jornada doEmail(String email) {
		String chave = AtividadeNoPortal.chave(email);
		LocalDate hoje = clock.instant().atZone(Datas.FUSO).toLocalDate();
		Instant inicio = hoje.minusDays(DIAS - 1L).atStartOfDay(Datas.FUSO).toInstant();

		UsoDaConta u = uso.dosEmails(List.of(email), inicio).get(chave);
		Map<String, Integer> indices = new LinkedHashMap<>();
		List<int[]> horas = u == null ? List.of() : horas(u, hoje, indices);
		List<int[]> visitas = u == null ? List.of() : visitas(u, hoje);

		List<Nota> notas = tentativas.dosEmails(List.of(email))
			.getOrDefault(chave, List.of())
			.stream()
			.map(t -> new Nota(t.conteudo(), t.modulo(), t.numero(), t.terminadaEm(), t.acertos(), t.total(),
					(int) Math.clamp(Duration.between(t.iniciadaEm(), t.terminadaEm()).toSeconds(), 0, MAXIMO_DA_TENTATIVA)))
			.toList();

		List<Diagnostico> feitos = !individual.ligado() ? List.of()
				: diagnosticos.concluidosDoEmail(email).stream().filter(d -> d.getEmpresa() == null).toList();
		List<Diagnostico> valem = feitos.stream().filter(d -> d.getSubstituidoPor() == null).toList();
		Diagnostico ultimo = valem.isEmpty() ? (feitos.isEmpty() ? null : feitos.getFirst()) : valem.getFirst();
		List<Medida> medidas = valem.stream()
			.filter(d -> d.getPontuacao() != null && d.getFaixa() != null && d.getConcluidoEm() != null)
			.sorted(Comparator.comparing(Diagnostico::getConcluidoEm))
			.map(d -> new Medida(d.getConcluidoEm(), d.getPontuacao(), d.getFaixa().getCodigo()))
			.toList();

		List<Indicacao> indicadas = indicacoes.doEmail(email).stream().map(i -> new Indicacao(i.conteudo(), i.em())).toList();
		return new Jornada(hoje, u == null ? null : u.contaDesde(), List.copyOf(indices.keySet()), horas, visitas, notas,
				diagnosticoDe(ultimo), medidas, indicadas);
	}

	private static DiagnosticoDaJornada diagnosticoDe(Diagnostico d) {
		if (d == null || d.getFaixa() == null || d.getPontuacao() == null) {
			return null;
		}
		var f = d.getFaixa();
		List<Dimensao> dimensoes = d.dimensoesOrdenadas()
			.stream()
			.map(dd -> new Dimensao(dd.getDimensao().getCodigo(), dd.getDimensao().getNome(), dd.getDimensao().getDescricao(),
					dd.getPontuacao()))
			.toList();
		return new DiagnosticoDaJornada(d.getId(), d.getConcluidoEm(), d.getPontuacao(), f.getCodigo(), f.getTitulo(),
				f.getResumo(), f.getPontuacaoMinima(), f.getPontuacaoMaxima(), dimensoes);
	}

	/** As horas assistidas, do dia mais antigo para o mais novo (o mesmo formato do histórico do painel). */
	private static List<int[]> horas(UsoDaConta u, LocalDate hoje, Map<String, Integer> indices) {
		List<int[]> horas = new ArrayList<>();
		for (UsoNoPortal.Hora h : u.horas()) {
			ZonedDateTime quando = h.hora().atZone(Datas.FUSO);
			int atras = (int) ChronoUnit.DAYS.between(quando.toLocalDate(), hoje);
			if (atras >= 0 && atras < DIAS && h.segundos() > 0) {
				int conteudo = indices.computeIfAbsent(h.conteudo(), c -> indices.size());
				horas.add(new int[] { atras, quando.getHour(), h.segundos(), h.aparelho() == UsoNoPortal.Aparelho.CELULAR ? 1 : 0,
						conteudo });
			}
		}
		horas.sort(Comparator.<int[]>comparingInt(h -> -h[0]).thenComparingInt(h -> h[1]));
		return horas;
	}

	private static List<int[]> visitas(UsoDaConta u, LocalDate hoje) {
		List<int[]> visitas = new ArrayList<>();
		for (UsoNoPortal.Visita v : u.visitas()) {
			ZonedDateTime inicio = v.inicio().atZone(Datas.FUSO);
			int atras = (int) ChronoUnit.DAYS.between(inicio.toLocalDate(), hoje);
			if (atras >= 0 && atras < DIAS) {
				int duracao = (int) Math.clamp(Duration.between(v.inicio(), v.fim()).toSeconds(), 0, Integer.MAX_VALUE);
				visitas.add(new int[] { atras, inicio.getHour(), duracao, Math.max(0, v.segundos()),
						v.aparelho() == UsoNoPortal.Aparelho.CELULAR ? 1 : 0 });
			}
		}
		visitas.sort(Comparator.<int[]>comparingInt(v -> -v[0]).thenComparingInt(v -> v[1]));
		return visitas;
	}

}
