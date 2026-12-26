package br.com.diagnosticolider.site;

import java.net.URI;
import java.util.Set;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import br.com.diagnosticolider.config.AppProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Quem digita "www." vai para o endereço oficial (APP_URL_PUBLICA), na mesma página. Com os dois abrindo o site, quem entrou num
 * apareceria sem a conta no outro: o cookie só vale para o endereço em que nasceu.
 *
 * <p>Os outros endereços continuam abrindo sem mudar de lugar. É de propósito: o app instalado chama o endereço antigo do Railway, e os
 * certificados já emitidos apontam para ele.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
class EnderecoOficialFilter extends OncePerRequestFilter {

	private static final Set<String> LEITURAS = Set.of("GET", "HEAD");

	private final String oficial;

	private final String comWww;

	EnderecoOficialFilter(AppProperties app) {
		this.oficial = app.urlPublica().replaceAll("/+$", "");
		this.comWww = "www." + URI.create(oficial).getHost();
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest pedido) {
		return !comWww.equalsIgnoreCase(pedido.getServerName()) || !LEITURAS.contains(pedido.getMethod());
	}

	@Override
	protected void doFilterInternal(HttpServletRequest pedido, HttpServletResponse resposta, FilterChain cadeia) {
		String busca = pedido.getQueryString();
		resposta.setStatus(HttpStatus.MOVED_PERMANENTLY.value());
		// Uma hora, e não para sempre: o navegador guarda este desvio, e ele precisa sair se um dia o oficial mudar.
		resposta.setHeader(HttpHeaders.CACHE_CONTROL, "public, max-age=3600");
		resposta.setHeader(HttpHeaders.LOCATION, oficial + pedido.getRequestURI() + (busca == null ? "" : "?" + busca));
	}

}
