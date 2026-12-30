package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * As contas dos pontos do ranking: o que cada líder conquistou, quando e quanto vale. Tudo sai do que o
 * servidor já guarda, nunca do que o navegador diz sozinho: o tempo assistido de cada aula (o aviso do
 * player), as tentativas corrigidas no servidor e os certificados emitidos. Premia o que a pessoa conclui,
 * não o tempo de tela: minutos, acessos, aula revista, avaliação refeita e a nota não valem pontos. A mesma
 * conquista só conta uma vez, e o que já contou nunca sai. A semana no ritmo e os marcos (SEMANA e MARCO)
 * saíram com a meta da semana em 15/12/2026.
 */
public final class ContasDosPontos {

	enum Tipo {
		CERTIFICADO, CONTEUDO, AVALIACAO, AULA
	}

	/** Quanto vale cada conquista, na ordem de valor. */
	static final Map<Tipo, Integer> VALE = Map.of(Tipo.CERTIFICADO, 150, Tipo.CONTEUDO, 100, Tipo.AVALIACAO, 100, Tipo.AULA, 5);

	/** Até tantas aulas valem pontos no mesmo dia (em Brasília); as outras do dia não contam. */
	static final int AULAS_POR_DIA = 10;

	/** A cada tantos pontos, 1 crédito para a loja de brindes. */
	public static final int PONTOS_POR_CREDITO = 10;

	/** Uma aula conta concluída com 90% dela assistidos; o conteúdo, com 90% do tempo dele. */
	static final double PARTE_ASSISTIDA = 0.9;

	/** Os pontos contam a partir deste dia: o que veio antes do ranking não vira ponto nem crédito. */
	static final LocalDate INICIO = LocalDate.of(2026, 12, 1);

	private ContasDosPontos() {
	}

	/**
	 * Uma conquista: o tipo, qual é (a referência, única por tipo na conta), quanto vale, quando foi, o que
	 * a tela mostra (o título e o detalhe) e, na aula, a posição dela no conteúdo e quantas ele tem.
	 */
	record Lancamento(Tipo tipo, String referencia, int pontos, Instant em, String titulo, String detalhe, Integer numero,
			Integer de) {

		String chave() {
			return ContasDosPontos.chave(tipo, referencia);
		}

	}

	static String chave(Tipo tipo, String referencia) {
		return tipo + "|" + referencia;
	}

	/** O tempo assistido de uma aula numa hora (o registro do aviso do player). */
	record Tempo(Instant hora, String conteudo, String aula, int segundos) {
	}

	/** Uma aula do catálogo: o id que o portal usa ("a" + id), o nome e a duração. */
	record AulaDoCatalogo(String id, String nome, int segundos) {
	}

	/** Um conteúdo do catálogo, com as aulas em ordem. noAr: está publicado (o que saiu do ar continua valendo pontos, mas não é sugerido). */
	record ConteudoDoCatalogo(String id, String nome, boolean noAr, List<AulaDoCatalogo> aulas) {

		int segundos() {
			return aulas.stream().mapToInt(AulaDoCatalogo::segundos).sum();
		}

	}

	/** Um certificado emitido: o conteúdo, o nome dele e quando foi emitido. */
	record Emitido(String conteudo, String nome, Instant em) {
	}

	/**
	 * Tudo o que as contas precisam de uma conta. concluidos: os conteúdos que o portal marcou como
	 * concluídos e quando (milissegundos). notas: as tentativas das avaliações.
	 */
	record Entrada(Instant agora, List<Tempo> tempos, Map<String, ConteudoDoCatalogo> catalogo, Map<String, Long> concluidos,
			List<JornadaDoLider.Nota> notas, List<Emitido> certificados) {
	}

	/** Uma aula com 90% assistidos: o conteúdo, a aula e a hora em que passou dos 90%. */
	record AulaConcluida(String conteudo, AulaDoCatalogo aula, int numero, int de, Instant em) {
	}

