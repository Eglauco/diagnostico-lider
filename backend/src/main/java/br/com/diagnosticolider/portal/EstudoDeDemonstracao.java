package br.com.diagnosticolider.portal;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.Estudo;

/**
 * O estudo de uma conta de demonstração, sem banco: o que ela concluiu, onde parou nos outros conteúdos, em que dias e horas estudou e as
 * avaliações que fez. As datas andam para trás a partir de agora, e a parte mais nova cai no mês corrente, para a conta ter pontos no
 * ranking do mês. Vale para qualquer catálogo: com poucos conteúdos no ar, ela só tem menos coisa.
 */
final class EstudoDeDemonstracao {

	/** Há quantos dias a conta começou. */
	static final int DIAS = 40;

	/** O estudo mais novo cabe nestes dias (e no mês corrente). */
	private static final int DIAS_RECENTES = 12;

	/** Quanto cabe numa sessão de estudo, em segundos. */
	private static final int SESSAO = 40 * 60;

	/** Quanto dura uma avaliação. */
	private static final Duration PROVA = Duration.ofSeconds(210);

	private static final Duration ENTRE_SESSOES = Duration.ofMinutes(20);

	/** Quanto a pessoa viu da aula em que parou, num conteúdo de várias aulas. */
	private static final double PARTE_DA_AULA = 0.45;

	/** Uma aula do catálogo: o id que o portal usa ("a" + id), a duração e o número do módulo. */
	record Aula(String id, int segundos, int modulo) {
	}

	/** Um conteúdo no ar, com as aulas em ordem e os módulos que têm avaliação. */
	record Conteudo(String slug, List<Aula> aulas, Set<Integer> avaliados) {
	}

	record Uso(Instant hora, String conteudo, String aula, UsoNoPortal.Aparelho aparelho, int segundos) {
	}

	record Visita(Instant inicio, Instant fim, UsoNoPortal.Aparelho aparelho, int segundos) {
	}

	record Prova(String conteudo, int modulo, Instant inicio, Instant fim, boolean passou, UsoNoPortal.Aparelho aparelho) {
	}

	/** Onde a pessoa parou num conteúdo e as aulas que já viu. concluidoEm: nulo se ela ainda não terminou. */
	record Parou(String aula, int segundos, int duracao, Instant quando, Instant concluidoEm, List<String> vistas) {
	}

	record Feito(List<Uso> usos, List<Visita> visitas, List<Prova> provas, Map<String, Parou> progresso) {
	}

	/** Uma aula a assistir: até quando (em segundos dela) e se fecha um módulo com avaliação. */
	private record Assistir(Conteudo conteudo, Aula aula, int ate, boolean prova) {

		int segundos() {
			return ate + (prova ? (int) PROVA.toSeconds() : 0);
		}
	}

	private EstudoDeDemonstracao() {
	}

	/**
	 * Monta o estudo. vez: o lugar da pessoa no elenco (cada uma começa num conteúdo). errou: ela não passou de primeira numa avaliação, e
	 * passou na segunda.
	 */
	static Feito montar(List<Conteudo> noAr, Estudo plano, int vez, boolean errou, Instant agora) {
		List<Conteudo> conteudos = rodar(noAr, vez);
		int concluir = Math.min(plano.concluidos() + plano.recentes(), conteudos.size());
		int andar = Math.min(plano.andamento().size(), conteudos.size() - concluir);
		if (andar == 0 && !plano.andamento().isEmpty() && concluir > 1) {
			concluir--;
			andar = 1;
		}
		int recentes = Math.min(plano.recentes(), concluir);
		int antigos = concluir - recentes;
		// Onde a pessoa ainda está: os conteúdos com mais aulas, que mostram melhor o caminho.
		List<Conteudo> andando = conteudos.subList(concluir, conteudos.size())
			.stream()
			.sorted(Comparator.comparingInt((Conteudo c) -> c.aulas().size()).reversed())
			.limit(andar)
			.toList();

		List<Assistir> antigas = new ArrayList<>();
		conteudos.subList(0, antigos).forEach(c -> antigas.addAll(inteiro(c)));
		List<Assistir> novas = new ArrayList<>();
		for (int i = andando.size() - 1; i > 0; i--) {
			novas.addAll(parte(andando.get(i), plano.andamento().get(i)));
		}
		conteudos.subList(antigos, concluir).forEach(c -> novas.addAll(inteiro(c)));
		if (!andando.isEmpty()) {
			novas.addAll(parte(andando.getFirst(), plano.andamento().getFirst()));
		}

		LocalDate hoje = agora.atZone(Datas.FUSO).toLocalDate();
		LocalDate janela = hoje.minusDays(DIAS_RECENTES);
		if (janela.isBefore(hoje.withDayOfMonth(1))) {
			janela = hoje.withDayOfMonth(1);
		}
		LocalTime hora = LocalTime.parse(plano.hora());
		Instant ultima = agora.minus(Duration.ofHours(plano.ultimaHa()));
		var feito = new Montagem(errou);
		feito.assistir(antigas, hoje.minusDays(DIAS), janela.minusDays(1), hora, janela.atStartOfDay(Datas.FUSO).toInstant(), false);
		feito.assistir(novas, janela, ultima.atZone(Datas.FUSO).toLocalDate(), hora, ultima, true);
		return feito.pronto(concluidos(conteudos.subList(0, concluir)));
	}

