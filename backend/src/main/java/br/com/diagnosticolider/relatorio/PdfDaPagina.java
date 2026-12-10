package br.com.diagnosticolider.relatorio;

import java.text.Normalizer;
import java.util.Locale;

import org.jsoup.nodes.Entities;
import org.springframework.stereotype.Service;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * Converte em PDF uma página que o navegador já montou ({@link PaginaParaPdf}), como o relatório do
 * líder: o arquivo sai igual ao da impressão, sem montar o layout de novo aqui. O servidor põe o papel
 * (A4, com o rodapé e "Página 1 de 3" em cada folha), as fontes embutidas e o básico que o site tem
 * antes do CSS da página (o reset do Tailwind); o corpo e o estilo passam por {@link HtmlSeguro}.
 */
@Service
public class PdfDaPagina {

	/** O nome e o conteúdo do PDF gerado. */
	public record Arquivo(String nome, byte[] conteudo) {
	}

	/** As fontes do site com o nome que elas têm aqui ({@link FontesEmbutidas}) e o reset do Tailwind. */
	private static final String BASE = """
			:root { --font-sans: 'Instrument Sans', ui-sans-serif, system-ui, sans-serif;
			  --font-display: 'Bricolage Grotesque', ui-sans-serif, system-ui, sans-serif; }
			*, ::before, ::after { box-sizing: border-box; margin: 0; padding: 0; border: 0 solid; }
			html { line-height: 1.5; -webkit-text-size-adjust: 100%; font-family: var(--font-sans); }
			body { background: #fff; }
			h1, h2, h3, h4, h5, h6 { font-size: inherit; font-weight: inherit; }
			b, strong { font-weight: bolder; }
			small { font-size: 80%; }
			ol, ul, menu { list-style: none; }
			table { text-indent: 0; border-color: inherit; border-collapse: collapse; }
			""";

	private static final String LETRA_DO_RODAPE = "font: 500 8pt 'Instrument Sans', sans-serif; color: #4A635C;";

	private final PdfRenderer renderer;

	PdfDaPagina(PdfRenderer renderer) {
		this.renderer = renderer;
	}

	public Arquivo gerar(PaginaParaPdf pagina) {
		return new Arquivo(nomeDoArquivo(pagina.titulo()), renderer.renderizar(documento(pagina)));
	}

	/** O documento que vai para o Chrome; o CSS que buscaria algo fora é recusado. */
	static String documento(PaginaParaPdf pagina) {
		String css = HtmlSeguro.limparCss(pagina.css());
		if (css == null) {
			throw new RegraNegocioException("O estilo da página não pode ir para o PDF. Atualize a página e tente de novo.");
		}
		return "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\"><title>"
				+ Entities.escape(pagina.titulo().strip()) + "</title><style>" + FontesEmbutidas.CSS + BASE
				+ papel(pagina.rodape()) + "</style><style>" + css + "</style></head><body>"
				+ HtmlSeguro.limparHtml(pagina.html()) + "</body></html>";
	}

	/** A4, com as margens da impressão do site, o rodapé à esquerda e a página à direita. */
	private static String papel(String rodape) {
		return "@page { size: A4; margin: 14mm 13mm 15mm; @bottom-left { content: " + textoCss(rodape) + "; "
				+ LETRA_DO_RODAPE + " } @bottom-right { content: \"Página \" counter(page) \" de \" counter(pages); "
				+ LETRA_DO_RODAPE + " } }\n";
	}

	/** Um texto entre aspas no CSS: aspas e barra escapadas, sem quebra de linha e sem fechar o &lt;style&gt;. */
	static String textoCss(String texto) {
		var css = new StringBuilder("\"");
		texto.strip().codePoints().forEach(c -> {
			if (c == '"' || c == '\\') {
				css.append('\\').appendCodePoint(c);
			}
			else if (c == '<') {
				css.append("\\3c ");
			}
			else if (Character.isISOControl(c)) {
				css.append(' ');
			}
			else {
				css.appendCodePoint(c);
			}
		});
		return css.append('"').toString();
	}

	/** "Relatório - Raquel Siqueira - 2026-12-07" → "relatorio-raquel-siqueira-2026-12-07.pdf". */
	static String nomeDoArquivo(String titulo) {
		String base = Normalizer.normalize(titulo, Normalizer.Form.NFD)
			.replaceAll("\\p{M}", "")
			.toLowerCase(Locale.ROOT)
			.replaceAll("[^a-z0-9]+", "-")
			.replaceAll("(^-|-$)", "");
		return (base.isEmpty() ? "relatorio" : base) + ".pdf";
	}

}
