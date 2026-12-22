package br.com.diagnosticolider.portal;

import java.time.Duration;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * O cookie do Portal do Líder: HttpOnly (o JavaScript não lê), SameSite=Lax e válido para /api
 * inteira (até 21/12/2026 a mesma conta também entrava na página do RH, em /api/acompanhar).
 * <p>
 * O app Liderança Adulta não usa cookie: manda o mesmo token no cabeçalho {@code Authorization: Bearer}. Quando o
 * cabeçalho vem, só ele vale (o cookie é ignorado), e o que iria para o cookie (um token novo, depois de trocar a
 * senha) sai no cabeçalho {@value #CABECALHO_DO_APP}, que o app guarda no cofre do aparelho.
 */
public final class CookiePortal {

	static final String NOME = "ACESSO_PORTAL";

	static final String CAMINHO = "/api";

	/** Onde o app recebe o token novo (o navegador recebe no cookie). */
	public static final String CABECALHO_DO_APP = "X-Acesso-Portal";

	private static final String BEARER = "Bearer ";

	private CookiePortal() {
	}

	public static String ler(HttpServletRequest request) {
		String doApp = doCabecalho(request);
		if (doApp != null) {
			return doApp.isBlank() ? null : doApp;
		}
		Cookie[] cookies = request.getCookies();
		if (cookies == null) {
			return null;
		}
		for (Cookie c : cookies) {
			if (NOME.equals(c.getName())) {
				return c.getValue();
			}
		}
		return null;
	}

	/** A chamada veio do app (com o token no cabeçalho Authorization). */
	public static boolean peloApp(HttpServletRequest request) {
		return doCabecalho(request) != null;
	}

	public static void gravar(HttpServletRequest request, HttpServletResponse response, String token) {
		if (peloApp(request)) {
			response.setHeader(CABECALHO_DO_APP, token);
			return;
		}
		response.addHeader(HttpHeaders.SET_COOKIE, cookie(request, token, PortalService.LEMBRAR).toString());
	}

	public static void apagar(HttpServletRequest request, HttpServletResponse response) {
		if (peloApp(request)) {
			return;
		}
		response.addHeader(HttpHeaders.SET_COOKIE, cookie(request, "", Duration.ZERO).toString());
	}

	/** O token do cabeçalho Authorization (vazio: veio "Bearer" sem token; null: sem o cabeçalho). */
	private static String doCabecalho(HttpServletRequest request) {
		String valor = request.getHeader(HttpHeaders.AUTHORIZATION);
		if (valor == null || !valor.regionMatches(true, 0, BEARER, 0, BEARER.length())) {
			return null;
		}
		return valor.substring(BEARER.length()).strip();
	}

	private static ResponseCookie cookie(HttpServletRequest request, String valor, Duration validade) {
		return ResponseCookie.from(NOME, valor)
			.httpOnly(true)
			.secure(request.isSecure())
			.sameSite("Lax")
			.path(CAMINHO)
			.maxAge(validade)
			.build();
	}

}
