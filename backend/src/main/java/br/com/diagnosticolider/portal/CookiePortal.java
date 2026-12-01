package br.com.diagnosticolider.portal;

import java.time.Duration;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * O cookie do Portal do Líder: HttpOnly (o JavaScript não lê), SameSite=Lax e válido para /api
 * inteira, porque a mesma conta também entra na página do RH (/api/acompanhar), sem pedir de novo.
 */
public final class CookiePortal {

	static final String NOME = "ACESSO_PORTAL";

	static final String CAMINHO = "/api";

	private CookiePortal() {
	}

	public static String ler(HttpServletRequest request) {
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

	public static void gravar(HttpServletRequest request, HttpServletResponse response, String token) {
		response.addHeader(HttpHeaders.SET_COOKIE, cookie(request, token, PortalService.LEMBRAR).toString());
	}

	public static void apagar(HttpServletRequest request, HttpServletResponse response) {
		response.addHeader(HttpHeaders.SET_COOKIE, cookie(request, "", Duration.ZERO).toString());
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
