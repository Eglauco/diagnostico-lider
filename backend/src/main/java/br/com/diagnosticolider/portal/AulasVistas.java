package br.com.diagnosticolider.portal;

import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;

/**
 * Quais aulas de um conteúdo a pessoa já viu. Cada aula conta sozinha: quem volta para rever a segunda continua com as que já tinha visto, e o
 * conteúdo só fica concluído com todas vistas.
 *
 * <p>A mesma regra existe no site ({@code frontend/src/app/portal/aulas-vistas.ts}) e no app ({@code app/src/dominio/aulas-vistas.ts}): mude as
 * três juntas.
 */
public final class AulasVistas {

	/** A aula conta como vista com esta parte dela, como nos pontos do ranking: quem sai na despedida também viu. */
	static final double PARTE_VISTA = ContasDosPontos.PARTE_ASSISTIDA;

	private AulasVistas() {
	}

	/** Se o ponto em que a pessoa chegou já vale como aula vista. */
	static boolean viu(double segundos, double duracao) {
		return duracao > 0 && segundos >= Math.min(duracao * PARTE_VISTA, duracao - 1);
	}

	/**
	 * As aulas já vistas (os ids), na ordem do conteúdo. Os registros de antes só guardavam onde a pessoa parou: neles valem as anteriores e, no
	 * conteúdo concluído, todas.
	 */
	public static Set<String> de(Progresso p, List<String> aulas) {
		if (p == null) {
			return Set.of();
		}
		if (p.vistas() != null) {
			Set<String> vistas = new LinkedHashSet<>(aulas);
			vistas.retainAll(new HashSet<>(p.vistas()));
			return vistas;
		}
		if (Boolean.TRUE.equals(p.concluido())) {
			return new LinkedHashSet<>(aulas);
		}
		int atual = p.aula() == null ? -1 : aulas.indexOf(p.aula());
		if (atual < 0) {
			return Set.of();
		}
		return new LinkedHashSet<>(aulas.subList(0, viu(numero(p.segundos()), numero(p.duracao())) ? atual + 1 : atual));
	}

	private static double numero(Double valor) {
		return valor == null ? 0 : valor;
	}

}
