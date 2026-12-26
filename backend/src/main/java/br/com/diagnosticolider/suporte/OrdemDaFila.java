package br.com.diagnosticolider.suporte;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.function.Predicate;

/**
 * Quem é o próximo: primeiro quem voltou (reabriu, ou a pessoa que atendia caiu), depois quem espera na tela e por último os recados
 * deixados fora do horário. Um recado que já esperou demais entra junto de quem espera na tela, para nunca ficar esquecido.
 */
final class OrdemDaFila {

	/** O que a ordem precisa saber de cada um. */
	interface Esperando {

		long id();

		boolean voltou();

		boolean recado();

		Instant naFilaDesde();

	}

	private OrdemDaFila() {
	}

	static <E extends Esperando> List<E> emOrdem(List<E> fila, Predicate<E> recadoAtrasado) {
		return fila.stream()
			.sorted(Comparator.comparingInt((E e) -> grupo(e, recadoAtrasado))
				.thenComparing(Esperando::naFilaDesde)
				.thenComparingLong(Esperando::id))
			.toList();
	}

	private static <E extends Esperando> int grupo(E e, Predicate<E> recadoAtrasado) {
		if (e.voltou()) {
			return 0;
		}
		return !e.recado() || recadoAtrasado.test(e) ? 1 : 2;
	}

}
