package br.com.diagnosticolider.suporte;

import java.util.List;
import java.util.Optional;

/**
 * Quanto costuma levar até alguém assumir. A tela mostra uma faixa, nunca só a média, e nunca como promessa:
 * <pre>espera = reação + (posição - vagas livres) x duração média / vagas</pre>
 * Cada pessoa disponível abre algumas vagas (as conversas que ela cuida ao mesmo tempo). O teto da faixa é uma vez e meia a conta: numa
 * simulação, de 93% a 97% das pessoas foram atendidas antes dele.
 */
final class ContaDaEspera {

	/** De tanto em tantos minutos: uma faixa de números redondos não finge precisão. */
	private static final List<Integer> DEGRAUS = List.of(2, 5, 10, 15, 20, 30, 45, 60);

	private static final double FOLGA = 1.5;

	/** Enquanto há poucos atendimentos, a duração se apoia num palpite: 8 conversas de 10 minutos. */
	private static final int PALPITES = 8;

	private static final double DURACAO_DO_PALPITE = 600;

	/** O tempo de alguém ver a fila e clicar, em minutos. */
	static final double REACAO = 1.5;

	/** piso nulo: "menos de N minutos". */
	record Faixa(Integer piso, int teto) {

		/** "menos de 2 minutos", "de 5 a 10 minutos", "de 45 minutos a 1 hora". */
		String frase() {
			if (piso == null) {
				return "menos de " + teto + " minutos";
			}
			return teto == 60 ? "de " + piso + " minutos a 1 hora" : "de " + piso + " a " + teto + " minutos";
		}

	}

	private ContaDaEspera() {
	}

	/** A duração média de uma conversa, em segundos. */
	static double duracao(long somaEmSegundos, int quantas) {
		return (PALPITES * DURACAO_DO_PALPITE + somaEmSegundos) / (PALPITES + quantas);
	}

	/**
	 * A faixa de quem está nesta posição (1: o próximo). Vazia: ninguém disponível, ou passa de uma hora, e aí um número só atrapalha.
	 *
	 * @param vagas as conversas que as pessoas disponíveis cuidam ao mesmo tempo
	 * @param ocupadas as que já estão acontecendo
	 * @param duracao em segundos
	 */
	static Optional<Faixa> faixa(int posicao, int vagas, int ocupadas, double duracao) {
		if (vagas <= 0 || posicao <= 0) {
			return Optional.empty();
		}
		int naFrente = Math.max(0, posicao - Math.max(0, vagas - ocupadas));
		double minutos = REACAO + naFrente * (duracao / 60) / vagas;
		double alto = minutos * FOLGA;
		for (int teto : DEGRAUS) {
			if (alto <= teto) {
				Integer piso = DEGRAUS.stream().filter(d -> d <= minutos && d < teto).max(Integer::compare).orElse(null);
				return Optional.of(new Faixa(piso, teto));
			}
		}
		return Optional.empty();
	}

	/** "menos de 1 minuto", "4 minutos", "1 hora e 10 minutos": o tempo que já passou, ou a média de hoje. */
	static String tempo(long segundos) {
		long minutos = Math.round(segundos / 60.0);
		if (minutos < 1) {
			return "menos de 1 minuto";
		}
		if (minutos < 60) {
			return minutos == 1 ? "1 minuto" : minutos + " minutos";
		}
		long horas = minutos / 60;
		long resto = minutos % 60;
		String h = horas == 1 ? "1 hora" : horas + " horas";
		return resto == 0 ? h : h + " e " + (resto == 1 ? "1 minuto" : resto + " minutos");
	}

}
