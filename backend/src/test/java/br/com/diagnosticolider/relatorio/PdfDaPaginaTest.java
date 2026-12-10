package br.com.diagnosticolider.relatorio;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/** O documento que vai para o Chrome: o papel e as fontes daqui, o corpo e o estilo limpos. */
class PdfDaPaginaTest {

	private static PaginaParaPdf pagina(String titulo, String rodape, String css) {
		return new PaginaParaPdf(titulo, rodape, "<div class=\"relatorio-impresso\"><p>Oi</p><script>alert(1)</script></div>", css);
	}

	@Test
	void montaAFolhaComPapelFontesEOCorpoLimpo() {
		String html = PdfDaPagina.documento(pagina("Relatório - Ana <Lima> - 2026-12-07", "Relatório de Ana · Vale Norte",
				".relatorio-impresso { color: #0f2b26 }"));

		assertThat(html).startsWith("<!doctype html><html lang=\"pt-BR\">")
			.contains("<title>Relatório - Ana &lt;Lima")
			.doesNotContain("<Lima>")
			.contains("@font-face { font-family: 'Instrument Sans'", "--font-display: 'Bricolage Grotesque'")
			.contains("@page { size: A4; margin: 14mm 13mm 15mm; @bottom-left { content: \"Relatório de Ana · Vale Norte\";")
			.contains("counter(page) \" de \" counter(pages)")
			.contains("<style>.relatorio-impresso { color: #0f2b26 }</style>")
			.contains("<body><div class=\"relatorio-impresso\"><p>Oi</p></div></body>")
			.doesNotContain("<script>", "alert");
	}

	@Test
	void oRodapeNaoSaiDoTextoNemFechaOEstilo() {
		assertThat(PdfDaPagina.textoCss("Ana \"A\" \\ Lima</style>\n · Vale")).isEqualTo("\"Ana \\\"A\\\" \\\\ Lima\\3c /style>  · Vale\"");
	}

	@Test
	void recusaOEstiloQueBuscaAlgoFora() {
		assertThatThrownBy(() -> PdfDaPagina.documento(pagina("Relatório", "Rodapé", ".a { background: url(http://interno/) }")))
			.isInstanceOf(RegraNegocioException.class);
	}

	@Test
	void oNomeDoArquivoVemDoTitulo() {
		assertThat(PdfDaPagina.nomeDoArquivo("Relatório - Raquel Siqueira - 2026-12-07")).isEqualTo("relatorio-raquel-siqueira-2026-12-07.pdf");
		assertThat(PdfDaPagina.nomeDoArquivo("···")).isEqualTo("relatorio.pdf");
	}

}
