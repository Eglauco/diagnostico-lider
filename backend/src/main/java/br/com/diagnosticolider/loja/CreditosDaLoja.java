package br.com.diagnosticolider.loja;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.portal.ContasDosPontos;
import br.com.diagnosticolider.portal.SaldoDeCreditos;

/**
 * As contas dos créditos de uma conta: o saldo, o que entrou no mês, o ritmo por semana e o extrato.
 *
 * Os créditos dos pontos são a soma de todos os pontos dividida por 10, arredondada para baixo. No extrato,
 * cada linha de ganho mostra quantos créditos inteiros ela completou (a diferença do acumulado antes e
 * depois dela): assim a soma do extrato é sempre o saldo, sem meio crédito em lugar nenhum.
 */
@Component
class CreditosDaLoja implements SaldoDeCreditos {

	/** Os créditos de boas-vindas, no primeiro conteúdo concluído. */
	static final int BOAS_VINDAS = 30;

	/** Uma linha do extrato. tipo: ganho, boas-vindas, troca, devolucao ou ajuste. */
	record Movimento(String id, Instant quando, String tipo, int valor, String titulo, String detalhe, String pedido) {
	}

	/** O saldo e o que ele junta: o mês (para "+N em dezembro") e a média por semana (nula: pouco histórico). */
	record Resumo(int saldo, int noMes, Integer porSemana, int ganhos, int trocados) {
	}

	private final ContasDaLoja contas;

	private final MovimentoDeCreditosRepository movimentos;

	private final Clock clock;

	CreditosDaLoja(ContasDaLoja contas, MovimentoDeCreditosRepository movimentos, Clock clock) {
		this.contas = contas;
		this.movimentos = movimentos;
		this.clock = clock;
	}

	/** Dá as boas-vindas a quem já concluiu um conteúdo (uma vez por conta). */
	void conferirBoasVindas(Long conta) {
		movimentos.darBoasVindas(conta, BOAS_VINDAS);
	}

	/** O saldo de agora (os créditos dos pontos mais os movimentos). */
	@Override
	public int saldo(Long conta) {
		return contas.somaDosPontos(conta) / ContasDosPontos.PONTOS_POR_CREDITO + movimentos.soma(conta);
	}

	Resumo resumo(Long conta) {
		List<Movimento> extrato = extrato(conta);
		int saldo = extrato.stream().mapToInt(Movimento::valor).sum();
		Instant agora = clock.instant();
		YearMonth mes = YearMonth.from(agora.atZone(Datas.FUSO));
		Instant inicio = mes.atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		int noMes = extrato.stream()
			.filter(m -> entrada(m) && !m.quando().isBefore(inicio))
			.mapToInt(Movimento::valor)
			.sum();
		int ganhos = extrato.stream().filter(CreditosDaLoja::entrada).mapToInt(Movimento::valor).sum();
		int trocados = -extrato.stream()
			.filter(m -> m.tipo().equals("troca") || m.tipo().equals("devolucao"))
			.mapToInt(Movimento::valor)
			.sum();
		return new Resumo(saldo, noMes, porSemana(extrato, agora), ganhos, trocados);
	}

	private static boolean entrada(Movimento m) {
		return m.tipo().equals("ganho") || m.tipo().equals("boas-vindas");
	}

	/**
	 * Quantos créditos a pessoa junta por semana: a média das últimas 8 semanas. Nula com menos de 3 semanas
	 * de estudo (ainda não diz o ritmo de ninguém), como no protótipo aprovado.
	 */
	static Integer porSemana(List<Movimento> extrato, Instant agora) {
		Instant desde = agora.minus(Duration.ofDays(56));
		List<Movimento> recentes = extrato.stream().filter(m -> entrada(m) && !m.quando().isBefore(desde)).toList();
		if (recentes.isEmpty()) {
			return null;
		}
		Instant primeiro = recentes.stream().map(Movimento::quando).min(Comparator.naturalOrder()).orElseThrow();
		if (Duration.between(primeiro, agora).toDays() < 21) {
			return null;
		}
		int total = recentes.stream().mapToInt(Movimento::valor).sum();
		return Math.max(1, Math.round(total / 8f));
	}

