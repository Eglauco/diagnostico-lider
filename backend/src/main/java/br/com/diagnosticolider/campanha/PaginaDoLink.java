package br.com.diagnosticolider.campanha;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import br.com.diagnosticolider.compartilhado.CascaDoSite;
import br.com.diagnosticolider.relatorio.PreviaLinkService;

/**
 * O HTML do site com o título e as tags de prévia (Open Graph) de um link: quem monta a prévia no
 * WhatsApp, LinkedIn, Telegram ou iMessage não roda JavaScript, só lê essas tags.
 */
@Component
public class PaginaDoLink {

	/** O título e as tags da página inicial: saem, e entram os do link pedido. */
	private static final Pattern DA_PAGINA_INICIAL = Pattern.compile(
			"\\s*(?:<title>[^<]*</title>|<meta\\s+(?:property=\"og:[^\"]*\"|name=\"(?:description|twitter:[^\"]*)\")[^>]*>)",
			Pattern.CASE_INSENSITIVE);

	private volatile String cascaSemTags;

	/** A página com as tags; 404 em desenvolvimento, quando quem serve o front é o "ng serve". */
	public ResponseEntity<String> responder(String tags) {
		String casca = cascaSemTags();
		if (casca == null) {
			return ResponseEntity.notFound().build();
		}
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noCache())
			.contentType(new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8))
			.body(casca.replace("</head>", tags + "</head>"));
	}

	public static String caminhoImagem(String codigo, String versao) {
		return "/api/public/campanhas/" + codigo + "/previa-" + versao + ".jpg";
	}

	/** O título da aba e as tags Open Graph e do X/Twitter. Sem imagem quando o link não existe. */
	public static String tags(String endereco, String titulo, String descricao, String empresa, String imagem) {
		return tags(endereco, titulo, descricao, empresa, imagem, "Liderança Adulta");
	}

	/** As mesmas tags, com outro nome de site (o certificado é do Portal do Líder). */
	public static String tags(String endereco, String titulo, String descricao, String empresa, String imagem,
			String site) {
		var sb = new StringBuilder("\n  <title>").append(escapado(titulo)).append("</title>\n");
		meta(sb, "name", "description", descricao);
		meta(sb, "property", "og:site_name", site);
		meta(sb, "property", "og:locale", "pt_BR");
		meta(sb, "property", "og:type", "website");
		meta(sb, "property", "og:url", endereco);
		meta(sb, "property", "og:title", titulo);
		meta(sb, "property", "og:description", descricao);
		meta(sb, "name", "twitter:title", titulo);
		meta(sb, "name", "twitter:description", descricao);
		if (imagem != null) {
			String alt = "A curva da carreira (subida, platô e queda) com a pergunta: você está aqui?"
					+ (empresa == null ? "" : " Convite de " + empresa + ".");
			meta(sb, "property", "og:image", imagem);
			meta(sb, "property", "og:image:secure_url", imagem);
			meta(sb, "property", "og:image:type", "image/jpeg");
			meta(sb, "property", "og:image:width", String.valueOf(PreviaLinkService.LARGURA));
			meta(sb, "property", "og:image:height", String.valueOf(PreviaLinkService.ALTURA));
			meta(sb, "property", "og:image:alt", alt);
			meta(sb, "name", "twitter:card", "summary_large_image");
			meta(sb, "name", "twitter:image", imagem);
		}
		return sb.toString();
	}

	private static void meta(StringBuilder sb, String atributo, String nome, String conteudo) {
		sb.append("  <meta ")
			.append(atributo)
			.append("=\"")
			.append(nome)
			.append("\" content=\"")
			.append(escapado(conteudo))
			.append("\">\n");
	}

	private static String escapado(String texto) {
		return HtmlUtils.htmlEscape(texto, StandardCharsets.UTF_8.name());
	}

	private String cascaSemTags() {
		String atual = cascaSemTags;
		if (atual == null && CascaDoSite.ARQUIVO.exists()) {
			try {
				atual = DA_PAGINA_INICIAL.matcher(CascaDoSite.ARQUIVO.getContentAsString(StandardCharsets.UTF_8)).replaceAll("");
				cascaSemTags = atual;
			}
			catch (IOException e) {
				throw new UncheckedIOException(e);
			}
		}
		return atual;
	}

}
