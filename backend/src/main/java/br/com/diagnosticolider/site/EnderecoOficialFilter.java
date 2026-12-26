package br.com.diagnosticolider.site;

import java.util.Set;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Quem digita "www." vai para o endereço oficial do site, na mesma página. Com os dois abrindo, quem entrou num apareceria sem a conta
 * no outro: o cookie só vale para o endereço em que nasceu. Na hospedagem do site, quem faz isto é o .htaccess: aqui vale enquanto o
 * site estiver neste servidor (EnderecosPublicos).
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

	EnderecoOficialFilter(EnderecosPublicos enderecos) {
		this.oficial = enderecos.doSite();
		this.comWww = "www." + EnderecosPublicos.servidorDe(oficial);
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
