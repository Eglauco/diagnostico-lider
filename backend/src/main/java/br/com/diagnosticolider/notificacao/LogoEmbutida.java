package br.com.diagnosticolider.notificacao;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.empresa.LogomarcaService;
import br.com.diagnosticolider.notificacao.EmailSender.Anexo;
import br.com.diagnosticolider.notificacao.EmailSender.Mensagem;

/**
 * A logo da empresa e a nossa marca vão dentro do e-mail (imagem embutida, {@code cid:}), não por
 * endereço. O Outlook corporativo bloqueia imagem de fora até o leitor clicar em "Baixar imagens", e o
 * Gmail não alcança o localhost do desenvolvimento. Os templates continuam com o endereço (as prévias do
 * painel e do portal abrem no navegador); a troca acontece só na hora de enviar.
 */
@Component
class LogoEmbutida {

	private static final Logger log = LoggerFactory.getLogger(LogoEmbutida.class);

	/**
	 * A nossa marca nos templates: /marca/{nome}-email.png. Os arquivos saem do scripts/marca/gerar.mjs: os que vão no e-mail,
	 * em resources/marca; os que as prévias abrem, em frontend/public/marca.
	 */
	private static final Pattern DA_MARCA = Pattern.compile("(?<=src=\")/marca/([a-z]+)-email\\.png(?=\")");

	/** Lê o PNG de uma versão da logo (o {@link LogomarcaService}; nos testes, um mapa). */
	interface Leitor {

		Optional<byte[]> ler(Long empresaId, int versao);

	}

	private final Leitor logomarcas;

	/** O endereço que os templates usam: {urlPublica}/api/public/empresas/{id}/logo-v{versao}.png. */
	private final Pattern endereco;

	@Autowired
	LogoEmbutida(LogomarcaService logomarcas, AppProperties propriedades) {
		this(logomarcas::ler, propriedades.urlPublica());
	}

	LogoEmbutida(Leitor logomarcas, String urlPublica) {
		this.logomarcas = logomarcas;
		String base = urlPublica.replaceAll("/+$", "");
		this.endereco = Pattern.compile(Pattern.quote(base) + "/api/public/empresas/(\\d+)/logo-v(\\d+)\\.png");
	}

	/**
	 * Troca o endereço de cada imagem por {@code cid:} e a anexa como embutida. Se a logo não puder ser
	 * lida (bucket fora do ar), o endereço fica: o e-mail sai do mesmo jeito.
	 */
	Mensagem embutir(Mensagem mensagem) {
		Map<String, Anexo> lidas = new LinkedHashMap<>();
		String html = trocar(mensagem.html(), endereco, lidas, achou -> "logo-" + achou.group(1) + "-v" + achou.group(2),
				(achou, cid) -> daEmpresa(Long.parseLong(achou.group(1)), Integer.parseInt(achou.group(2)), cid));
		html = trocar(html, DA_MARCA, lidas, achou -> "marca-" + achou.group(1), (achou, cid) -> daMarca(achou.group(1), cid));
		List<Anexo> embutidas = lidas.values().stream().filter(Objects::nonNull).toList();
		if (embutidas.isEmpty()) {
			return mensagem;
		}
		List<Anexo> anexos = new ArrayList<>(embutidas);
		anexos.addAll(mensagem.anexos());
		return mensagem.com(mensagem.para(), mensagem.assunto(), html, anexos);
	}

	/** Cada endereço que o padrão acha vira o cid da imagem, lida uma vez só. */
	private static String trocar(String html, Pattern padrao, Map<String, Anexo> lidas, Function<MatchResult, String> cidDe,
			BiFunction<MatchResult, String, Anexo> ler) {
		return padrao.matcher(html).replaceAll(achou -> {
			String cid = cidDe.apply(achou);
			Anexo imagem = lidas.computeIfAbsent(cid, c -> ler.apply(achou, c));
			return Matcher.quoteReplacement(imagem == null ? achou.group() : "cid:" + cid);
		});
	}

	private Anexo daEmpresa(Long empresaId, int versao, String cid) {
		try {
			return logomarcas.ler(empresaId, versao).map(png -> new Anexo("logo.png", png, cid)).orElse(null);
		}
		catch (RuntimeException e) {
			log.warn("A logo {} não entrou no e-mail (vai pelo endereço): {}", cid, e.getMessage());
			return null;
		}
	}

	private static Anexo daMarca(String nome, String cid) {
		try (InputStream png = LogoEmbutida.class.getResourceAsStream("/marca/" + nome + "-email.png")) {
			return png == null ? null : new Anexo("lideranca-adulta.png", png.readAllBytes(), cid);
		}
		catch (IOException e) {
			log.warn("A marca {} não entrou no e-mail: {}", nome, e.getMessage());
			return null;
		}
	}

}
