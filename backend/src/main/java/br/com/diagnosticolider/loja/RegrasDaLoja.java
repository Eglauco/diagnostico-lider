package br.com.diagnosticolider.loja;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * As regras da Store que não dependem do banco: os períodos (mês, trimestre, ano), o limite por pessoa, a
 * aprovação manual e o prazo para cancelar uma vaga. Testadas sozinhas (RegrasDaLojaTest).
 */
final class RegrasDaLoja {

	/** Quantas trocas por mês cada pessoa pode fazer (o estudo: limite de trocas por mês contra abuso). */
	static final int TROCAS_POR_MES = 3;

	/** A partir deste preço, a equipe confirma a troca (o estudo: itens a partir de 1.200). */
	static final int APROVACAO_A_PARTIR_DE = 1200;

	/** A turma aceita pedidos até uma hora antes: quem pede em cima da hora já recebe o link da sala. */
	static final Duration TURMA_FECHA_ANTES = Duration.ofHours(1);

	/** O horário a sós (uma vaga) fecha um dia antes: o mentor precisa saber que vai ter alguém. */
	static final Duration HORARIO_FECHA_ANTES = Duration.ofDays(1);

	/** Dá para cancelar uma vaga até 2 dias antes do encontro. */
	static final Duration CANCELA_VAGA_ANTES = Duration.ofDays(2);

	/** O link da sala aparece um dia antes do encontro. */
	static final Duration SALA_ABRE_ANTES = Duration.ofDays(1);

	/** O link da sala fica no ar até uma hora depois do fim (o encontro que passa da hora). */
	static final Duration SALA_FECHA_DEPOIS = Duration.ofHours(1);

	/** Sem a duração no cadastro, um encontro conta como 2 horas. */
	static final int DURACAO_PADRAO = 120;

	private RegrasDaLoja() {
	}

	static LocalDate dia(Instant i) {
		return i.atZone(Datas.FUSO).toLocalDate();
	}

	static Instant inicio(LocalDate d) {
		return d.atStartOfDay(Datas.FUSO).toInstant();
	}

	static LocalDate inicioDoMes(LocalDate d) {
		return d.withDayOfMonth(1);
	}

	static LocalDate inicioDoTrimestre(LocalDate d) {
		int mes = (d.getMonthValue() - 1) / 3 * 3 + 1;
		return LocalDate.of(d.getYear(), mes, 1);
	}

	static LocalDate inicioDoAno(LocalDate d) {
		return LocalDate.of(d.getYear(), 1, 1);
	}

	/** O começo do período da tiragem limitada que contém o dia. */
	static LocalDate inicioDaEdicao(ItemDaLoja.PeriodoDaEdicao periodo, LocalDate d) {
		return periodo == ItemDaLoja.PeriodoDaEdicao.ANO ? inicioDoAno(d) : inicioDoTrimestre(d);
	}

	/** O começo do próximo período da tiragem. */
	static LocalDate proximaEdicao(ItemDaLoja.PeriodoDaEdicao periodo, LocalDate d) {
		return periodo == ItemDaLoja.PeriodoDaEdicao.ANO ? inicioDoAno(d).plusYears(1) : inicioDoTrimestre(d).plusMonths(3);
	}

	static String periodoDaEdicao(ItemDaLoja.PeriodoDaEdicao periodo) {
		return periodo == ItemDaLoja.PeriodoDaEdicao.ANO ? "por ano" : "por trimestre";
	}

