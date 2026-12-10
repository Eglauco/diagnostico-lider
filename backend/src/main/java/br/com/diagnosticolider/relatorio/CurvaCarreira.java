package br.com.diagnosticolider.relatorio;

import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.function.DoubleUnaryOperator;
import java.util.stream.IntStream;
import java.util.stream.LongStream;

/**
 * A curva da carreira: sobe, estabiliza no platô e, se nada muda, começa a cair. Uma
 * segunda curva (tracejada) nasce no platô e representa o próximo salto.
 *
 * <p>É a mesma função usada no front (frontend/src/app/compartilhado/curva-carreira.ts):
 * se mudar aqui, mude lá, para o PDF e a tela mostrarem o mesmo desenho.
 */
public final class CurvaCarreira {

	/** Posição na curva (0–1) de quem tem índice 100 e de quem tem índice 0. */
	private static final double T_INDICE_100 = 0.28;

	private static final double T_INDICE_0 = 0.92;

	/** Altura máxima desenhada, com folga para a segunda curva passar do platô. */
	private static final double ALTURA_MAXIMA = 1.25;

	private static final int AMOSTRAS = 96;

	public record Ponto(double x, double y) {
	}

	public record Rotulo(String texto, double x, double y) {
	}

	public record Desenho(double largura, double altura, String curva, String proximaCurva, String area, Ponto voce,
			Rotulo subida, Rotulo plato, Rotulo queda, double base) {
	}

	private CurvaCarreira() {
	}

	static double altura(double t) {
		double subida = 1 / (1 + Math.exp(-11 * (t - 0.30)));
		double queda = t > 0.66 ? Math.pow((t - 0.66) / 0.34, 2) * 0.42 : 0;
		return subida - queda;
	}

	static double proxima(double t) {
		return 0.55 + 0.68 / (1 + Math.exp(-13 * (t - 0.80)));
	}

	/** Índice alto fica na subida; índice baixo, depois do platô, já perdendo altura. */
	public static double posicao(int indice) {
		return T_INDICE_0 - (indice / 100.0) * (T_INDICE_0 - T_INDICE_100);
	}

	private static final double MARGEM_X = 10;

	private static final double MARGEM_TOPO = 14;

	private static final double MARGEM_BASE = 26;

	private static DoubleUnaryOperator escalaX(double largura) {
		return t -> MARGEM_X + t * (largura - 2 * MARGEM_X);
	}

	private static DoubleUnaryOperator escalaY(double altura) {
		return v -> altura - MARGEM_BASE - (v / ALTURA_MAXIMA) * (altura - MARGEM_TOPO - MARGEM_BASE);
	}

	/** Onde um índice fica no desenho de {@link #desenhar}. */
	public static Ponto ponto(double largura, double altura, int indice) {
		return pontoEm(largura, altura, posicao(indice));
	}

	private static Ponto pontoEm(double largura, double altura, double t) {
		return new Ponto(escalaX(largura).applyAsDouble(t), escalaY(altura).applyAsDouble(altura(t)));
	}

	/** Onde a curva passa (y do desenho) num x qualquer: para pôr rótulos sem esbarrar nela. */
	public static double yNoX(double largura, double altura, double x) {
		double t = Math.clamp((x - MARGEM_X) / (largura - 2 * MARGEM_X), 0.0, 1.0);
		return escalaY(altura).applyAsDouble(altura(t));
	}

	public static Desenho desenhar(double largura, double altura, int indice) {
		double margemBase = MARGEM_BASE;
		DoubleUnaryOperator x = escalaX(largura);
		DoubleUnaryOperator y = escalaY(altura);

		String curva = caminho(0, 1, CurvaCarreira::altura, x, y);
		String proximaCurva = caminho(0.55, 1, CurvaCarreira::proxima, x, y);
		double base = altura - margemBase;
		String area = curva + " L%s %s L%s %s Z".formatted(num(x.applyAsDouble(1)), num(base), num(x.applyAsDouble(0)),
				num(base));

		double t = posicao(indice);
		var voce = new Ponto(x.applyAsDouble(t), y.applyAsDouble(altura(t)));
		double yRotulo = altura - 8;
		return new Desenho(largura, altura, curva, proximaCurva, area, voce,
				new Rotulo("Subida", x.applyAsDouble(0.24), yRotulo), new Rotulo("Platô", x.applyAsDouble(0.62), yRotulo),
				new Rotulo("Queda", x.applyAsDouble(0.92), yRotulo), base);
	}