	/**
	 * As conquistas novas desta conta, na ordem em que aconteceram: as que ainda não estão em
	 * {@code existentes} (as chaves de {@link Lancamento#chave}), sem passar do teto de aulas por dia
	 * ({@code aulasNoDia}: as aulas já registradas em cada dia).
	 */
	static List<Lancamento> novos(Entrada e, Set<String> existentes, Map<LocalDate, Integer> aulasNoDia) {
		Map<LocalDate, Integer> contadas = new HashMap<>(aulasNoDia);
		List<Lancamento> novos = new ArrayList<>();
		for (Lancamento l : todos(e)) {
			if (existentes.contains(l.chave())) {
				continue;
			}
			if (l.tipo() == Tipo.AULA) {
				LocalDate dia = l.em().atZone(Datas.FUSO).toLocalDate();
				int jaContadas = contadas.getOrDefault(dia, 0);
				if (jaContadas >= AULAS_POR_DIA) {
					continue;
				}
				contadas.put(dia, jaContadas + 1);
			}
			novos.add(l);
		}
		return novos;
	}

	/** Todas as conquistas desde o {@link #INICIO} até agora, na ordem em que aconteceram. */
	static List<Lancamento> todos(Entrada e) {
		Instant inicio = INICIO.atStartOfDay(Datas.FUSO).toInstant();
		List<AulaConcluida> aulas = aulasConcluidas(e.tempos(), e.catalogo());
		List<Lancamento> todos = new ArrayList<>();
		e.certificados().forEach(c -> todos.add(lancamento(Tipo.CERTIFICADO, c.conteudo(), c.em(), c.nome(), "Certificado de conclusão")));
		todos.addAll(conteudos(e));
		todos.addAll(avaliacoes(e.notas(), e.catalogo()));
		for (AulaConcluida a : aulas) {
			todos.add(new Lancamento(Tipo.AULA, a.conteudo() + "/" + a.aula().id(), VALE.get(Tipo.AULA), a.em(),
					nomeDo(e.catalogo(), a.conteudo()), a.aula().nome(), a.numero(), a.de()));
		}
		return todos.stream()
			.filter(l -> !l.em().isBefore(inicio) && !l.em().isAfter(e.agora()))
			.sorted(Comparator.comparing(Lancamento::em).thenComparing(l -> l.tipo().ordinal()).thenComparing(Lancamento::referencia))
			.toList();
	}

	/**
	 * As aulas com 90% assistidos, pela soma do tempo de cada aula hora a hora: a conclusão é a hora em que
	 * a soma passou dos 90%. O tempo de antes de o player dizer a aula (a aula vazia) não entra aqui.
	 */
	static List<AulaConcluida> aulasConcluidas(Collection<Tempo> tempos, Map<String, ConteudoDoCatalogo> catalogo) {
		Map<String, List<Tempo>> porAula = new LinkedHashMap<>();
		tempos.stream()
			.filter(t -> t.aula() != null && !t.aula().isBlank() && t.segundos() > 0)
			.sorted(Comparator.comparing(Tempo::hora))
			.forEach(t -> porAula.computeIfAbsent(t.conteudo() + "/" + t.aula(), k -> new ArrayList<>()).add(t));
		List<AulaConcluida> concluidas = new ArrayList<>();
		porAula.forEach((chave, lista) -> {
			Tempo primeiro = lista.getFirst();
			ConteudoDoCatalogo c = catalogo.get(primeiro.conteudo());
			if (c == null) {
				return;
			}
			for (int i = 0; i < c.aulas().size(); i++) {
				AulaDoCatalogo aula = c.aulas().get(i);
				if (aula.id().equals(primeiro.aula())) {
					Instant em = quandoPassou(lista, aula.segundos());
					if (em != null) {
						concluidas.add(new AulaConcluida(c.id(), aula, i + 1, c.aulas().size(), em));
					}
					return;
				}
			}
		});
		return concluidas;
	}