	/**
	 * Por que o limite por pessoa barra o item agora (nulo: não barra). doItem: os pedidos que valem (nem
	 * cancelados nem recusados) da pessoa neste item.
	 */
	static String limite(ItemDaLoja.Periodo periodo, List<PedidoDaLoja> doItem, LocalDate hoje) {
		if (periodo == null || doItem.isEmpty()) {
			return null;
		}
		PedidoDaLoja ultimo = doItem.stream().max(java.util.Comparator.comparing(PedidoDaLoja::getFeitoEm)).orElseThrow();
		LocalDate feito = dia(ultimo.getFeitoEm());
		return switch (periodo) {
			case SEMPRE -> "Você já pediu este item em " + FormatosDaLoja.diaEMes(feito) + ".";
			case ABERTO -> doItem.stream().anyMatch(PedidoDaLoja::isAberto) ? "Você já tem um pedido deste item em andamento." : null;
			case TRIMESTRE -> inicioDoTrimestre(feito).equals(inicioDoTrimestre(hoje))
					? "Você já pediu este item neste trimestre. De novo a partir de " + FormatosDaLoja.diaEMes(inicioDoTrimestre(hoje).plusMonths(3)) + "."
					: null;
			case ANO -> feito.getYear() == hoje.getYear()
					? "Você já pediu este item neste ano. De novo a partir de " + FormatosDaLoja.diaEMes(inicioDoAno(hoje).plusYears(1)) + "."
					: null;
		};
	}

	/** O limite de trocas do mês (nulo: ainda cabe). */
	static String limiteDoMes(int trocasNoMes, LocalDate hoje) {
		if (trocasNoMes < TROCAS_POR_MES) {
			return null;
		}
		return "Você já fez " + TROCAS_POR_MES + " pedidos neste mês. De novo a partir de "
				+ FormatosDaLoja.diaEMes(YearMonth.from(hoje).plusMonths(1).atDay(1)) + ".";
	}

	/**
	 * A troca passa pela equipe: o item pede (o cadastro), é físico, custa a partir de 1.200 ou é a primeira troca da conta. Num encontro, a
	 * primeira troca não espera: a vaga tem dia e hora, e quem ficasse esperando a equipe perderia o link da sala e os lembretes.
	 */
	static boolean pedeAprovacao(ItemDaLoja item, boolean primeiraTroca) {
		return item.isAprovacao() || item.isFisico() || item.getPreco() >= APROVACAO_A_PARTIR_DE || primeiraTroca && !item.isEncontro();
	}

	/** A turma ainda aceita trocas. */
	static boolean turmaAberta(OpcaoDoItem o, Instant agora) {
		return o.isAtiva() && (o.getInicio() == null || o.getInicio().minus(o.isASos() ? HORARIO_FECHA_ANTES : TURMA_FECHA_ANTES).isAfter(agora));
	}

	/** Quando o encontro termina. */
	static Instant fim(Instant inicio, Integer duracaoMin) {
		return inicio.plus(Duration.ofMinutes(duracaoMin == null ? DURACAO_PADRAO : duracaoMin));
	}

	/** O link da sala já vale: de um dia antes até uma hora depois do fim. */
	static boolean salaNoAr(Instant inicio, Integer duracaoMin, Instant agora) {
		return !agora.isBefore(inicio.minus(SALA_ABRE_ANTES)) && !agora.isAfter(fim(inicio, duracaoMin).plus(SALA_FECHA_DEPOIS));
	}

	/** Ainda dá para cancelar a vaga: até 2 dias antes ou, se a equipe mudou a data depois do pedido, até a hora do encontro. */
	static boolean cancelaAVaga(Instant inicio, boolean remarcado, Instant agora) {
		return inicio.minus(remarcado ? Duration.ZERO : CANCELA_VAGA_ANTES).isAfter(agora);
	}

	/** O texto das vagas de uma turma: "1 vaga", "Restam 4 vagas", "14 vagas" (nulo: sem limite). */
	static String vagas(Integer restam) {
		if (restam == null) {
			return null;
		}
		if (restam == 1) {
			return "1 vaga";
		}
		return restam <= 5 ? "Restam " + restam + " vagas" : restam + " vagas";
	}

	/** O número livre mais baixo da tiragem (os cancelados devolvem o número). */
	static Integer exemplarLivre(List<PedidoDaLoja> doPeriodo, int total) {
		java.util.Set<Integer> usados = new java.util.HashSet<>();
		doPeriodo.forEach(p -> {
			if (p.getExemplar() != null) {
				usados.add(p.getExemplar());
			}
		});
		for (int n = 1; n <= total; n++) {
			if (!usados.contains(n)) {
				return n;
			}
		}
		return null;
	}

}