	// O grupo na curva -----------------------------------------------------------

	/** O índice dividido em 10 trechos: de 0 a 9, de 10 a 19, … e de 90 a 100. */
	public static final int TRECHOS = 10;

	/** Em que trecho (0 a 9) fica um índice. */
	public static int trecho(int indice) {
		return Math.clamp(indice / 10, 0, TRECHOS - 1);
	}

	/** O meio do trecho na curva (0–1). */
	private static double posicaoDoTrecho(int trecho) {
		return posicao(trecho * 10 + 5);
	}

	/** Uma bolinha: todos os líderes de um trecho do índice, em cima da curva. */
	public record Bolinha(int trecho, long quantidade, double x, double y, double r) {
	}

	/**
	 * As medidas das bolinhas num desenho: a menor (abaixo disso ela para de diminuir, para continuar
	 * visível), a maior (quando sobra espaço em volta dela) e o vão mínimo entre duas.
	 */
	public record Medidas(double minimo, double maximo, double vao) {
	}

	/** O espaço que um número ocupa no desenho. */
	public record Tamanho(double largura, double altura) {
	}

	/**
	 * Um retângulo que os números deixam livre: a etiqueta da média, a linha dela e os números já
	 * colocados.
	 */
	public record Livre(double x, double y, double largura, double altura) {

		double distancia(double px, double py) {
			double dx = Math.max(Math.max(x - px, 0), px - (x + largura));
			double dy = Math.max(Math.max(y - py, 0), py - (y + altura));
			return Math.hypot(dx, dy);
		}

		boolean sobrepoe(Livre outro, double folga) {
			return x < outro.x + outro.largura + folga && outro.x < x + largura + folga
					&& y < outro.y + outro.altura + folga && outro.y < y + altura + folga;
		}

	}

	/** "7", "1.250": o número que vai ao lado da bolinha. */
	public static String textoDaQuantidade(long quantidade) {
		return NumberFormat.getIntegerInstance(Locale.of("pt", "BR")).format(quantidade);
	}

	/** O espaço que um número ocupa (com uma folga em volta) numa fonte desse tamanho. */
	public static Tamanho tamanhoDoNumero(String texto, double fonte) {
		double em = 0.4;
		for (char c : texto.toCharArray()) {
			em += c >= '0' && c <= '9' ? 0.6 : 0.3;
		}
		return new Tamanho(em * fonte, fonte);
	}

	/**
	 * Medidas proporcionais à distância entre o meio de dois trechos vizinhos. A maior bolinha tem o
	 * mesmo teto num grupo de 5 ou de 5 mil líderes (um grupo pequeno não ganha bolinhas gigantes) e
	 * respeita a altura do desenho, para o número ainda caber em cima dela.
	 */
	public static Medidas medidas(double largura, double altura) {
		DoubleUnaryOperator x = escalaX(largura);
		double espaco = x.applyAsDouble(posicaoDoTrecho(0)) - x.applyAsDouble(posicaoDoTrecho(1));
		return new Medidas(0.18 * espaco, Math.min(0.55 * espaco, 0.12 * altura), 0.15 * espaco);
	}

	/**
	 * O grupo na curva de {@link #desenhar}, seja de 5 ou de 10 mil líderes: uma bolinha por trecho do
	 * índice ({@code quantidades[trecho]}), em cima do traço, no meio do trecho, com a área proporcional
	 * à quantidade de líderes. A maior fica com o maior raio que couber sem encostar nas vizinhas;
	 * nenhuma fica menor que o mínimo (o número ao lado, de {@link #rotular}, diz quantos são). Trecho
	 * vazio não tem bolinha.
	 *
	 * <p>É a mesma conta da tela (bolinhasNaCurva, em curva-carreira.ts): mude as duas juntas.
	 */
	public static List<Bolinha> bolinhas(double largura, double altura, long[] quantidades, Medidas medidas) {
		long maior = LongStream.of(quantidades).max().orElse(0);
		List<Bolinha> cheias = new ArrayList<>();
		for (int t = 0; t < quantidades.length; t++) {
			if (quantidades[t] > 0) {
				Ponto p = pontoEm(largura, altura, posicaoDoTrecho(t));
				cheias.add(new Bolinha(t, quantidades[t], p.x(), p.y(), 0));
			}
		}
		double escala = medidas.maximo();
		while (escala > medidas.minimo() && encostam(cheias, escala, maior, medidas)) {
			escala *= 0.97;
		}
		double tamanho = escala;
		return cheias.stream()
			.map(b -> new Bolinha(b.trecho(), b.quantidade(), b.x(), b.y(),
					raio(b.quantidade(), tamanho, maior, medidas.minimo())))
			.toList();
	}

