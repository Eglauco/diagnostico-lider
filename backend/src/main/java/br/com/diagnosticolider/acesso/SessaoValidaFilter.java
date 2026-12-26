package br.com.diagnosticolider.acesso;

import java.io.IOException;
import java.time.Clock;
import java.util.regex.Pattern;

import org.springframework.http.HttpHeaders;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

/**
 * Confere, a cada chamada da API, se o usuário da sessão continua valendo: se foi desativado
 * ou teve a senha trocada, a sessão cai na hora (e a chamada segue como anônima, recebendo 401
 * nas rotas protegidas). Também impede que o navegador guarde respostas do painel em cache.
 * <p>
 * E cuida das "12 horas sem uso": o que a mesa do Suporte pergunta sozinha, de tempos em tempos, não conta como uso. Sem isto,
 * uma aba do painel esquecida aberta nunca mais sairia da conta.
 */
class SessaoValidaFilter extends OncePerRequestFilter {

	/** As leituras que a tela faz sem ninguém mexer (central-do-suporte.ts e linha-ao-vivo.ts). */
	private static final Pattern SOZINHAS = Pattern.compile("/api/(auth/sessao|admin/suporte/(agora|mesa|ajustes|tempo-real|atendimentos/\\d+))");

	private static final String USADA_EM = SessaoValidaFilter.class.getName() + ".usadaEm";

	private final UsuarioRepository usuarios;

	private final Clock clock;

	SessaoValidaFilter(UsuarioRepository usuarios, Clock clock) {
		this.usuarios = usuarios;
		this.clock = clock;
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		String caminho = request.getRequestURI();
		return !caminho.startsWith("/api/admin/") && !caminho.startsWith("/api/auth/");
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
		Authentication autenticacao = SecurityContextHolder.getContext().getAuthentication();
		if (autenticacao != null && autenticacao.getPrincipal() instanceof UsuarioLogado logado) {
			HttpSession sessao = request.getSession(false);
			boolean valida = emUso(request, sessao) && usuarios.findById(logado.getId())
				.filter(Usuario::isAtivo)
				.filter(u -> u.getCredenciaisEm().equals(logado.getCredenciaisEm()))
				.isPresent();
			if (!valida) {
				SecurityContextHolder.clearContext();
				if (sessao != null) {
					sessao.invalidate();
				}
			}
		}
		chain.doFilter(request, response);
	}

	/** Falso: faz mais tempo do que a sessão dura que ninguém usa o painel, e só a tela continua perguntando. */
	private boolean emUso(HttpServletRequest request, HttpSession sessao) {
		if (sessao == null) {
			return true;
		}
		long agora = clock.millis();
		boolean sozinha = "GET".equals(request.getMethod()) && SOZINHAS.matcher(request.getRequestURI()).matches()
				&& !"true".equals(request.getParameter("ativo"));
		if (!sozinha) {
			sessao.setAttribute(USADA_EM, agora);
			return true;
		}
		long usada = sessao.getAttribute(USADA_EM) instanceof Long quando ? quando : sessao.getCreationTime();
		return agora - usada < sessao.getMaxInactiveInterval() * 1_000L;
	}

}
