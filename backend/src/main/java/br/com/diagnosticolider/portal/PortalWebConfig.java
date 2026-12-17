package br.com.diagnosticolider.portal;

import java.util.List;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * O portal na API: quem está conectado chega aos métodos como {@link PortalService.Pessoa} (sem
 * cookie válido, 401) e nenhuma resposta fica em cache no navegador, fora a foto de perfil.
 */
@Configuration
class PortalWebConfig implements WebMvcConfigurer {

	private final PortalService portal;

	PortalWebConfig(PortalService portal) {
		this.portal = portal;
	}

	@Override
	public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
		resolvers.add(new HandlerMethodArgumentResolver() {

			@Override
			public boolean supportsParameter(MethodParameter parametro) {
				return parametro.getParameterType() == PortalService.Pessoa.class;
			}

			@Override
			public Object resolveArgument(MethodParameter parametro, ModelAndViewContainer mav, NativeWebRequest web,
					WebDataBinderFactory binders) {
				var request = web.getNativeRequest(HttpServletRequest.class);
				var response = web.getNativeResponse(HttpServletResponse.class);
				String token = CookiePortal.ler(request);
				PortalService.Pessoa pessoa = portal.pessoa(token).orElse(null);
				if (pessoa == null) {
					throw RegraNegocioException.comStatus(HttpStatus.UNAUTHORIZED,
							"Entre com o seu e-mail e a sua senha para continuar.");
				}
				if (pessoa.renovado() && response != null) {
					// Usou de novo: mais 30 dias neste aparelho.
					CookiePortal.gravar(request, response, token);
				}
				return pessoa;
			}

		});
	}

	@Override
	public void addInterceptors(InterceptorRegistry registro) {
		registro.addInterceptor(new HandlerInterceptor() {

			@Override
			public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
				response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
				return true;
			}

		}).addPathPatterns("/api/portal/**")
			// A foto de perfil tem o próprio cache (privado, e o endereço muda a cada foto nova), também na comunidade.
			.excludePathPatterns("/api/portal/perfil/foto/*/*", "/api/portal/comunidade/lideres/*/foto/*/*");
	}

}
