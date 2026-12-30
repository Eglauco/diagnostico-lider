package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

import br.com.diagnosticolider.conteudos.CatalogoService.ModuloAvaliado;

/**
 * Quem ganha o certificado de um conteúdo: quem concluiu (viu todas as aulas, a mesma
 * conclusão do portal e do Desenvolvimento do painel: {@link AulasVistas}) e tirou {@value #NOTA_MINIMA_EM_DECIMOS}/10 ou mais na
 * melhor tentativa de cada módulo com avaliação. A nota tem uma casa decimal, como o portal mostra
 * (acertos × 100 / total, arredondado, em décimos): 7 de 10 é 7,0. Conteúdo sem avaliação: basta concluir.
 */
public final class RegraDoCertificado {

	/** 7,0 em décimos: a mesma nota para passar do portal (NOTA_PARA_PASSAR, em contas-da-jornada.ts). */
	public static final int NOTA_MINIMA_EM_DECIMOS = 70;

	private RegraDoCertificado() {
	}

	/** Um módulo com avaliação ainda sem a nota: o número, o nome e a melhor nota em décimos (nula: nunca fez). */
	public record Falta(int modulo, String nome, Integer melhorEmDecimos) {
	}

	/**
	 * O resultado: se concluiu o conteúdo, os módulos que faltam (vazio: passou em todos) e quando cumpriu
	 * tudo (nulo enquanto falta algo): a conclusão ou a primeira nota 7,0 do último módulo, o que veio depois.
	 */
	public record Avaliacao(boolean concluiu, List<Falta> faltam, Instant cumpriuEm) {

		public boolean ganhou() {
			return cumpriuEm != null;
		}

	}

	/** Uma tentativa de um módulo do conteúdo: quando terminou, os acertos e o total de perguntas. */
	public record Nota(int modulo, Instant em, int acertos, int total) {
	}

	/** A nota em décimos (de 0 a 100), como o portal arredonda: 2 de 3 é 67 (6,7). */
	public static int emDecimos(int acertos, int total) {
		return total <= 0 ? 0 : (int) Math.round(Math.min(acertos, total) * 100.0 / total);
	}

	/**
	 * Avalia um conteúdo para uma pessoa. concluidoEm: quando concluiu (nulo: ainda não concluiu). notas: as
	 * tentativas dela nos módulos deste conteúdo, em qualquer ordem.
	 */
	public static Avaliacao avaliar(Instant concluidoEm, Collection<ModuloAvaliado> avaliados, Collection<Nota> notas) {
		List<Falta> faltam = new ArrayList<>();
		Instant cumpriu = concluidoEm;
		for (ModuloAvaliado m : avaliados) {
			List<Nota> doModulo = notas.stream().filter(n -> n.modulo() == m.numero()).toList();
			Optional<Nota> primeiraQuePassou = doModulo.stream()
				.filter(n -> emDecimos(n.acertos(), n.total()) >= NOTA_MINIMA_EM_DECIMOS)
				.min(Comparator.comparing(Nota::em));
			if (primeiraQuePassou.isEmpty()) {
				Integer melhor = doModulo.stream().map(n -> emDecimos(n.acertos(), n.total())).max(Integer::compare).orElse(null);
				faltam.add(new Falta(m.numero(), m.nome(), melhor));
			}
			else if (cumpriu != null && primeiraQuePassou.get().em().isAfter(cumpriu)) {
				cumpriu = primeiraQuePassou.get().em();
			}
		}
		return new Avaliacao(concluidoEm != null, List.copyOf(faltam), concluidoEm != null && faltam.isEmpty() ? cumpriu : null);
	}

}