	private static Set<String> concluidos(List<Conteudo> conteudos) {
		return Set.copyOf(conteudos.stream().map(Conteudo::slug).toList());
	}

	private static List<Conteudo> rodar(List<Conteudo> noAr, int vez) {
		List<Conteudo> rodados = new ArrayList<>();
		for (int i = 0; i < noAr.size(); i++) {
			rodados.add(noAr.get((vez + i) % noAr.size()));
		}
		return rodados;
	}

	private static List<Assistir> inteiro(Conteudo c) {
		return ate(c, c.aulas().size());
	}

	/** As primeiras aulas, cada uma até o fim. A última de um módulo com avaliação leva a prova junto. */
	private static List<Assistir> ate(Conteudo c, int quantas) {
		List<Assistir> lista = new ArrayList<>();
		for (int i = 0; i < quantas; i++) {
			Aula a = c.aulas().get(i);
			boolean fechaOModulo = i + 1 == c.aulas().size() || c.aulas().get(i + 1).modulo() != a.modulo();
			lista.add(new Assistir(c, a, a.segundos(), fechaOModulo && c.avaliados().contains(a.modulo())));
		}
		return lista;
	}

	/** Uma parte do conteúdo (0,6: 60% das aulas) e o começo da aula seguinte. Nunca chega ao fim. */
	private static List<Assistir> parte(Conteudo c, double quanto) {
		int inteiras = Math.min((int) Math.floor(quanto * c.aulas().size()), c.aulas().size() - 1);
		List<Assistir> lista = new ArrayList<>(ate(c, inteiras));
		Aula onde = c.aulas().get(inteiras);
		double parte = c.aulas().size() == 1 ? Math.min(quanto, 0.8) : PARTE_DA_AULA;
		lista.add(new Assistir(c, onde, Math.max(1, (int) (onde.segundos() * parte)), false));
		return lista;
	}

	private static List<List<Assistir>> sessoes(List<Assistir> aulas) {
		List<List<Assistir>> sessoes = new ArrayList<>();
		int cheia = SESSAO;
		for (Assistir a : aulas) {
			if (cheia + a.segundos() > SESSAO) {
				sessoes.add(new ArrayList<>());
				cheia = 0;
			}
			sessoes.getLast().add(a);
			cheia += a.segundos();
		}
		return sessoes;
	}

	/** Junta o que cada sessão deixou: as horas assistidas, as visitas, as provas e onde a pessoa parou. */
	private static final class Montagem {

		private final Map<String, Uso> usos = new LinkedHashMap<>();

		private final List<Visita> visitas = new ArrayList<>();

		private final List<Prova> provas = new ArrayList<>();

		private final Map<String, Parou> progresso = new LinkedHashMap<>();

		private boolean falta;

		Montagem(boolean errou) {
			this.falta = errou;
		}

