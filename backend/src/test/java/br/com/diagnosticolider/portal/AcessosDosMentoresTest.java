package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.Usuario;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.conteudos.AcessoNoCadastro.Pedido;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo.MentorPublico;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.notificacao.Correio;

/**
 * O acesso dos mentores (V56): o e-mail e a senha do cadastro no painel, o e-mail de um mentor só, a troca de e-mail e de
 * senha, quem já tem conta ou é da equipe (a senha é a que a pessoa já usa) e a conta que só existe para o mentor, que não
 * entra sem o acesso ativo.
 */
class AcessosDosMentoresTest {

	private static final String EMAIL = "juliana@exemplo.test";

	private static final String SENHA = "senha-forte-1";

	private static final long JULIANA = 2;

	private static final long RAFAEL = 4;

	/** O relógio dos testes anda. */
	private static final class Relogio extends Clock {

		private Instant agora = Instant.parse("2026-12-22T15:00:00Z");

		void passa(Duration quanto) {
			agora = agora.plus(quanto);
		}

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zona) {
			return this;
		}

		@Override
		public Instant instant() {
			return agora;
		}

	}

	private final Relogio relogio = new Relogio();

	private final AcessoDoMentorRepository acessos = mock(AcessoDoMentorRepository.class);

	private final MentoresDoCatalogo catalogo = mock(MentoresDoCatalogo.class);

	private final MentoresDoPortal mentores = mock(MentoresDoPortal.class);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final AcessoPortalRepository aparelhos = mock(AcessoPortalRepository.class);

	private final DiagnosticoRepository diagnosticos = mock(DiagnosticoRepository.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	/** O que os repositórios de mentira guardam. */
	private final List<AcessoDoMentor> guardados = new ArrayList<>();

	private final List<ContaPortal> criadas = new ArrayList<>();

	private final List<AcessoPortal> conectados = new ArrayList<>();

	private AcessosDosMentores servico;

	private PortalService portal;

	@BeforeEach
	void montar() {
		PasswordEncoder senhas = mock(PasswordEncoder.class);
		when(senhas.encode(anyString())).thenAnswer(i -> "hash de " + i.getArgument(0));
		when(senhas.matches(any(), anyString())).thenAnswer(i -> i.getArgument(1).equals("hash de " + i.getArgument(0)));
		when(usuarios.findByEmailIgnoreCase(anyString())).thenReturn(Optional.empty());

		when(contas.save(any())).thenAnswer(i -> comId(i.getArgument(0)));
		when(contas.findByEmail(anyString()))
			.thenAnswer(i -> criadas.stream().filter(c -> c.getEmail().equals(i.getArgument(0))).findFirst());
		when(contas.findById(anyLong())).thenAnswer(i -> criadas.stream().filter(c -> c.getId().equals(i.getArgument(0))).findFirst());
		when(aparelhos.save(any())).thenAnswer(i -> {
			conectados.add(i.getArgument(0));
			return i.getArgument(0);
		});
		when(aparelhos.findByTokenHash(anyString())).thenAnswer(i -> conectados.stream()
			.filter(a -> i.getArgument(0).equals(ReflectionTestUtils.getField(a, "tokenHash")))
			.findFirst());

		when(acessos.save(any())).thenAnswer(i -> {
			guardados.add(i.getArgument(0));
			return i.getArgument(0);
		});
		when(acessos.findByMentorId(anyLong()))
			.thenAnswer(i -> guardados.stream().filter(a -> a.getMentorId().equals(i.getArgument(0))).findFirst());
		when(acessos.findByEmail(anyString()))
			.thenAnswer(i -> guardados.stream().filter(a -> a.getEmail().equals(i.getArgument(0))).findFirst());
		// O papel sai do acesso ativo, como na consulta de verdade.
		when(mentores.doEmail(anyString())).thenAnswer(i -> guardados.stream()
			.filter(a -> a.isAtivo() && a.getEmail().equals(i.getArgument(0)))
			.map(a -> new MentoresDoPortal.ComoMentor(a.getMentorId(), "Juliana Ferraz"))
			.findFirst());
		when(catalogo.porId(JULIANA)).thenReturn(Optional.of(new MentorPublico(JULIANA, "Juliana Ferraz", "Conversas difíceis", null, null)));

		portal = new PortalService(contas, mock(CodigoPortalRepository.class), aparelhos, mock(EstadoPortalRepository.class), diagnosticos,
				new DiagnosticoIndividual(false), usuarios, new ProtecaoPortal(relogio), new ProtecaoLogin(relogio), mentores, mock(AcessosDosRevisores.class),
				mock(AceitesDosTermos.class), senhas, mock(Correio.class), mock(ITemplateEngine.class), relogio, new AppProperties("https://exemplo.com/", null, null, null, null));
		servico = new AcessosDosMentores(acessos, catalogo, portal, mock(JdbcClient.class, RETURNS_DEEP_STUBS), relogio);
	}

	@Test
	void oEmailEASenhaDoCadastroJaEntram() {
		dar(JULIANA, "  Juliana@Exemplo.test ", SENHA);

		ContaPortal conta = criadas.getFirst();
		assertThat(conta.getEmail()).isEqualTo(EMAIL);
		assertThat(conta.getNome()).isEqualTo("Juliana Ferraz");
		assertThat(conta.isCadastroDeMentor()).isTrue();
		assertThat(conta.getUltimoAcesso()).as("ainda não entrou").isNull();

		PortalService.Entrada entrada = entrar(EMAIL, SENHA);

		assertThat(entrada.pessoa().mentor()).isTrue();
		assertThat(entrada.pessoa().lider()).isFalse();
		assertThat(entrada.pessoa().equipe()).isFalse();
		assertThat(conta.getUltimoAcesso()).isNotNull();
	}

	@Test
	void oErroApontaOCampoENadaEGuardado() {
		noCampo("email", "@", () -> dar(JULIANA, "juliana", SENHA));
		noCampo("senha", "Defina uma senha para o mentor entrar.", () -> dar(JULIANA, EMAIL, null));
		noCampo("senha", "Defina uma senha para o mentor entrar.", () -> dar(JULIANA, EMAIL, ""));
		noCampo("senha", "pelo menos 8 caracteres", () -> dar(JULIANA, EMAIL, "curta"));

		assertThat(guardados).isEmpty();
		assertThat(criadas).isEmpty();
	}

	@Test
	void semEmailOMentorFicaSemAcessoEQuemTemNaoOPerdeSemQuerer() {
		dar(JULIANA, " ", SENHA);
		assertThat(guardados).isEmpty();
		assertThat(criadas).isEmpty();

		dar(JULIANA, EMAIL, SENHA);
		noCampo("email", "desative o acesso", () -> dar(JULIANA, "", null));
		assertThat(guardados.getFirst().isAtivo()).isTrue();
	}

	@Test
	void cadaEmailEDeUmMentorSo() {
		dar(JULIANA, EMAIL, SENHA);

		noCampo("email", "Este e-mail já é o acesso de Juliana Ferraz.", () -> dar(RAFAEL, EMAIL, "outra-senha-1"));
		assertThat(entrar(EMAIL, SENHA).pessoa().mentor()).isTrue();
	}

	@Test
	void aSenhaDoLiderEADaEquipeNaoMudam() {
		comId(new ContaPortal(EMAIL, "Juliana Ferraz", "hash de a-que-ela-usa", relogio.instant()));
		dar(JULIANA, EMAIL, SENHA);

		assertThat(criadas).hasSize(1);
		assertThat(entrar(EMAIL, "a-que-ela-usa").pessoa().mentor()).isTrue();
		assertThatThrownBy(() -> entrar(EMAIL, SENHA)).isInstanceOf(RegraNegocioException.class);

		Usuario daEquipe = mock(Usuario.class);
		when(daEquipe.isAtivo()).thenReturn(true);
		when(daEquipe.getSenhaHash()).thenReturn("hash de a-do-painel");
		when(usuarios.findByEmailIgnoreCase("rafael@exemplo.test")).thenReturn(Optional.of(daEquipe));
		dar(RAFAEL, "rafael@exemplo.test", SENHA);

		assertThat(criadas).as("a conta da equipe nasce no primeiro acesso dela").hasSize(1);
		assertThatThrownBy(() -> entrar("rafael@exemplo.test", SENHA)).isInstanceOf(RegraNegocioException.class);
	}

	@Test
	void corrigirOEmailLevaAContaEASenhaEQuemEstavaDentroEntraDeNovo() {
		dar(JULIANA, "juliaan@exemplo.test", SENHA);
		String token = entrar("juliaan@exemplo.test", SENHA).token();
		relogio.passa(Duration.ofMinutes(5));

		dar(JULIANA, EMAIL, null);

		assertThat(criadas).hasSize(1);
		assertThat(guardados).singleElement().extracting(AcessoDoMentor::getEmail).isEqualTo(EMAIL);
		assertThat(portal.pessoa(token)).isEmpty();
		assertThat(entrar(EMAIL, SENHA).pessoa().mentor()).isTrue();
		assertThatThrownBy(() -> entrar("juliaan@exemplo.test", SENHA)).isInstanceOf(RegraNegocioException.class);
	}

	@Test
	void trocarParaOEmailDeUmLiderTiraOPapelDaContaDeAntes() {
		dar(JULIANA, "antiga@exemplo.test", SENHA);
		comId(new ContaPortal(EMAIL, "Juliana Ferraz", "hash de a-que-ela-usa", relogio.instant()));

		dar(JULIANA, EMAIL, SENHA);

		assertThat(entrar(EMAIL, "a-que-ela-usa").pessoa().mentor()).isTrue();
		assertThatThrownBy(() -> entrar("antiga@exemplo.test", SENHA)).hasMessageContaining("O seu acesso de mentor está desativado");
	}

	@Test
	void aSenhaNovaTiraOsAparelhosESalvarSemMudarNadaNaoMexe() {
		dar(JULIANA, EMAIL, SENHA);
		String token = entrar(EMAIL, SENHA).token();
		relogio.passa(Duration.ofMinutes(5));

		dar(JULIANA, EMAIL, null);
		assertThat(portal.pessoa(token)).isPresent();

		dar(JULIANA, EMAIL, "senha-nova-22");
		assertThat(portal.pessoa(token)).isEmpty();
		assertThat(entrar(EMAIL, "senha-nova-22").pessoa().mentor()).isTrue();
	}

	@Test
	void quemExcluiuAContaSoVoltaComUmaSenhaNova() {
		dar(JULIANA, EMAIL, SENHA);
		criadas.clear();

		dar(JULIANA, EMAIL, null);
		assertThat(criadas).as("editar a bio não recria a conta").isEmpty();

		dar(JULIANA, EMAIL, "senha-nova-22");
		assertThat(entrar(EMAIL, "senha-nova-22").pessoa().mentor()).isTrue();
	}

	@Test
	void desativarTiraNaHoraEReativarDevolveComAMesmaSenha() {
		dar(JULIANA, EMAIL, SENHA);
		String token = entrar(EMAIL, SENHA).token();
		assertThat(portal.pessoa(token)).get().extracting(PortalService.Pessoa::mentor).isEqualTo(true);

		servico.mudarSituacao(JULIANA, false);

		assertThat(portal.pessoa(token)).isEmpty();
		assertThatThrownBy(() -> entrar(EMAIL, SENHA)).hasMessageContaining("O seu acesso de mentor está desativado");
		// Quem também é líder continua entrando, sem o papel de mentor.
		Diagnostico feito = mock(Diagnostico.class, RETURNS_DEEP_STUBS);
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of(feito));
		assertThat(portal.pessoa(token)).get().satisfies(p -> {
			assertThat(p.lider()).isTrue();
			assertThat(p.mentor()).isFalse();
		});
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of());

		servico.mudarSituacao(JULIANA, true);

		assertThat(entrar(EMAIL, SENHA).pessoa().mentor()).isTrue();
		assertThatThrownBy(() -> servico.mudarSituacao(RAFAEL, false)).isInstanceOf(NaoEncontradoException.class);
	}

	private void dar(long mentor, String email, String senha) {
		servico.guardar(mentor, mentor == JULIANA ? "Juliana Ferraz" : "Rafael Moura", new Pedido(email, senha));
	}

	private PortalService.Entrada entrar(String email, String senha) {
		return portal.entrar(email, senha, "127.0.0.1", "Chrome");
	}

	private ContaPortal comId(ContaPortal conta) {
		ReflectionTestUtils.setField(conta, "id", (long) criadas.size() + 1);
		criadas.add(conta);
		return conta;
	}

	private static void noCampo(String campo, String mensagem, ThrowingCallable acao) {
		assertThatThrownBy(acao).isInstanceOfSatisfying(RegraNegocioException.class, e -> {
			assertThat(e.getBody().getDetail()).contains(mensagem);
			assertThat(e.getBody().getProperties()).containsEntry("campos", Map.of(campo, e.getBody().getDetail()));
		});
	}

}
