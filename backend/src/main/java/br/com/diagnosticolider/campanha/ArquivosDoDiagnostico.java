package br.com.diagnosticolider.campanha;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Queue;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.CascaDoSite;

/**
 * Os arquivos que a tela do diagnóstico usa, já avisados no HTML dela. Sem o aviso, o navegador descobre um de cada vez (o principal,
 * depois o da tela, depois os que ela usa), e cada descoberta é uma ida e volta ao servidor: na primeira visita, mais de meio segundo de
 * espera para quem vem da página inicial, que mora em outro servidor, ou do link de uma empresa.
 *
 * <p>Os nomes mudam a cada build, por isso saem dos próprios arquivos. Se o build mudar de forma e a tela não for achada, a página sai
 * sem o aviso e abre do mesmo jeito, só mais devagar.
 */
@Component
class ArquivosDoDiagnostico {

	private static final Logger log = LoggerFactory.getLogger(ArquivosDoDiagnostico.class);

	private static final Pattern PRINCIPAL = Pattern.compile("<script src=\"(main-[\\w-]{8}\\.js)\"");

	/** No principal: {path:`diagnostico`,title:`…`,loadComponent:()=>import(`./chunk-BdFUChHv.js`)…}. */
	private static final Pattern DA_TELA = Pattern
		.compile("path:[\"'`]diagnostico[\"'`][^{}]*?import\\([\"'`]\\./(chunk-[\\w-]{8}\\.js)[\"'`]\\)");

	/** Em cada arquivo: import{a as b}from"./chunk-dAT66HOu.js". O import(…) fica de fora: ele só é pedido depois. */
	private static final Pattern USADO = Pattern.compile("(?:from|import)\\s*[\"'`]\\./(chunk-[\\w-]{8}\\.js)[\"'`]");

	/** Os arquivos do jar não mudam enquanto o servidor roda: a lista é montada uma vez. */
	private volatile String avisos;

	/** As tags para o "head" (vazio em desenvolvimento, quando quem serve o site é o "ng serve"). */
	String avisos() {
		String prontos = avisos;
		if (prontos == null) {
			prontos = avisos(CascaDoSite.ARQUIVO);
			avisos = prontos;
		}
		return prontos;
	}

	static String avisos(Resource casca) {
		if (!casca.exists()) {
			return "";
		}
		var tags = new StringBuilder();
		try {
			daTela(casca).forEach(arquivo -> tags.append("  <link rel=\"modulepreload\" href=\"/").append(arquivo).append("\">\n"));
		}
		catch (IOException e) {
			log.warn("Não consegui ler os arquivos do build", e);
		}
		if (tags.isEmpty()) {
			log.warn("Não achei os arquivos da tela do diagnóstico no build: a página sai sem o aviso e abre mais devagar.");
		}
		return tags.toString();
	}

	private static Set<String> daTela(Resource casca) throws IOException {
		String principal = primeiro(PRINCIPAL, texto(casca));
		String daTela = principal == null ? null : primeiro(DA_TELA, vizinho(casca, principal));
		if (daTela == null) {
			return Set.of();
		}
		// O principal vai na frente: a tela só começa a ser montada com ele, e é o maior.
		Set<String> achados = new LinkedHashSet<>(List.of(principal, daTela));
		Queue<String> aLer = new ArrayDeque<>(achados);
		while (!aLer.isEmpty()) {
			Matcher usados = USADO.matcher(vizinho(casca, aLer.remove()));
			while (usados.find()) {
				if (achados.add(usados.group(1))) {
					aLer.add(usados.group(1));
				}
			}
		}
		return achados;
	}

	private static String primeiro(Pattern padrao, String texto) {
		Matcher m = padrao.matcher(texto);
		return m.find() ? m.group(1) : null;
	}

	/** O texto de outro arquivo da mesma pasta. */
	private static String vizinho(Resource casca, String nome) throws IOException {
		return texto(casca.createRelative(nome));
	}

	private static String texto(Resource arquivo) throws IOException {
		return arquivo.getContentAsString(StandardCharsets.UTF_8);
	}

}
