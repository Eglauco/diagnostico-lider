package br.com.diagnosticolider.admin;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import br.com.diagnosticolider.admin.AdminDtos.PontoCurva;
import br.com.diagnosticolider.diagnostico.LinhaResumo;
import br.com.diagnosticolider.diagnostico.StatusDiagnostico;

/** Os números de um conjunto de diagnósticos: do painel inteiro, de um link ou de uma empresa. */
record Resumo(long total, long concluidos, long emAndamento, Integer indiceMedio, Map<String, Long> porFaixa,
		List<PontoCurva> pontos) {

	private static final List<String> FAIXAS = List.of("TRAVADA", "PLATO", "ASCENSAO");

	static Resumo de(List<LinhaResumo> linhas) {
		List<LinhaResumo> comIndice = linhas.stream()
			.filter(l -> l.status() == StatusDiagnostico.CONCLUIDO && l.pontuacao() != null)
			.toList();
		// Somados por índice e faixa, em ordem de índice: no máximo 101 × 3 linhas, com 5 ou 10 mil líderes.
		Map<Integer, Map<String, Long>> porIndice = new TreeMap<>();
		for (LinhaResumo l : comIndice) {
			porIndice.computeIfAbsent(l.pontuacao(), i -> new TreeMap<>(Comparator.nullsFirst(Comparator.naturalOrder())))
				.merge(l.faixa(), 1L, Long::sum);
		}
		List<PontoCurva> pontos = porIndice.entrySet()
			.stream()
			.flatMap(i -> i.getValue()
				.entrySet()
				.stream()
				.map(f -> new PontoCurva(i.getKey(), f.getKey(), f.getValue())))
			.toList();
		long concluidos = linhas.stream().filter(l -> l.status() == StatusDiagnostico.CONCLUIDO).count();
		Integer media = comIndice.isEmpty() ? null
				: (int) Math.round(comIndice.stream().mapToInt(LinhaResumo::pontuacao).average().orElse(0));

		Map<String, Long> porFaixa = new LinkedHashMap<>();
		FAIXAS.forEach(f -> porFaixa.put(f, 0L));
		linhas.stream().filter(l -> l.faixa() != null).forEach(l -> porFaixa.merge(l.faixa(), 1L, Long::sum));

		return new Resumo(linhas.size(), concluidos, linhas.size() - concluidos, media, porFaixa, pontos);
	}

}