	/** O extrato inteiro, do mais antigo ao mais recente. */
	List<Movimento> extrato(Long conta) {
		List<Movimento> lista = new ArrayList<>(ganhos(contas.pontos(conta)));
		for (MovimentoDeCreditos m : movimentos.findByContaIdOrderByEmAscIdAsc(conta)) {
			String tipo = switch (m.getTipo()) {
				case BOAS_VINDAS -> "boas-vindas";
				case TROCA -> "troca";
				case DEVOLUCAO -> "devolucao";
				case AJUSTE -> "ajuste";
			};
			lista.add(new Movimento("m" + m.getId(), m.getEm(), tipo, m.getValor(), m.getTitulo(), m.getDetalhe(),
					m.getPedidoId() == null ? null : String.valueOf(m.getPedidoId())));
		}
		lista.sort(Comparator.comparing(Movimento::quando).thenComparing(Movimento::id));
		return lista;
	}

	/**
	 * Os ganhos que vieram dos pontos: as aulas de um mesmo dia numa linha só; o resto, uma linha por conquista.
	 * Cada linha vale os créditos inteiros que completou; as que ainda não completaram um crédito ficam de
	 * fora (os pontos delas continuam somando para a próxima).
	 */
	static List<Movimento> ganhos(List<ContasDaLoja.Ponto> pontos) {
		record Grupo(String chave, String tipo, Instant quando, int pontos, int quantas, String titulo, String detalhe) {
		}
		List<Grupo> grupos = new ArrayList<>();
		java.util.Map<LocalDate, Integer> aulasDoDia = new java.util.HashMap<>();
		for (ContasDaLoja.Ponto p : pontos) {
			if (p.tipo().equals("AULA")) {
				LocalDate dia = p.ganhoEm().atZone(Datas.FUSO).toLocalDate();
				Integer onde = aulasDoDia.get(dia);
				if (onde != null) {
					Grupo g = grupos.get(onde);
					grupos.set(onde, new Grupo(g.chave(), g.tipo(), p.ganhoEm(), g.pontos() + p.pontos(), g.quantas() + 1, g.titulo(),
							g.detalhe()));
					continue;
				}
				aulasDoDia.put(dia, grupos.size());
				grupos.add(new Grupo("aulas:" + dia, "AULA", p.ganhoEm(), p.pontos(), 1, "Aulas", null));
				continue;
			}
			grupos.add(new Grupo(p.tipo() + ":" + grupos.size(), p.tipo(), p.ganhoEm(), p.pontos(), 1, titulo(p), detalhe(p)));
		}
		List<Movimento> lista = new ArrayList<>();
		int acumulado = 0;
		int n = 0;
		for (Grupo g : grupos) {
			int antes = acumulado / ContasDosPontos.PONTOS_POR_CREDITO;
			acumulado += g.pontos();
			int creditos = acumulado / ContasDosPontos.PONTOS_POR_CREDITO - antes;
			n++;
			if (creditos <= 0) {
				continue;
			}
			String detalhe = g.tipo().equals("AULA") ? (g.quantas() == 1 ? "1 aula concluída" : g.quantas() + " aulas concluídas")
					: g.detalhe();
			lista.add(new Movimento("g" + n, g.quando(), "ganho", creditos, g.titulo(), detalhe, null));
		}
		return lista;
	}

	private static String titulo(ContasDaLoja.Ponto p) {
		return switch (p.tipo()) {
			case "CONTEUDO" -> "Conteúdo concluído";
			case "AVALIACAO" -> "Avaliação aprovada";
			case "CERTIFICADO" -> "Certificado";
			default -> p.titulo();
		};
	}

	private static String detalhe(ContasDaLoja.Ponto p) {
		return switch (p.tipo()) {
			case "AVALIACAO" -> p.detalhe() == null ? p.titulo() : p.titulo() + " · " + p.detalhe();
			default -> p.titulo();
		};
	}

}
