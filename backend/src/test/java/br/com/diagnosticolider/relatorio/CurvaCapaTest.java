package br.com.diagnosticolider.relatorio;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import br.com.diagnosticolider.relatorio.RelatorioEmpresaDados.BolinhaNaCurva;
import br.com.diagnosticolider.relatorio.RelatorioEmpresaDados.CurvaGrupo;
import br.com.diagnosticolider.relatorio.RelatorioEmpresaDados.EtiquetaMedia;
import br.com.diagnosticolider.relatorio.RelatorioEmpresaService.Lider;
import br.com.diagnosticolider.relatorio.RelatorioEmpresaService.LideresNoIndice;

/**
 * Capa do relatório da empresa: uma bolinha por trecho do índice, em cima da curva, com a área
 * proporcional à quantidade de líderes e o número ao lado. Seja de 1 ou de 120 mil líderes, as
 * bolinhas não se sobrepõem nem saem do desenho, e os números ficam colados nelas sem cobrir outro
 * número, uma bolinha, o traço, a etiqueta da média ou a linha dela.
 */
class CurvaCapaTest {

	/** Espessura do traço da curva nos PDFs (empresa.html e diagnosticos.html). */
	private static final double TRACO = 4;

	/** Os índices possíveis no questionário de 9 perguntas: muitos líderes caem no mesmo. */
	private static final int[] QUESTIONARIO = { 0, 11, 22, 33, 44, 56, 67, 78, 89, 100 };

	private static Lider lider(int indice) {
		return new Lider(indice, indice >= 70 ? "ASCENSAO" : indice >= 40 ? "PLATO" : "TRAVADA");
	}

	private static List<Lider> lideres(int... indices) {
		return IntStream.of(indices).mapToObj(CurvaCapaTest::lider).toList();
	}

	private static List<Lider> repetir(int indice, int vezes) {
		return IntStream.range(0, vezes).mapToObj(i -> lider(indice)).toList();
	}

	private static List<Lider> espalhados(int quantos) {
		return lideres(IntStream.range(0, quantos).map(i -> (i * 37) % 101).toArray());
	}

	private static List<Lider> noQuestionario(int quantos) {
		int[] peso = { 5, 6, 4, 5, 7, 3, 6, 5, 8, 4, 2, 6, 9, 1, 0 };
		return lideres(IntStream.range(0, quantos).map(i -> QUESTIONARIO[peso[i % peso.length]]).toArray());
	}

	/** Quantos líderes em cada índice do questionário, do 0 ao 100. */
	private static List<Lider> porIndice(int... quantidades) {
		List<Lider> lista = new ArrayList<>();
		for (int i = 0; i < quantidades.length; i++) {
			lista.addAll(repetir(QUESTIONARIO[i], quantidades[i]));
		}
		return lista;
	}

	static List<Object[]> grupos() {
		return List.of(
				new Object[] { "grupo real", lideres(86, 86, 80, 80, 80, 76, 76, 72, 66, 61, 61, 61, 61, 54, 54, 54, 54, 44,
						44, 44, 38, 38), 54 },
				new Object[] { "um líder só", lideres(61), 61 },
				new Object[] { "Vale Norte (53)", porIndice(0, 3, 3, 7, 12, 7, 5, 10, 5, 1), 55 },
				new Object[] { "10 mil em curva normal", porIndice(40, 310, 820, 1480, 2210, 1990, 1620, 930, 460, 140), 52 },
				new Object[] { "10 mil quase todos num trecho", porIndice(3, 0, 12, 40, 9800, 120, 0, 20, 4, 1), 44 },
				new Object[] { "10 mil, todos com 4 dígitos", noQuestionario(15000), 50 },
				new Object[] { "120 mil, 5 dígitos", porIndice(12000, 12000, 12000, 12000, 12000, 12000, 12000, 12000,
						12000, 12000), 50 },
				new Object[] { "400 espalhados", espalhados(400), 50 },
				new Object[] { "200 com o mesmo índice", repetir(54, 200), 54 },
				new Object[] { "média muito alta", lideres(100, 100, 98, 97, 97, 95), 98 },
				new Object[] { "média zero", lideres(0, 0, 0, 2, 5), 1 },
				new Object[] { "todos no topo da subida", repetir(100, 30), 100 });
	}

