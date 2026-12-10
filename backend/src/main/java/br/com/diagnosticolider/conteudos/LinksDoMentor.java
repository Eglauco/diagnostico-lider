package br.com.diagnosticolider.conteudos;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * Os links do perfil do mentor, conferidos e completos antes de ir ao banco. O portal abre cada um numa
 * aba nova, então só passa endereço da web (http ou https) e, no LinkedIn e no Instagram, só o da
 * própria rede. Quem cadastra pode colar o endereço inteiro, escrever sem o https:// ou, no Instagram,
 * só o @. Vazio continua vazio (o botão não aparece).
 */
final class LinksDoMentor {

	static final int MAXIMO = 300;

	/** O @ do Instagram: letras, números, ponto e sublinhado, até 30. */
	private static final Pattern PERFIL_DO_INSTAGRAM = Pattern.compile("[a-z0-9._]{1,30}");

	/** O final do endereço do LinkedIn (linkedin.com/in/{perfil}), escrito sozinho. */
	private static final Pattern PERFIL_DO_LINKEDIN = Pattern.compile("[\\p{L}\\p{N}-]{3,100}");

	private static final Pattern COM_ESQUEMA = Pattern.compile("(?i)^[a-z][a-z0-9+.-]*://.*");

	private static final Pattern DA_WEB = Pattern.compile("(?i)^https?://.*");

	/** Endereços do Instagram que não são de um perfil (um post, um reel, a busca…). */
	private static final Set<String> FORA_DO_PERFIL = Set.of("p", "reel", "reels", "tv", "explore", "stories", "accounts", "direct");

	private LinksDoMentor() {
	}

	/** "linkedin.com/in/fulana/?utm…" ou só "fulana" → "https://www.linkedin.com/in/fulana/". */
	static String linkedin(String valor) {
		String texto = limpo(valor);
		if (texto.isEmpty()) {
			return "";
		}
		if (PERFIL_DO_LINKEDIN.matcher(texto).matches()) {
			return "https://www.linkedin.com/in/" + texto + "/";
		}
		URI uri = endereco(texto, "O link do LinkedIn");
		if (!daRede(uri, "linkedin.com")) {
			throw new RegraNegocioException("O link do LinkedIn precisa ser um endereço do linkedin.com.");
		}
		String caminho = uri.getRawPath() == null ? "" : uri.getRawPath();
		if (caminho.isEmpty() || caminho.equals("/")) {
			throw new RegraNegocioException("Use o endereço do perfil no LinkedIn (linkedin.com/in/…).");
		}
		return tamanho("https://www.linkedin.com" + caminho, "O link do LinkedIn");
	}

	/** "@fulana", "fulana" ou "instagram.com/fulana/?igsh=…" → "https://www.instagram.com/fulana/". */
	static String instagram(String valor) {
		String texto = limpo(valor);
		if (texto.isEmpty()) {
			return "";
		}
		String minusculo = texto.toLowerCase(Locale.ROOT);
		String perfil;
		if (minusculo.contains("instagram.com") || minusculo.contains("/")) {
			URI uri = endereco(texto, "O link do Instagram");
			if (!daRede(uri, "instagram.com")) {
				throw new RegraNegocioException("O link do Instagram precisa ser um endereço do instagram.com.");
			}
			String[] partes = (uri.getPath() == null ? "" : uri.getPath()).split("/");
			perfil = partes.length > 1 ? partes[1].toLowerCase(Locale.ROOT) : "";
			if (perfil.isEmpty() || FORA_DO_PERFIL.contains(perfil)) {
				throw new RegraNegocioException("Use o endereço do perfil no Instagram (instagram.com/…), não o de um post.");
			}
		}
		else {
			perfil = minusculo.startsWith("@") ? minusculo.substring(1) : minusculo;
		}
		if (!PERFIL_DO_INSTAGRAM.matcher(perfil).matches()) {
			throw new RegraNegocioException("Escreva o @ do Instagram (letras, números, ponto e _) ou cole o endereço do perfil.");
		}
		return "https://www.instagram.com/" + perfil + "/";
	}

	/** "fulana.com.br" → "https://fulana.com.br". Só http e https. */
	static String site(String valor) {
		String texto = limpo(valor);
		if (texto.isEmpty()) {
			return "";
		}
		URI uri = endereco(texto, "O endereço do site");
		String esquema = uri.getScheme().toLowerCase(Locale.ROOT);
		String completo = DA_WEB.matcher(texto).matches() ? texto : "https://" + texto;
		return tamanho(esquema + completo.substring(esquema.length()), "O endereço do site");
	}

	/**
	 * O endereço como URI, com https:// na frente quando vier sem. Recusa outro esquema (javascript:,
	 * mailto:…), usuário e senha no endereço (que disfarçam o site de verdade) e host sem ponto.
	 */
	private static URI endereco(String texto, String rotulo) {
		if (COM_ESQUEMA.matcher(texto).matches() && !DA_WEB.matcher(texto).matches()) {
			throw new RegraNegocioException(rotulo + " precisa começar com https://.");
		}
		URI uri;
		try {
			uri = new URI(DA_WEB.matcher(texto).matches() ? texto : "https://" + texto);
		}
		catch (URISyntaxException e) {
			throw new RegraNegocioException(rotulo + " não é um endereço válido. Confira se não há espaços no meio.");
		}
		String host = uri.getHost();
		if (host == null || !host.contains(".") || host.startsWith(".") || host.endsWith(".") || uri.getRawUserInfo() != null) {
			throw new RegraNegocioException(rotulo + " não é um endereço válido. Confira o que vem depois do https://.");
		}
		return uri;
	}

	private static boolean daRede(URI uri, String dominio) {
		String host = uri.getHost().toLowerCase(Locale.ROOT);
		return host.equals(dominio) || host.endsWith("." + dominio);
	}

	private static String tamanho(String endereco, String rotulo) {
		if (endereco.length() > MAXIMO) {
			throw new RegraNegocioException(rotulo + " ficou longo demais. Use até " + MAXIMO + " caracteres.");
		}
		return endereco;
	}

	private static String limpo(String valor) {
		return valor == null ? "" : valor.strip();
	}

}
