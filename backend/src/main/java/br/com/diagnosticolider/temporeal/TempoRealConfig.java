package br.com.diagnosticolider.temporeal;

import java.io.IOException;
import java.util.Collections;
import java.util.Enumeration;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

/**
 * Os endereços das linhas: a do portal fica dentro de /api/portal/, onde valem o cookie e o Bearer; a do painel, dentro de
 * /api/admin/, onde a segurança exige a sessão.
 */
@Configuration
@EnableWebSocket
class TempoRealConfig implements WebSocketConfigurer {

	static final String ENDERECO = "/api/portal/tempo-real";

	static final String DA_MESA = "/api/admin/suporte/tempo-real";

	private final LinhasDoPortal linhas;

	private final EntradaNaLinha entrada;

	private final LinhasDaMesa daMesa;

	private final EntradaDaMesa entradaDaMesa;

	TempoRealConfig(LinhasDoPortal linhas, EntradaNaLinha entrada, LinhasDaMesa daMesa, EntradaDaMesa entradaDaMesa) {
		this.linhas = linhas;
		this.entrada = entrada;
		this.daMesa = daMesa;
		this.entradaDaMesa = entradaDaMesa;
	}

	@Override
	public void registerWebSocketHandlers(WebSocketHandlerRegistry registro) {
		// A origem é conferida na entrada (o app, no cabeçalho, não tem uma): aqui, qualquer uma passa adiante.
		registro.addHandler(linhas, ENDERECO).addInterceptors(entrada).setAllowedOriginPatterns("*");
		registro.addHandler(daMesa, DA_MESA).addInterceptors(entradaDaMesa).setAllowedOriginPatterns("*");
	}

	/**
	 * Sem a compressão do WebSocket: o Tomcat a liga sozinho e ela custa uns 300 KB de memória por linha, para mensagens de
	 * poucas letras. O filtro esconde o pedido dela.
	 */
	@Bean
	FilterRegistrationBean<OncePerRequestFilter> semCompressaoNaLinha() {
		var filtro = new OncePerRequestFilter() {

			private static final String EXTENSOES = "Sec-WebSocket-Extensions";

			@Override
			protected void doFilterInternal(HttpServletRequest pedido, HttpServletResponse resposta, FilterChain cadeia)
					throws ServletException, IOException {
				cadeia.doFilter(new HttpServletRequestWrapper(pedido) {

					@Override
					public String getHeader(String nome) {
						return EXTENSOES.equalsIgnoreCase(nome) ? null : super.getHeader(nome);
					}

					@Override
					public Enumeration<String> getHeaders(String nome) {
						return EXTENSOES.equalsIgnoreCase(nome) ? Collections.emptyEnumeration() : super.getHeaders(nome);
					}

				}, resposta);
			}

		};
		FilterRegistrationBean<OncePerRequestFilter> registro = new FilterRegistrationBean<>(filtro);
		registro.addUrlPatterns(ENDERECO, DA_MESA);
		registro.setOrder(Ordered.HIGHEST_PRECEDENCE + 5);
		return registro;
	}

}
