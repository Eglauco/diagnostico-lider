package br.com.diagnosticolider.acesso;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** O autor das ações (auditoria): o administrador no painel; desde 21/12/2026 não há mais o gestor pela página do RH. */
class QuemEstaTest {

	private final QuemEsta quemEsta = new QuemEsta(mock(UsuarioRepository.class));

	@AfterEach
	void limpar() {
		SecurityContextHolder.clearContext();
		RequestContextHolder.resetRequestAttributes();
	}

	@Test
	void noPainelEOAdministrador() {
		entrarNoPainel();
		RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));

		assertThat(quemEsta.nome()).isEqualTo("ana@empresa.com.br");
	}

	@Test
	void oAtributoAntigoDoRhNaoMudaMaisOAutor() {
		entrarNoPainel();
		var requisicao = new MockHttpServletRequest();
		requisicao.setAttribute(QuemEsta.class.getName() + ".rh", "RH · rh@empresa.com.br");
		RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(requisicao));

		assertThat(quemEsta.nome()).isEqualTo("ana@empresa.com.br");
	}

	@Test
	void foraDeUmaRequisicaoNinguem() {
		assertThat(quemEsta.nome()).isNull();
	}

	private static void entrarNoPainel() {
		var logado = UsuarioLogado.de(new Usuario("Ana", "ana@empresa.com.br", "{noop}x", Instant.now()));
		SecurityContextHolder.getContext()
			.setAuthentication(new UsernamePasswordAuthenticationToken(logado, null, List.of()));
	}

}
