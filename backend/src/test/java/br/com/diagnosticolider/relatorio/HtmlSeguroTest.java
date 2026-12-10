package br.com.diagnosticolider.relatorio;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/**
 * A página do relatório do líder chega do navegador e abre no Chrome do servidor: só pode ficar texto,
 * tabelas e estilo, sem nada que rode código ou busque um endereço.
 */
class HtmlSeguroTest {

	@Test
	void mantemOQueORelatorioUsa() {
		String html = """
				<div class="relatorio-impresso" _nghost-ng-c123=""><header class="topo" _ngcontent-ng-c123="">
				<h1 class="nome">Raquel Siqueira</h1></header><!--container-->
				<ol class="passos"><li class="passo" data-tom="alta"><span class="passo-tag">Agora</span></li></ol>
				<div class="semana"><span class="barra" style="height: 37.5px;"></span></div>
				<table class="calor"><tbody><tr><th scope="row">Seg</th>
				<td style="background: color-mix(in oklab, rgb(31, 138, 91) 58%, rgb(245, 248, 246));"></td>
				<td colspan="5"><span class="resultado" data-resultado="bom">Aprovado</span></td></tr></tbody></table></div>""";

		String limpo = HtmlSeguro.limparHtml(html);

		assertThat(limpo).contains("<div class=\"relatorio-impresso\"><header class=\"topo\">", "<h1 class=\"nome\">Raquel Siqueira</h1>")
			.contains("<li class=\"passo\" data-tom=\"alta\">")
			.contains("style=\"height: 37.5px;\"")
			.contains("style=\"background: color-mix(in oklab, rgb(31, 138, 91) 58%, rgb(245, 248, 246));\"")
			.contains("<th scope=\"row\">Seg</th>")
			.contains("<td colspan=\"5\"><span class=\"resultado\" data-resultado=\"bom\">Aprovado</span>")
			.doesNotContain("_ngcontent", "_nghost", "<!--");
	}

	@Test
	void tiraOQueRodaCodigoOuBuscaAlgoFora() {
		String html = """
				<p onclick="alert(1)" class="frase">Texto</p><script>fetch('http://169.254.169.254/')</script>
				<img src="http://interno/foto.png" onerror="alert(1)"><iframe src="file:///etc/passwd"></iframe>
				<link rel="stylesheet" href="http://interno/a.css"><style>body{background:url(http://interno/)}</style>
				<a href="javascript:alert(1)">link</a><svg><image href="http://interno/x.svg"/></svg>
				<meta http-equiv="refresh" content="0;url=http://interno/"><object data="http://interno/"></object>
				<span style="background: url(http://interno/x.png)">a</span><span style="background-image: image-set('x.png' 1x)">b</span>
				<span style="color: red\\;background:url(x)">c</span><span class="ok&quot; onload=&quot;x">d</span>""";

		String limpo = HtmlSeguro.limparHtml(html);

		assertThat(limpo).contains("<p class=\"frase\">Texto</p>", "link", "<span>a</span>", "<span>b</span>", "<span>c</span>",
				"<span>d</span>")
			.doesNotContain("onclick", "script", "fetch", "169.254", "img", "onerror", "iframe", "passwd", "link rel", "style>",
					"href", "javascript", "svg", "image", "meta", "refresh", "object", "url(", "onload");
	}

	@Test
	void aceitaAFolhaDoRelatorioSemOsComentarios() {
		String css = """
				/* O relatório do líder em A4 (url(fica) só no comentário). */
				.relatorio-impresso { color: #0f2b26; font-family: var(--font-sans); }
				.passo[data-tom='alta'] { --tom: #c2364b; }
				.passos > li + li { margin-top: 8px; }
				@media print { .topo { break-after: avoid; } }""";

		assertThat(HtmlSeguro.limparCss(css)).doesNotContain("/*", "url(")
			.contains(".passo[data-tom='alta'] { --tom: #c2364b; }", ".passos > li + li", "@media print");
	}

	@Test
	void recusaAFolhaQueBuscaAlgoForaOuFechaOEstilo() {
		assertThat(HtmlSeguro.limparCss(".a { background: url(http://interno/) }")).isNull();
		assertThat(HtmlSeguro.limparCss(".a { background: URL ( 'http://interno/' ) }")).isNull();
		assertThat(HtmlSeguro.limparCss("@import 'http://interno/a.css';")).isNull();
		assertThat(HtmlSeguro.limparCss(".a { background-image: -webkit-image-set('x.png' 1x) }")).isNull();
		assertThat(HtmlSeguro.limparCss("@font-face { font-family: X; src: local(Arial) }")).isNull();
		assertThat(HtmlSeguro.limparCss(".a { background: \\75 rl(http://interno/) }")).isNull();
		assertThat(HtmlSeguro.limparCss(".a { color: red } </style><script>alert(1)</script>")).isNull();
		assertThat(HtmlSeguro.limparCss(".a { background: u/**/rl(http://interno/) }")).isNull();
	}

}
