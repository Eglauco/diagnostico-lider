package br.com.diagnosticolider.acesso;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import br.com.diagnosticolider.acesso.AcessoDtos.EditarUsuario;

/**
 * Quando as sessões de um usuário do painel caem. A equipe entra no Portal do Líder e no Portal do
 * Gestor pelo e-mail dela, então trocar o e-mail de outra pessoa ou reativar um acesso começa
 * credenciais novas: o que estava aberto antes não vale como equipe.
 */
class UsuarioServiceTest {

	private static final Instant ANTES = Instant.parse("2026-11-01T12:00:00Z");

	private static final Instant AGORA = Instant.parse("2026-12-02T12:00:00Z");

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final UsuarioService servico = new UsuarioService(usuarios, mock(PasswordEncoder.class),
			Clock.fixed(AGORA, ZoneOffset.UTC));

	/** Ana (id 2) tem acesso ao painel desde ANTES. Quem edita é o usuário 1, ou ela mesma. */
	private Usuario ana() {
		var ana = new Usuario("Ana Souza", "ana@painel.com", "{x}hash", ANTES);
		when(usuarios.findById(2L)).thenReturn(Optional.of(ana));
		return ana;
	}

	@Test
	void trocarOEmailDeOutraPessoaEncerraAsSessoesDela() {
		var ana = ana();

		servico.editar(2L, new EditarUsuario("Ana Souza", "ana.souza@painel.com", null), 1L);

		assertThat(ana.getEmail()).isEqualTo("ana.souza@painel.com");
		assertThat(ana.getCredenciaisEm()).isEqualTo(AGORA);
	}

	@Test
	void mudarSoONomeOuOProprioEmailNaoDerrubaNinguem() {
		var ana = ana();

		servico.editar(2L, new EditarUsuario("Ana S.", "Ana@Painel.com", null), 1L);
		assertThat(ana.getCredenciaisEm()).isEqualTo(ANTES);

		servico.editar(2L, new EditarUsuario("Ana S.", "ana.s@painel.com", null), 2L);
		assertThat(ana.getEmail()).isEqualTo("ana.s@painel.com");
		assertThat(ana.getCredenciaisEm()).isEqualTo(ANTES);
	}

	@Test
	void reativarComecaCredenciaisNovasMasConfirmarQuemJaEstaAtivoNao() {
		var ana = ana();

		servico.alterarSituacao(2L, true, 1L);
		assertThat(ana.getCredenciaisEm()).isEqualTo(ANTES);

		ana.desativar(ANTES.plus(Duration.ofDays(1)));
		servico.alterarSituacao(2L, true, 1L);

		assertThat(ana.isAtivo()).isTrue();
		assertThat(ana.getCredenciaisEm()).isEqualTo(AGORA);
	}

}