	private static long quantidade(BolinhaNaCurva b) {
		return Long.parseLong(b.texto().replace(".", ""));
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("grupos")
	void bolinhasProporcionaisSemSobreporNemSairDoDesenho(String caso, List<Lider> grupo, int media) {
		CurvaGrupo curva = RelatorioEmpresaService.curva(grupo, media);
		var desenho = curva.desenho();
		List<BolinhaNaCurva> bolinhas = curva.bolinhas();

		// No máximo 10 bolinhas, e elas somam todos os líderes.
		long trechos = grupo.stream().map(l -> CurvaCarreira.trecho(l.indice())).distinct().count();
		assertThat(bolinhas).hasSize((int) trechos);
		assertThat(bolinhas.stream().mapToLong(CurvaCapaTest::quantidade).sum()).isEqualTo(grupo.size());

		var medidas = CurvaCarreira.medidas(desenho.largura(), desenho.altura());
		long maior = bolinhas.stream().mapToLong(CurvaCapaTest::quantidade).max().orElseThrow();
		double maiorRaio = bolinhas.stream().mapToDouble(BolinhaNaCurva::r).max().orElseThrow();
		for (int i = 0; i < bolinhas.size(); i++) {
			BolinhaNaCurva b = bolinhas.get(i);
			// Em cima do traço, dentro do desenho (embaixo da base vêm os rótulos Subida, Platô e Queda).
			assertThat(b.y()).as("%s: bolinha fora da curva", caso)
				.isCloseTo(CurvaCarreira.yNoX(desenho.largura(), desenho.altura(), b.x()), within(0.3));
			assertThat(b.x() - b.r()).as("%s: bolinha saindo pela esquerda", caso).isGreaterThanOrEqualTo(0);
			assertThat(b.x() + b.r()).as("%s: bolinha saindo pela direita", caso).isLessThanOrEqualTo(desenho.largura());
			assertThat(b.y() - b.r()).as("%s: bolinha saindo pelo alto", caso).isGreaterThanOrEqualTo(0);
			assertThat(b.y() + b.r()).as("%s: bolinha passando da base", caso).isLessThanOrEqualTo(desenho.base());
			assertThat(b.r()).as("%s: bolinha pequena demais", caso).isGreaterThanOrEqualTo(medidas.minimo() - 0.1);

			// A área acompanha a quantidade (as que pararam no mínimo têm o número ao lado).
			if (b.r() > medidas.minimo() + 0.1) {
				assertThat(b.r()).as("%s: bolinha fora de proporção", caso)
					.isCloseTo(maiorRaio * Math.sqrt((double) quantidade(b) / maior), within(0.25));
			}

			for (int j = i + 1; j < bolinhas.size(); j++) {
				BolinhaNaCurva o = bolinhas.get(j);
				assertThat(Math.hypot(b.x() - o.x(), b.y() - o.y())).as("%s: bolinhas encostando", caso)
					.isGreaterThanOrEqualTo(b.r() + o.r() + 1);
			}
		}
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("grupos")
	void numerosColadosNasBolinhasSemCobrirNada(String caso, List<Lider> grupo, int media) {
		CurvaGrupo curva = RelatorioEmpresaService.curva(grupo, media);
		var desenho = curva.desenho();
		EtiquetaMedia m = curva.media();
		double[] etiqueta = { m.x() - RelatorioEmpresaService.ETIQUETA_LARGURA / 2, m.y(),
				m.x() + RelatorioEmpresaService.ETIQUETA_LARGURA / 2, m.y() + RelatorioEmpresaService.ETIQUETA_ALTURA };
		List<BolinhaNaCurva> bolinhas = curva.bolinhas();

		// A curva bem amostrada, para medir a distância de cada número até o traço.
		List<double[]> traco = new ArrayList<>();
		for (double x = 10; x <= desenho.largura() - 10; x += 0.25) {
			traco.add(new double[] { x, CurvaCarreira.yNoX(desenho.largura(), desenho.altura(), x) });
		}

		List<double[]> caixas = new ArrayList<>();
		for (BolinhaNaCurva b : bolinhas) {
			var tamanho = CurvaCarreira.tamanhoDoNumero(b.texto(), RelatorioEmpresaService.FONTE_DO_NUMERO);
			double[] c = { b.numeroX() - tamanho.largura() / 2, b.numeroY() - tamanho.altura() / 2,
					b.numeroX() + tamanho.largura() / 2, b.numeroY() + tamanho.altura() / 2 };
			caixas.add(c);

			assertThat(c[0]).as("%s: número %s saindo pela esquerda", caso, b.texto()).isGreaterThanOrEqualTo(-0.1);
			assertThat(c[2]).as("%s: número %s saindo pela direita", caso, b.texto())
				.isLessThanOrEqualTo(desenho.largura() + 0.1);
			assertThat(c[1]).as("%s: número %s saindo pelo alto", caso, b.texto()).isGreaterThanOrEqualTo(-0.1);
			assertThat(c[3]).as("%s: número %s passando da base", caso, b.texto()).isLessThanOrEqualTo(desenho.base());

			// Colado na própria bolinha, para a leitura não confundir de quem é o número.
			assertThat(distancia(c, b.x(), b.y()) - b.r()).as("%s: número %s longe da bolinha", caso, b.texto())
				.isLessThanOrEqualTo(3 * 3 + tamanho.altura());

			for (BolinhaNaCurva o : bolinhas) {
				assertThat(distancia(c, o.x(), o.y())).as("%s: número %s em cima de uma bolinha", caso, b.texto())
					.isGreaterThan(o.r());
			}
			for (double[] ponto : traco) {
				assertThat(distancia(c, ponto[0], ponto[1])).as("%s: número %s em cima do traço", caso, b.texto())
					.isGreaterThanOrEqualTo(TRACO / 2);
			}
			assertThat(sobrepoem(c, etiqueta)).as("%s: número %s em cima da etiqueta da média", caso, b.texto()).isFalse();
			boolean naAlturaDaLinha = c[3] > m.linhaDe() && c[1] < m.linhaAte();
			boolean naLinha = c[0] < desenho.voce().x() && c[2] > desenho.voce().x();
			assertThat(naAlturaDaLinha && naLinha).as("%s: número %s em cima da linha da média", caso, b.texto()).isFalse();
		}
		for (int i = 0; i < caixas.size(); i++) {
			for (int j = i + 1; j < caixas.size(); j++) {
				assertThat(sobrepoem(caixas.get(i), caixas.get(j))).as("%s: números se cobrindo", caso).isFalse();
			}
		}
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("grupos")
	void etiquetaDaMediaLivreDaCurvaEDasBolinhas(String caso, List<Lider> grupo, int media) {
		CurvaGrupo curva = RelatorioEmpresaService.curva(grupo, media);
		var desenho = curva.desenho();
		EtiquetaMedia m = curva.media();
		double[] etiqueta = { m.x() - RelatorioEmpresaService.ETIQUETA_LARGURA / 2, m.y(),
				m.x() + RelatorioEmpresaService.ETIQUETA_LARGURA / 2, m.y() + RelatorioEmpresaService.ETIQUETA_ALTURA };

		assertThat(etiqueta[0]).isGreaterThanOrEqualTo(0);
		assertThat(etiqueta[2]).isLessThanOrEqualTo(desenho.largura());
		assertThat(etiqueta[3]).isLessThanOrEqualTo(desenho.base());
		for (BolinhaNaCurva b : curva.bolinhas()) {
			assertThat(distancia(etiqueta, b.x(), b.y())).as("%s: bolinha em cima da etiqueta", caso).isGreaterThan(b.r());
		}
		// Embaixo da curva, a etiqueta não pode cruzar a linha da curva.
		if (m.y() > 0) {
			for (double x = etiqueta[0]; x <= etiqueta[2]; x += 2) {
				assertThat(CurvaCarreira.yNoX(desenho.largura(), desenho.altura(), x))
					.as("%s: curva atravessando a etiqueta", caso)
					.isLessThan(etiqueta[1]);
			}
		}
	}

	@Test
	void naTelaOsLideresVaoSomadosPorIndiceEFaixa() {
		var somados = LideresNoIndice.somar(List.of(new Lider(56, "PLATO"), new Lider(11, "TRAVADA"),
				new Lider(56, "PLATO"), new Lider(89, "ASCENSAO"), new Lider(56, "PLATO")));

		assertThat(somados).containsExactly(new LideresNoIndice(11, "TRAVADA", 1), new LideresNoIndice(56, "PLATO", 3),
				new LideresNoIndice(89, "ASCENSAO", 1));
	}

	@Test
	void textoDoNumeroComPontoDeMilhar() {
		assertThat(CurvaCarreira.textoDaQuantidade(7)).isEqualTo("7");
		assertThat(CurvaCarreira.textoDaQuantidade(1250)).isEqualTo("1.250");
		assertThat(CurvaCarreira.textoDaQuantidade(120000)).isEqualTo("120.000");
	}

	/** Distância de um ponto até o retângulo {x0, y0, x1, y1} (zero se estiver dentro). */
	private static double distancia(double[] r, double x, double y) {
		double dx = Math.max(Math.max(r[0] - x, 0), x - r[2]);
		double dy = Math.max(Math.max(r[1] - y, 0), y - r[3]);
		return Math.hypot(dx, dy);
	}

	private static boolean sobrepoem(double[] a, double[] b) {
		return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
	}

}
