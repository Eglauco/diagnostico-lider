package br.com.diagnosticolider.acesso;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Arrays;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Segurança do painel. O líder continua sem login (/, /c/*, /resultado/*, /api/public/**);
 * só /api/admin/** exige sessão. A sessão vive num cookie HttpOnly (o JavaScript não lê) e
 * as chamadas que alteram dados levam o token CSRF que o Angular envia sozinho
 * (cookie XSRF-TOKEN → cabeçalho X-XSRF-TOKEN).
 * <p>
 * O app Liderança Adulta não usa cookie: o token vai no cabeçalho Authorization, que outro site não consegue pôr
 * numa chamada (e, quando ele vem, o portal ignora o cookie). Por isso o CSRF não vale para /api/app nem para o
 * portal chamado com o token no cabeçalho.
 */
@Configuration
class SegurancaConfig {

	@Bean
	PasswordEncoder passwordEncoder() {
		// BCrypt hoje, com prefixo {bcrypt}: dá para trocar o algoritmo no futuro sem invalidar senhas.
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	@Bean
	UserDetailsService usuariosDoPainel(UsuarioRepository usuarios) {
		return email -> usuarios.findByEmailIgnoreCase(Usuario.normalizarEmail(email))
			.map(UsuarioLogado::de)
			.orElseThrow(() -> new UsernameNotFoundException("Usuário não encontrado"));
	}

	@Bean
	AuthenticationManager authenticationManager(UserDetailsService usuarios, PasswordEncoder senhas) {
		var provedor = new DaoAuthenticationProvider(usuarios);
		provedor.setPasswordEncoder(senhas);
		return new ProviderManager(provedor);
	}

	@Bean
	SecurityContextRepository securityContextRepository() {
		return new HttpSessionSecurityContextRepository();
	}

	/**
	 * CORS só para o app rodando no navegador em desenvolvimento (Expo web, em outra porta). Vazio, como no Railway:
	 * nenhuma origem de fora. O app no celular não passa pelo CORS.
	 */
	private static CorsConfigurationSource corsDoApp(String origens) {
		var fonte = new UrlBasedCorsConfigurationSource();
		List<String> lista = Arrays.stream(origens.split(",")).map(String::strip).filter(o -> !o.isEmpty()).toList();
		if (!lista.isEmpty()) {
			var cors = new CorsConfiguration();
			cors.setAllowedOrigins(lista);
			cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
			cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "Idempotency-Key", "X-App-Aparelho",
					"X-App-Versao", "X-App-Plataforma"));
			cors.setExposedHeaders(List.of("X-Acesso-Portal", "Retry-After"));
			cors.setMaxAge(600L);
			fonte.registerCorsConfiguration("/api/app/**", cors);
			fonte.registerCorsConfiguration("/api/portal/**", cors);
			fonte.registerCorsConfiguration("/api/public/**", cors);
		}
		return fonte;
	}

	/** Chamadas com o token do app no cabeçalho: não carregam cookie de login, então não há o que forjar. */
	private static final RequestMatcher COM_TOKEN_DO_APP = request -> {
		String valor = request.getHeader("Authorization");
		return valor != null && valor.regionMatches(true, 0, "Bearer ", 0, 7) && request.getRequestURI().startsWith("/api/portal/");
	};

	@Bean
	SecurityFilterChain seguranca(HttpSecurity http, UsuarioRepository usuarios, Clock clock,
			SecurityContextRepository contextos, @Value("${app.cors-origens:}") String origens) throws Exception {
		http.authorizeHttpRequests(regras -> regras.requestMatchers("/api/admin/**")
			.authenticated()
			.requestMatchers(HttpMethod.PUT, "/api/auth/senha")
			.authenticated()
			.anyRequest()
			.permitAll())
			// O questionário público não usa sessão: CSRF só faz sentido onde há cookie de login.
			.csrf(csrf -> csrf.spa().ignoringRequestMatchers("/api/public/**", "/api/app/**").ignoringRequestMatchers(COM_TOKEN_DO_APP))
			.cors(cors -> cors.configurationSource(corsDoApp(origens)))
			.securityContext(contexto -> contexto.securityContextRepository(contextos))
			.requestCache(cache -> cache.disable())
			.exceptionHandling(erros -> erros.authenticationEntryPoint(naoAutenticado()))
			// Cache-Control fica com cada resposta: os arquivos do site continuam em cache e a API
			// do painel sai com no-store (SessaoValidaFilter).
			// Só o nosso site põe uma página nossa dentro de outra (a prévia do clipe, no painel): ninguém monta um player com a do app.
			.headers(cabecalhos -> cabecalhos.cacheControl(cache -> cache.disable()).frameOptions(quadro -> quadro.sameOrigin()))
			.addFilterAfter(new SessaoValidaFilter(usuarios, clock), SecurityContextHolderFilter.class);
		return http.build();
	}

	/** 401 em JSON (problem+json), no mesmo formato dos outros erros da API. */
	private static AuthenticationEntryPoint naoAutenticado() {
		return (request, response, erro) -> {
			response.setStatus(HttpStatus.UNAUTHORIZED.value());
			response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
			response.setCharacterEncoding(StandardCharsets.UTF_8.name());
			response.getWriter()
				.write("{\"title\":\"Unauthorized\",\"status\":401,\"detail\":\"Entre no painel para continuar.\"}");
		};
	}

}
