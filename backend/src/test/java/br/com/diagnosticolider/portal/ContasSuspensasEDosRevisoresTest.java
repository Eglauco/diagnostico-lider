package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.notificacao.Correio;

/**
 * Duas entradas que fogem do comum (V64): a conta que a equipe suspendeu não entra, e só quem sabe a senha fica sabendo por quê; e o acesso dos
 * revisores das lojas, que é de várias pessoas, não trava pelo e-mail nem muda de senha.
 */
class ContasSuspensasEDosRevisoresTest {

	private static final String EMAIL = "carla@exemplo.com";

	private static final String REDE = "10.0.0.1";

	private final Clock relogio = Clock.fixed(Instant.parse("2026-12-27T12:00:00Z"), ZoneOffset.UTC);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CodigoPortalRepository codigos = mock(CodigoPortalRepository.class);

	private final AcessoPortalRepository acessos = mock(AcessoPortalRepository.class);

	private final AcessosDosRevisores revisores = mock(AcessosDosRevisores.class);

	private final PasswordEncoder senhas = new PasswordEncoder() {

		@Override
		public String encode(CharSequence senha) {
			return "{teste}" + senha;
		}

		@Override
		public boolean matches(CharSequence senha, String hash) {
			return hash.equals("{teste}" + senha);
		}

	};

	private PortalService portal;

	private ContaPortal conta;

	@BeforeEach
	void montar() {
		UsuarioRepository usuarios = mock(UsuarioRepository.class);
		when(usuarios.findByEmailIgnoreCase(anyString())).thenReturn(Optional.empty());
		portal = new PortalService(contas, codigos, acessos, mock(EstadoPortalRepository.class), mock(DiagnosticoRepository.class),
				new DiagnosticoIndividual(false), usuarios,
				new ProtecaoPortal(relogio), new ProtecaoLogin(relogio), mock(MentoresDoPortal.class), revisores, mock(AceitesDosTermos.class),
				senhas, mock(Correio.class), mock(ITemplateEngine.class), relogio,
				new AppProperties("https://exemplo.com", null, null, null, null));
		conta = new ContaPortal(EMAIL, "Carla Dias", senhas.encode("senha-forte-1"), relogio.instant());
		ReflectionTestUtils.setField(conta, "id", 42L);
		when(contas.findByEmail(EMAIL)).thenReturn(Optional.of(conta));
		when(contas.findById(42L)).thenReturn(Optional.of(conta));
	}

	private void suspensa() {
		ReflectionTestUtils.setField(conta, "ativa", false);
	}

	private void dosRevisores() {
		when(revisores.doEmail(EMAIL)).thenReturn(Optional.of(new AcessosDosRevisores.Acesso(EMAIL, "482913")));
	}

	private static void recusa(ThrowingCallable acao, HttpStatus status, String frase) {
		assertThatThrownBy(acao).isInstanceOfSatisfying(RegraNegocioException.class, e -> {
			assertThat(e.getStatusCode()).isEqualTo(status);
			assertThat(e.getBody().getDetail()).startsWith(frase);
		});
	}

	@Test
	void aContaSuspensaNaoEntraEQuemSabeASenhaVeOMotivo() {
		suspensa();

		recusa(() -> portal.entrar(EMAIL, "senha-forte-1", REDE, "Chrome"), HttpStatus.FORBIDDEN, "Suspendemos esta conta");
		verify(acessos, never()).save(any());
	}

	/** Quem erra a senha recebe a resposta de sempre: não dá para descobrir quem foi suspenso. */
	@Test
	void quemErraASenhaNaoDescobreASuspensao() {
		suspensa();

		recusa(() -> portal.entrar(EMAIL, "outra-senha", REDE, "Chrome"), HttpStatus.UNAUTHORIZED, "E-mail ou senha incorretos");
	}

	@Test
	void trocarASenhaPeloCodigoNaoReabreAContaSuspensa() {
		suspensa();
		Instant agora = relogio.instant();
		var codigo = new CodigoPortal(EMAIL, FinalidadeCodigo.SENHA, PortalService.hash("123456"), agora, agora.plus(PortalService.VALIDADE_CODIGO));
		when(codigos.findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(EMAIL, FinalidadeCodigo.SENHA)).thenReturn(Optional.of(codigo));

		recusa(() -> portal.redefinirSenha(EMAIL, "123456", "senha-nova-99", REDE, "Chrome"), HttpStatus.FORBIDDEN, "Suspendemos esta conta");
		assertThat(conta.getSenhaHash()).isEqualTo(senhas.encode("senha-forte-1"));
		verify(acessos, never()).save(any());
	}

	/** Um revisor que erra a senha não pode trancar os outros. O freio pela rede continua. */
	@Test
	void oEmailDosRevisoresNaoTravaMasARedeTrava() {
		dosRevisores();
		for (int i = 0; i < ProtecaoPortal.ERROS_POR_EMAIL + 3; i++) {
			recusa(() -> portal.entrar(EMAIL, "errada", REDE, "App"), HttpStatus.UNAUTHORIZED, "E-mail ou senha incorretos");
		}

		assertThat(portal.entrar(EMAIL, "senha-forte-1", REDE, "App", true).token()).isNotBlank();

		for (int i = ProtecaoPortal.ERROS_POR_EMAIL + 3; i < ProtecaoPortal.ERROS_POR_IP; i++) {
			recusa(() -> portal.entrar(EMAIL, "errada", REDE, "App"), HttpStatus.UNAUTHORIZED, "E-mail ou senha incorretos");
		}
		recusa(() -> portal.entrar(EMAIL, "senha-forte-1", REDE, "App"), HttpStatus.TOO_MANY_REQUESTS, "Muitas tentativas");
		assertThat(portal.entrar(EMAIL, "senha-forte-1", "10.9.9.9", "App", true).token()).isNotBlank();
	}

	@Test
	void aSenhaDosRevisoresNaoMudaPeloAplicativo() {
		dosRevisores();

		recusa(() -> portal.trocarSenha(portal.pessoaDaConta(conta), "senha-forte-1", "senha-nova-99", REDE, "App", "token"), HttpStatus.CONFLICT,
				"A senha da conta de demonstração não muda por aqui.");
	}

}