	/** A hora em que a soma do tempo passou de 90% da duração (nula: ainda não passou, ou sem duração). */
	private static Instant quandoPassou(List<Tempo> horas, int duracao) {
		if (duracao <= 0) {
			return null;
		}
		double precisa = duracao * PARTE_ASSISTIDA;
		long soma = 0;
		for (Tempo t : horas) {
			soma += t.segundos();
			if (soma >= precisa) {
				return t.hora();
			}
		}
		return null;
	}

	/**
	 * Os conteúdos concluídos: o portal marcou como concluído e o tempo assistido nele (todas as aulas,
	 * também o de antes de o player dizer a aula) passou de 90% da duração. Quem pulou o vídeo até o fim não
	 * leva. A conclusão é o que veio por último: a marca do portal ou a hora em que passou dos 90%.
	 */
	private static List<Lancamento> conteudos(Entrada e) {
		List<Lancamento> lista = new ArrayList<>();
		e.concluidos().forEach((slug, ms) -> {
			ConteudoDoCatalogo c = e.catalogo().get(slug);
			if (c == null || ms == null) {
				return;
			}
			List<Tempo> doConteudo = e.tempos()
				.stream()
				.filter(t -> slug.equals(t.conteudo()) && t.segundos() > 0)
				.sorted(Comparator.comparing(Tempo::hora))
				.toList();
			Instant passou = quandoPassou(doConteudo, c.segundos());
			if (passou == null) {
				return;
			}
			Instant marcado = Instant.ofEpochMilli(ms);
			Instant em = marcado.isAfter(passou) ? marcado : passou;
			int aulas = c.aulas().size();
			lista.add(lancamento(Tipo.CONTEUDO, slug, em.isAfter(e.agora()) ? e.agora() : em, c.nome(),
					aulas == 1 ? "Do começo ao fim" : "Todas as " + aulas + " aulas"));
		});
		return lista;
	}

	/** A primeira aprovação (nota 7,0 ou mais) de cada módulo. Refazer depois de aprovar não conta de novo. */
	private static List<Lancamento> avaliacoes(List<JornadaDoLider.Nota> notas, Map<String, ConteudoDoCatalogo> catalogo) {
		Map<String, JornadaDoLider.Nota> primeiras = new LinkedHashMap<>();
		notas.stream()
			.filter(n -> RegraDoCertificado.emDecimos(n.acertos(), n.total()) >= RegraDoCertificado.NOTA_MINIMA_EM_DECIMOS)
			.sorted(Comparator.comparing(JornadaDoLider.Nota::em))
			.forEach(n -> primeiras.putIfAbsent(n.conteudo() + ":" + n.modulo(), n));
		List<Lancamento> lista = new ArrayList<>();
		primeiras.forEach((referencia, n) -> lista.add(new Lancamento(Tipo.AVALIACAO, referencia, VALE.get(Tipo.AVALIACAO), n.em(),
				nomeDo(catalogo, n.conteudo()), "Módulo " + n.modulo() + ", aprovada na " + n.numero() + "ª tentativa", n.modulo(), null)));
		return lista;
	}

	private static Lancamento lancamento(Tipo tipo, String referencia, Instant em, String titulo, String detalhe) {
		return new Lancamento(tipo, referencia, VALE.get(tipo), em, titulo, detalhe, null, null);
	}

	private static String nomeDo(Map<String, ConteudoDoCatalogo> catalogo, String slug) {
		ConteudoDoCatalogo c = catalogo.get(slug);
		return c == null ? slug : c.nome();
	}

	/** O dia do mês (em Brasília) de um instante. */
	static int diaDoMes(Instant instante) {
		ZonedDateTime z = instante.atZone(Datas.FUSO);
		return z.getDayOfMonth();
	}

}
