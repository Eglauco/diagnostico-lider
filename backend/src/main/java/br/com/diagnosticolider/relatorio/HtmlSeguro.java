package br.com.diagnosticolider.relatorio;

import java.util.Locale;
import java.util.regex.Pattern;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Attribute;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.safety.Cleaner;
import org.jsoup.safety.Safelist;

/**
 * A página que o navegador manda para virar PDF ({@link PaginaParaPdf}) passa por aqui antes de abrir no
 * Chrome do servidor. Fica só o que um relatório usa: texto, títulos, listas e tabelas, com classe,
 * data-* e estilo. Sai tudo o que roda código ou busca algo fora (script, imagem, link, iframe, SVG,
 * formulário, atributos on*, url() e @import no estilo), então o Chrome não executa nada nem acessa
 * endereço nenhum.
 */
final class HtmlSeguro {

	/** Classes, data-*, scope e aria-hidden: palavras simples. */
	private static final Pattern PALAVRAS = Pattern.compile("[\\w -]{0,300}");

	private static final Pattern NUMERO = Pattern.compile("\\d{1,3}");

	private static final Pattern DATA = Pattern.compile("data-[a-z0-9-]{1,40}");

	/** O estilo de um elemento (altura de uma barra, cor de um selo): sem aspas nem barra invertida. */
	private static final Pattern ESTILO = Pattern.compile("[\\w\\s#%.,():;/+*-]{0,1000}");

	/**
	 * O que, no CSS, busca algo fora (url(), image-set(), src(), @import, fontes de fora), roda código
	 * (expression(), javascript:) ou fecha o &lt;style&gt; (&lt;). A barra invertida fica de fora porque
	 * escreveria tudo isso de outro jeito.
	 */
	private static final Pattern PERIGOSO = Pattern.compile(
			"url\\s*\\(|image-set|image\\s*\\(|src\\s*\\(|@import|@font-face|expression\\s*\\(|javascript:|\\\\|<");

	private static final Pattern COMENTARIO = Pattern.compile("/\\*.*?\\*/", Pattern.DOTALL);

	private static final Safelist PERMITIDO = new SafelistDoRelatorio()
		.addTags("b", "br", "caption", "col", "colgroup", "dd", "div", "dl", "dt", "em", "footer", "h1", "h2", "h3",
				"h4", "header", "i", "li", "ol", "p", "section", "small", "span", "strong", "table", "tbody", "td",
				"tfoot", "th", "thead", "tr", "ul")
		.addAttributes(":all", "class", "style", "aria-hidden")
		.addAttributes("td", "colspan", "rowspan")
		.addAttributes("th", "colspan", "rowspan", "scope");

	private HtmlSeguro() {
	}

	/** O corpo da página só com o permitido (o resto sai, com o conteúdo de script e style). */
	static String limparHtml(String html) {
		Document limpo = new Cleaner(PERMITIDO).clean(Jsoup.parseBodyFragment(html));
		limpo.outputSettings().prettyPrint(false);
		return limpo.body().html();
	}

	/** A folha de estilo sem os comentários, ou null se ela busca algo fora ou fecha o &lt;style&gt;. */
	static String limparCss(String css) {
		String semComentarios = COMENTARIO.matcher(css).replaceAll("");
		return perigoso(semComentarios) ? null : semComentarios;
	}

	private static boolean perigoso(String css) {
		return PERIGOSO.matcher(css.toLowerCase(Locale.ROOT)).find();
	}

	private static boolean valorSeguro(String chave, String valor) {
		return switch (chave) {
			case "style" -> ESTILO.matcher(valor).matches() && !perigoso(valor);
			case "colspan", "rowspan" -> NUMERO.matcher(valor).matches();
			default -> PALAVRAS.matcher(valor).matches();
		};
	}

	/** A lista do Jsoup, mais os data-* (data-tom, data-resultado...) e a conferência de cada valor. */
	private static final class SafelistDoRelatorio extends Safelist {

		@Override
		public boolean isSafeAttribute(String tag, Element elemento, Attribute atributo) {
			String chave = atributo.getKey().toLowerCase(Locale.ROOT);
			boolean conhecido = DATA.matcher(chave).matches() || super.isSafeAttribute(tag, elemento, atributo);
			return conhecido && valorSeguro(chave, atributo.getValue());
		}

	}

}
