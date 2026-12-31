package br.com.diagnosticolider.conteudos;

import java.util.Arrays;
import java.util.List;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * Onde a imagem de um conteúdo aparece. Cada lugar tem a sua, no tamanho exato dele: é a medida que o designer recebe. O painel repete estas
 * medidas em admin/conteudos/imagens-do-conteudo.ts e manda cada imagem já pronta, um JPEG por largura: mude nos dois (o
 * ImagensDoConteudoTest compara).
 */
enum LugarDaImagem {

	/**
	 * Deitado (16:9): as fileiras e as grades do site, o alto da página do conteúdo e as listas. É a imagem que todo conteúdo precisa ter: onde
	 * falta outra, a tela corta esta, e a versão antiga do app corta sempre: o foco é onde a medida do designer pede a pessoa, do meio para a
	 * direita e com o rosto na metade de cima. Na S3, ela continua com o nome de antes, "capa".
	 */
	CARTAO("cartao", "capa", "imagem do cartão", 1920, 1080, List.of(640, 1280, 1920), 70, 25),

	/** Em pé (5:7): as fileiras e as grades do app e as numeradas do site. */
	POSTER("poster", "poster", "imagem do pôster", 1000, 1400, List.of(480, 1000), 50, 50),

	/** Bem largo (21:9): o alto do Início no computador e no tablet deitado. Numa janela baixa, a tela corta mais embaixo do que em cima. */
	DESTAQUE_LARGO("destaque-largo", "destaque-largo", "imagem do destaque no computador", 2560, 1080, List.of(1280, 1920, 2560), 50, 20),

	/** Em pé (4:5): o alto do Início no celular. O que não couber some embaixo, atrás do texto. */
	DESTAQUE_EM_PE("destaque-em-pe", "destaque-em-pe", "imagem do destaque no celular", 1080, 1350, List.of(750, 1080), 50, 0);

	/** O quanto a proporção de uma imagem pode fugir da do lugar: só o arredondamento de um corte feito à mão. */
	private static final double FOLGA = 0.01;

	private final String codigo;

	private final String arquivo;

	private final String nome;

	private final int largura;

	private final int altura;

	private final List<Integer> larguras;

	private final int focoX;

	private final int focoY;

	LugarDaImagem(String codigo, String arquivo, String nome, int largura, int altura, List<Integer> larguras, int focoX, int focoY) {
		this.codigo = codigo;
		this.arquivo = arquivo;
		this.nome = nome;
		this.largura = largura;
		this.altura = altura;
		this.larguras = larguras;
		this.focoX = focoX;
		this.focoY = focoY;
	}

	static LugarDaImagem de(String codigo) {
		return Arrays.stream(values()).filter(l -> l.codigo.equals(codigo)).findFirst()
			.orElseThrow(() -> new RegraNegocioException("Não conhecemos esse lugar de imagem."));
	}

	/** Como o painel chama o lugar no endereço da API ("destaque-largo"). */
	String codigo() {
		return codigo;
	}

	/** O começo do nome do arquivo na S3 e da chave da imagem no catálogo. */
	String arquivo() {
		return arquivo;
	}

	/** O nome numa frase ("imagem do pôster"). */
	String nome() {
		return nome;
	}

	int largura() {
		return largura;
	}

	int altura() {
		return altura;
	}

	/** As larguras guardadas de cada imagem, da menor para a maior: a tela pede a que basta para ela. */
	List<Integer> larguras() {
		return larguras;
	}

	/** O ponto (0 a 100) que fica à vista quando o espaço da tela não tem a proporção exata. */
	int focoX() {
		return focoX;
	}

	int focoY() {
		return focoY;
	}

	/** Se uma imagem deste tamanho tem a proporção do lugar. */
	boolean aceita(int largura, int altura) {
		return altura > 0 && Math.abs((double) largura * this.altura / ((double) altura * this.largura) - 1) <= FOLGA;
	}

}