	private static double raio(long quantidade, double escala, long maior, double minimo) {
		return Math.max(minimo, escala * Math.sqrt((double) quantidade / maior));
	}

	private static boolean encostam(List<Bolinha> bolinhas, double escala, long maior, Medidas medidas) {
		for (int i = 0; i < bolinhas.size(); i++) {
			for (int j = i + 1; j < bolinhas.size(); j++) {
				Bolinha a = bolinhas.get(i);
				Bolinha b = bolinhas.get(j);
				double juntas = raio(a.quantidade(), escala, maior, medidas.minimo())
						+ raio(b.quantidade(), escala, maior, medidas.minimo());
				if (Math.hypot(a.x() - b.x(), a.y() - b.y()) < juntas + medidas.vao()) {
					return true;
				}
			}
		}
		return false;
	}

	/**
	 * Onde vai o número de cada bolinha (o centro do texto, na ordem das bolinhas): colado nela, do
	 * lado de fora da curva. Se ali ele esbarrar em outro número, numa bolinha, no traço, numa área
	 * {@code livre} ou na borda do desenho, vai para o lado de dentro e depois um pouco mais longe. A
	 * fila anda da esquerda para a direita: quando os números são largos (milhares), eles se alternam
	 * em cima e embaixo do traço.
	 *
	 * <p>É a mesma conta da tela (rotularBolinhas, em curva-carreira.ts): mude as duas juntas.
	 */
	public static List<Ponto> rotular(double largura, double altura, List<Bolinha> bolinhas, List<Tamanho> tamanhos,
			double vao, double traco, List<Livre> livres) {
		List<Ponto> linha = IntStream.rangeClosed(0, AMOSTRAS)
			.mapToObj(i -> pontoEm(largura, altura, (double) i / AMOSTRAS))
			.toList();
		double base = altura - MARGEM_BASE;
		List<Livre> tomadas = new ArrayList<>(livres);
		Ponto[] centros = new Ponto[bolinhas.size()];
		List<Integer> fila = IntStream.range(0, bolinhas.size())
			.boxed()
			.sorted(Comparator.comparingDouble(i -> bolinhas.get(i).x()))
			.toList();
		for (int i : fila) {
			Bolinha b = bolinhas.get(i);
			Tamanho tamanho = tamanhos.get(i);
			Ponto melhor = null;
			Livre caixaDoMelhor = null;
			int menosEsbarros = Integer.MAX_VALUE;
			for (Ponto centro : lugaresDoNumero(b, normal(largura, altura, posicaoDoTrecho(b.trecho())), tamanho, vao)) {
				var caixa = new Livre(centro.x() - tamanho.largura() / 2, centro.y() - tamanho.altura() / 2,
						tamanho.largura(), tamanho.altura());
				int esbarros = esbarros(caixa, largura, base, linha, bolinhas, tomadas, vao, traco);
				if (esbarros < menosEsbarros) {
					menosEsbarros = esbarros;
					melhor = centro;
					caixaDoMelhor = caixa;
				}
				if (esbarros == 0) {
					break;
				}
			}
			centros[i] = melhor;
			tomadas.add(caixaDoMelhor);
		}
		return List.of(centros);
	}

	/** A normal da curva em t, apontando para fora (para cima). */
	private static Ponto normal(double largura, double altura, double t) {
		Ponto a = pontoEm(largura, altura, t - 0.002);
		Ponto b = pontoEm(largura, altura, t + 0.002);
		double d = Math.hypot(b.x() - a.x(), b.y() - a.y());
		return new Ponto((b.y() - a.y()) / d, (a.x() - b.x()) / d);
	}