		/**
		 * Espalha as aulas em sessões, dos dias de até ate, na hora de costume da pessoa e sem uma sessão em cima da outra. noFim: a última
		 * termina exatamente em fim.
		 */
		void assistir(List<Assistir> aulas, LocalDate de, LocalDate ate, LocalTime hora, Instant fim, boolean noFim) {
			List<List<Assistir>> sessoes = sessoes(aulas);
			long dias = Math.max(1, ChronoUnit.DAYS.between(de, ate) + 1);
			Instant[] comecos = new Instant[sessoes.size()];
			Instant limite = fim;
			for (int i = sessoes.size() - 1; i >= 0; i--) {
				Duration dura = Duration.ofSeconds(sessoes.get(i).stream().mapToInt(Assistir::segundos).sum() + (falta ? 2 * PROVA.toSeconds() : 0));
				Instant quer = de.plusDays((long) ((i + 0.5) * dias / sessoes.size()))
					.atTime(hora.plusMinutes(i * 17 % 40))
					.atZone(Datas.FUSO)
					.toInstant();
				Instant cabe = limite.minus(dura);
				comecos[i] = quer.isAfter(cabe) || noFim && i == sessoes.size() - 1 ? cabe : quer;
				limite = comecos[i].minus(ENTRE_SESSOES);
			}
			for (int i = 0; i < comecos.length; i++) {
				sessao(sessoes.get(i), comecos[i], visitas.size() % 3 == 2 ? UsoNoPortal.Aparelho.COMPUTADOR : UsoNoPortal.Aparelho.CELULAR);
			}
		}

		private void sessao(List<Assistir> aulas, Instant comeco, UsoNoPortal.Aparelho aparelho) {
			Instant em = comeco.truncatedTo(ChronoUnit.SECONDS);
			Instant inicio = em;
			int assistidos = 0;
			for (Assistir a : aulas) {
				em = tempo(a, em, aparelho);
				assistidos += a.ate();
				parou(a, em);
				if (a.prova()) {
					em = prova(a, em, aparelho);
				}
			}
			visitas.add(new Visita(inicio, em, aparelho, assistidos));
		}

		private void parou(Assistir a, Instant em) {
			Parou antes = progresso.get(a.conteudo().slug());
			List<String> vistas = new ArrayList<>(antes == null ? List.of() : antes.vistas());
			if (a.ate() >= a.aula().segundos()) {
				vistas.add(a.aula().id());
			}
			progresso.put(a.conteudo().slug(), new Parou(a.aula().id(), a.ate(), a.aula().segundos(), em, null, List.copyOf(vistas)));
		}

		/** O tempo da aula, separado pelas horas do relógio, como o aviso do player grava. */
		private Instant tempo(Assistir a, Instant comeco, UsoNoPortal.Aparelho aparelho) {
			Instant em = comeco;
			int resta = a.ate();
			while (resta > 0) {
				Instant hora = em.truncatedTo(ChronoUnit.HOURS);
				int nesta = (int) Math.min(resta, Duration.between(em, hora.plus(1, ChronoUnit.HOURS)).toSeconds());
				usos.merge(hora + "|" + a.conteudo().slug() + "|" + a.aula().id() + "|" + aparelho,
						new Uso(hora, a.conteudo().slug(), a.aula().id(), aparelho, nesta),
						(x, y) -> new Uso(x.hora(), x.conteudo(), x.aula(), x.aparelho(), Math.min(3600, x.segundos() + y.segundos())));
				em = em.plusSeconds(nesta);
				resta -= nesta;
			}
			return em;
		}

		private Instant prova(Assistir a, Instant comeco, UsoNoPortal.Aparelho aparelho) {
			Instant em = comeco;
			if (falta) {
				falta = false;
				provas.add(new Prova(a.conteudo().slug(), a.aula().modulo(), em, em.plus(PROVA), false, aparelho));
				em = em.plus(PROVA).plusSeconds(40);
			}
			Instant fim = em.plus(PROVA);
			provas.add(new Prova(a.conteudo().slug(), a.aula().modulo(), em, fim, true, aparelho));
			return fim;
		}

		Feito pronto(Set<String> concluidos) {
			progresso.replaceAll((slug, p) -> concluidos.contains(slug)
					? new Parou(p.aula(), p.segundos(), p.duracao(), p.quando(), p.quando(), p.vistas()) : p);
			return new Feito(List.copyOf(usos.values()), List.copyOf(visitas), List.copyOf(provas), new LinkedHashMap<>(progresso));
		}

	}

}