	/** Os lugares que o número tenta, na ordem: fora da curva, dentro, acima e abaixo; cada volta, uma fileira mais longe. */
	private static List<Ponto> lugaresDoNumero(Bolinha b, Ponto normal, Tamanho tamanho, double vao) {
		Ponto[] direcoes = { normal, new Ponto(-normal.x(), -normal.y()), new Ponto(0, -1), new Ponto(0, 1) };
		List<Ponto> lugares = new ArrayList<>();
		for (int fileira = 0; fileira < 4; fileira++) {
			for (Ponto d : direcoes) {
				// Até a borda da caixa do número, na direção d (para a caixa não encostar na bolinha).
				double alcance = Math.abs(d.x()) * tamanho.largura() / 2 + Math.abs(d.y()) * tamanho.altura() / 2;
				double distancia = b.r() + vao + alcance + fileira * (tamanho.altura() + vao);
				lugares.add(new Ponto(b.x() + d.x() * distancia, b.y() + d.y() * distancia));
			}
		}
		return lugares;
	}

	/** Em quanta coisa a caixa do número esbarra (a borda pesa mais: o número sairia cortado). */
	private static int esbarros(Livre caixa, double largura, double base, List<Ponto> linha, List<Bolinha> bolinhas,
			List<Livre> tomadas, double vao, double traco) {
		int esbarros = 0;
		if (caixa.x() < 0 || caixa.x() + caixa.largura() > largura || caixa.y() < 0
				|| caixa.y() + caixa.altura() > base - 2) {
			esbarros += 3;
		}
		for (Bolinha b : bolinhas) {
			if (caixa.distancia(b.x(), b.y()) < b.r() + vao / 2) {
				esbarros += 2;
			}
		}
		for (Livre tomada : tomadas) {
			if (caixa.sobrepoe(tomada, vao / 2)) {
				esbarros += 2;
			}
		}
		if (cruzaALinha(linha, caixa, traco / 2 + vao / 2)) {
			esbarros += 2;
		}
		return esbarros;
	}

	/** Algum trecho da curva passa pela caixa (aumentada da folga)? */
	private static boolean cruzaALinha(List<Ponto> linha, Livre c, double folga) {
		double x0 = c.x() - folga;
		double y0 = c.y() - folga;
		double x1 = c.x() + c.largura() + folga;
		double y1 = c.y() + c.altura() + folga;
		for (int i = 1; i < linha.size(); i++) {
			if (segmentoCruza(linha.get(i - 1), linha.get(i), x0, y0, x1, y1)) {
				return true;
			}
		}
		return false;
	}

	/** O segmento a–b passa pelo retângulo (x0, y0)–(x1, y1)? (recorte de Liang–Barsky) */
	private static boolean segmentoCruza(Ponto a, Ponto b, double x0, double y0, double x1, double y1) {
		double dx = b.x() - a.x();
		double dy = b.y() - a.y();
		double[] p = { -dx, dx, -dy, dy };
		double[] q = { a.x() - x0, x1 - a.x(), a.y() - y0, y1 - a.y() };
		double entra = 0;
		double sai = 1;
		for (int k = 0; k < 4; k++) {
			if (p[k] == 0) {
				if (q[k] < 0) {
					return false;
				}
				continue;
			}
			double r = q[k] / p[k];
			if (p[k] < 0) {
				if (r > sai) {
					return false;
				}
				entra = Math.max(entra, r);
			}
			else {
				if (r < entra) {
					return false;
				}
				sai = Math.min(sai, r);
			}
		}
		return true;
	}

	private static String caminho(double inicio, double fim, DoubleUnaryOperator funcao, DoubleUnaryOperator x,
			DoubleUnaryOperator y) {
		var sb = new StringBuilder();
		for (int i = 0; i <= AMOSTRAS; i++) {
			double t = inicio + (fim - inicio) * i / AMOSTRAS;
			sb.append(i == 0 ? "M" : " L")
				.append(num(x.applyAsDouble(t)))
				.append(' ')
				.append(num(y.applyAsDouble(funcao.applyAsDouble(t))));
		}
		return sb.toString();
	}

	private static String num(double valor) {
		return String.format(Locale.ROOT, "%.1f", valor);
	}

}
