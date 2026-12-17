package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.Usuario;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.campanha.LinksDaEmpresa;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailSender;

/**
 * A equipe do painel no Portal do Líder: entra com o e-mail e a senha do painel (a conta nasce no
 * primeiro acesso), não recebe código nem troca a senha por aqui, trocar a senha no painel tira os
 * aparelhos do portal, e os erros de senha somam com os do painel. Ao entrar, escolhe a empresa que quer ver no portal.
 */
class PortalDaEquipeTest {

	private static final String EMAIL = "ana@exemplo.com";

	/** Relógio que o teste adianta à mão. */
	static final class Relogio extends Clock {

		Instant agora = Instant.parse("2026-12-02T12:00:00Z");

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return agora;
		}

	}

	/** Quantas vezes uma senha foi conferida: tem de ser uma por tentativa, para todo mundo. */
	private final AtomicInteger conferencias = new AtomicInteger();

	/** Sem o custo do PBKDF2: o teste é sobre qual senha vale, não sobre o embaralhamento. */
	private final PasswordEncoder senhas = new PasswordEncoder() {

		@Override
		public String encode(CharSequence senha) {
			return "{teste}" + senha;
		}

		@Override
		public boolean matches(CharSequence senha, String hash) {
			conferencias.incrementAndGet();
			return hash.equals("{teste}" + senha);
		}

	};

	private final Relogio relogio = new Relogio();

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CodigoPortalRepository codigos = mock(CodigoPortalRepository.class);

	private final AcessoPortalRepository acessos = mock(AcessoPortalRepository.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final Correio correio = mock(Correio.class);

	private final ITemplateEngine templates = mock(ITemplateEngine.class);

	private final EmpresaRepository empresas = mock(EmpresaRepository.class);

	private final ProtecaoLogin protecaoDoPainel = new ProtecaoLogin(relogio);

	private PortalService portal;

	@BeforeEach
	void montar() {
		when(contas.save(any())).thenAnswer(i -> i.getArgument(0));
		when(acessos.save(any())).thenAnswer(i -> i.getArgument(0));
		when(correio.ativo()).thenReturn(true);
		when(templates.process(anyString(), any())).thenReturn("<p>e-mail</p>");
		portal = new PortalService(contas, codigos, acessos, mock(EstadoPortalRepository.class),
				mock(DiagnosticoRepository.class), empresas, usuarios, mock(LinksDaEmpresa.class),
				new ProtecaoPortal(relogio), protecaoDoPainel, senhas, correio, templates, relogio,
				new AppProperties("https://exemplo.com", null, null, null, null));
	}

	/** Ana está ativa no painel, com esta senha. */
	private Usuario anaNaEquipe(String senha) {
		var ana = new Usuario("Ana  Souza", EMAIL, senhas.encode(senha), relogio.agora.minus(Duration.ofDays(30)));
		when(usuarios.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(ana));
		return ana;
	}

	private void contaNoPortal(String senha) {
		when(contas.findByEmail(EMAIL))
			.thenReturn(Optional.of(new ContaPortal(EMAIL, "Ana", senhas.encode(senha), relogio.agora)));
	}

	private static void recusa(ThrowingCallable acao, HttpStatus status) {
		assertThatThrownBy(acao).isInstanceOfSatisfying(RegraNegocioException.class,
				e -> assertThat(e.getStatusCode()).isEqualTo(status));
	}

	@Test
	void equipeEntraComASenhaDoPainelEAContaNasceNoPrimeiroAcesso() {
		anaNaEquipe("senha-do-painel");

		var entrada = portal.entrar(" Ana@Exemplo.com ", "senha-do-painel", "1.1.1.1", "iPhone");

		assertThat(entrada.pessoa().equipe()).isTrue();
		assertThat(entrada.pessoa().nome()).isEqualTo("Ana Souza");
		assertThat(conferencias).hasValue(1);
		var conta = ArgumentCaptor.forClass(ContaPortal.class);
		verify(contas).save(conta.capture());
		assertThat(conta.getValue().getEmail()).isEqualTo(EMAIL);
		// A senha guardada na conta é aleatória: a que vale é a do painel.
		assertThat(conta.getValue().getSenhaHash()).isNotEqualTo(senhas.encode("senha-do-painel"));
	}

	@Test
	void naEquipeValeASenhaDoPainelENaoADoPortal() {
		anaNaEquipe("senha-do-painel");
		contaNoPortal("senha-do-portal");

		recusa(() -> portal.entrar(EMAIL, "senha-do-portal", "1.1.1.1", "iPhone"), HttpStatus.UNAUTHORIZED);
		assertThat(portal.entrar(EMAIL, "senha-do-painel", "1.1.1.1", "iPhone").pessoa().equipe()).isTrue();
		verify(contas, never()).save(any());
	}

	@Test
	void quemNaoEDaEquipeEntraComASenhaDoPortal() {
		contaNoPortal("senha-do-portal");

		assertThat(portal.entrar(EMAIL, "senha-do-portal", "1.1.1.1", "iPhone").pessoa().equipe()).isFalse();
		recusa(() -> portal.entrar(EMAIL, "senha-do-painel", "1.1.1.1", "iPhone"), HttpStatus.UNAUTHORIZED);
	}

	@Test
	void semContaESemEquipeConfereDoMesmoJeitoENaoEntra() {
		recusa(() -> portal.entrar(EMAIL, "qualquer-senha", "1.1.1.1", "iPhone"), HttpStatus.UNAUTHORIZED);

		assertThat(conferencias).hasValue(1);
		verify(contas, never()).save(any());
	}

	@Test
	void quemFoiDesativadoNoPainelNaoEntraComASenhaDeLa() {
		anaNaEquipe("senha-do-painel").desativar(relogio.agora);

		recusa(() -> portal.entrar(EMAIL, "senha-do-painel", "1.1.1.1", "iPhone"), HttpStatus.UNAUTHORIZED);
		verify(contas, never()).save(any());
	}

	@Test
	void errosNoPortalTravamOEmailNoPainelTambem() {
		anaNaEquipe("senha-do-painel");
		for (int i = 0; i < 5; i++) {
			String ip = "1.1.1." + i;
			recusa(() -> portal.entrar(EMAIL, "errada", ip, "iPhone"), HttpStatus.UNAUTHORIZED);
		}

		assertThat(protecaoDoPainel.bloqueioDoEmail(EMAIL)).isPresent();
	}

	@Test
	void comOEmailTravadoNoPainelOPortalNemConfereASenha() {
		anaNaEquipe("senha-do-painel");
		for (int i = 0; i < 5; i++) {
			protecaoDoPainel.falhouNoPortal(EMAIL);
		}

		recusa(() -> portal.entrar(EMAIL, "senha-do-painel", "9.9.9.9", "iPhone"), HttpStatus.TOO_MANY_REQUESTS);
		assertThat(conferencias).hasValue(0);
	}

	@Test
	void entrarZeraOsErrosDoEmailNosDoisFreios() {
		anaNaEquipe("senha-do-painel");
		for (int i = 0; i < 4; i++) {
			recusa(() -> portal.entrar(EMAIL, "errada", "1.1.1.1", "iPhone"), HttpStatus.UNAUTHORIZED);
		}
		portal.entrar(EMAIL, "senha-do-painel", "1.1.1.1", "iPhone");

		recusa(() -> portal.entrar(EMAIL, "errada", "1.1.1.1", "iPhone"), HttpStatus.UNAUTHORIZED);
		assertThat(protecaoDoPainel.bloqueioDoEmail(EMAIL)).isEmpty();
	}

	@Test
	void trocarASenhaOuDesativarNoPainelTiraOsAparelhosDoPortal() {
		var ana = anaNaEquipe("senha-do-painel");
		var entrada = conectar();
		relogio.agora = relogio.agora.plus(Duration.ofMinutes(5));
		assertThat(portal.pessoa(entrada.token())).hasValueSatisfying(p -> assertThat(p.equipe()).isTrue());

		ana.trocarSenha(senhas.encode("senha-nova-do-painel"), relogio.agora);
		relogio.agora = relogio.agora.plus(Duration.ofMinutes(5));
		assertThat(portal.pessoa(entrada.token())).isEmpty();

		// Entrou de novo, com a senha nova; depois, foi desativada no painel.
		var outraEntrada = portal.entrar(EMAIL, "senha-nova-do-painel", "1.1.1.1", "iPhone");
		var acesso = ArgumentCaptor.forClass(AcessoPortal.class);
		verify(acessos, times(2)).save(acesso.capture());
		when(acessos.findByTokenHash(PortalService.hash(outraEntrada.token()))).thenReturn(Optional.of(acesso.getValue()));
		relogio.agora = relogio.agora.plus(Duration.ofMinutes(5));
		assertThat(portal.pessoa(outraEntrada.token())).isPresent();

		ana.desativar(relogio.agora);
		relogio.agora = relogio.agora.plus(Duration.ofMinutes(5));
		assertThat(portal.pessoa(outraEntrada.token())).isEmpty();
	}

	@Test
	void equipeEscolheAEmpresaQueVeNesteAparelho() {
		anaNaEquipe("senha-do-painel");
		var entrada = conectar();
		Empresa horizonte = new Empresa("Construtora Horizonte");
		ReflectionTestUtils.setField(horizonte, "id", 5L);
		when(empresas.findById(5L)).thenReturn(Optional.of(horizonte));

		// Antes de escolher, o portal pede a escolha.
		assertThat(portal.pessoa(entrada.token())).hasValueSatisfying(p -> assertThat(p.visao()).isNull());

		assertThat(portal.verComo(entrada.token(), 5L).visao()).isEqualTo(new PortalService.Visao(5L, "Construtora Horizonte"));
		assertThat(portal.pessoa(entrada.token()))
			.hasValueSatisfying(p -> assertThat(p.visao()).isEqualTo(new PortalService.Visao(5L, "Construtora Horizonte")));

		// Os líderes sem empresa.
		assertThat(portal.verComo(entrada.token(), null).visao()).isEqualTo(new PortalService.Visao(null, null));
		assertThat(portal.pessoa(entrada.token())).hasValueSatisfying(p -> assertThat(p.visao()).isEqualTo(new PortalService.Visao(null, null)));

		// Uma empresa que não existe não vale, e a escolha anterior fica.
		assertThatThrownBy(() -> portal.verComo(entrada.token(), 99L)).isInstanceOfSatisfying(NaoEncontradoException.class,
				e -> assertThat(e.getBody().getDetail()).isEqualTo("Esta empresa não existe mais. Escolha outra."));
		assertThat(portal.pessoa(entrada.token())).hasValueSatisfying(p -> assertThat(p.visao()).isEqualTo(new PortalService.Visao(null, null)));

		// A empresa escolhida sumiu: o portal pede a escolha de novo.
		portal.verComo(entrada.token(), 5L);
		when(empresas.findById(5L)).thenReturn(Optional.empty());
		assertThat(portal.pessoa(entrada.token())).hasValueSatisfying(p -> assertThat(p.visao()).isNull());
	}

	@Test
	void soAEquipeEscolheAEmpresa() {
		contaNoPortal("senha-do-portal");
		var entrada = portal.entrar(EMAIL, "senha-do-portal", "1.1.1.1", "iPhone");
		var acesso = ArgumentCaptor.forClass(AcessoPortal.class);
		verify(acessos).save(acesso.capture());
		when(acessos.findByTokenHash(PortalService.hash(entrada.token()))).thenReturn(Optional.of(acesso.getValue()));
		var conta = contas.findByEmail(EMAIL);
		when(contas.findById(any())).thenReturn(conta);

		assertThat(entrada.pessoa().visao()).isNull();
		recusa(() -> portal.verComo(entrada.token(), null), HttpStatus.FORBIDDEN);
		// Sem acesso válido, entra de novo.
		recusa(() -> portal.verComo("token-que-nao-existe", null), HttpStatus.UNAUTHORIZED);
	}

	/** Entra com a senha do painel e deixa o repositório achar o acesso e a conta, como o banco acharia. */
	private PortalService.Entrada conectar() {
		var entrada = portal.entrar(EMAIL, "senha-do-painel", "1.1.1.1", "iPhone");
		var acesso = ArgumentCaptor.forClass(AcessoPortal.class);
		verify(acessos).save(acesso.capture());
		var conta = ArgumentCaptor.forClass(ContaPortal.class);
		verify(contas).save(conta.capture());
		when(acessos.findByTokenHash(PortalService.hash(entrada.token()))).thenReturn(Optional.of(acesso.getValue()));
		when(contas.findById(any())).thenReturn(Optional.of(conta.getValue()));
		when(contas.findByEmail(EMAIL)).thenReturn(Optional.of(conta.getValue()));
		return entrada;
	}

	@Test
	void equipeNaoRecebeCodigoMasUmEmailComOCaminho() {
		anaNaEquipe("senha-do-painel");

		portal.pedirCodigo(EMAIL, FinalidadeCodigo.CADASTRO, "1.1.1.1");
		portal.pedirCodigo(EMAIL, FinalidadeCodigo.SENHA, "1.1.1.1");

		verify(codigos, never()).save(any());
		verify(templates, times(2)).process(eq("email/acesso-portal-equipe"), any());
		var mensagem = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(correio, times(2)).enviar(mensagem.capture(), any());
		assertThat(mensagem.getValue().para()).containsExactly(EMAIL);
		assertThat(mensagem.getValue().assunto()).isEqualTo("Entre no Portal do Líder com a senha do painel");
	}

	@Test
	void equipeNaoCriaContaNemTrocaASenhaPeloCodigo() {
		anaNaEquipe("senha-do-painel");
		codigoValido(FinalidadeCodigo.CADASTRO, "123456");
		codigoValido(FinalidadeCodigo.SENHA, "654321");

		assertThatThrownBy(() -> portal.criarConta(EMAIL, "123456", "senha-nova-1", "Ana", "1.1.1.1", "iPhone"))
			.isInstanceOfSatisfying(RegraNegocioException.class, e -> {
				assertThat(e.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
				assertThat(e.getBody().getDetail()).isEqualTo(PortalService.EQUIPE_ENTRA_COM_O_PAINEL);
			});
		assertThatThrownBy(() -> portal.redefinirSenha(EMAIL, "654321", "senha-nova-1", "1.1.1.1", "iPhone"))
			.isInstanceOfSatisfying(RegraNegocioException.class, e -> {
				assertThat(e.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
				assertThat(e.getBody().getDetail()).isEqualTo(PortalService.EQUIPE_TROCA_NO_PAINEL);
			});
		verify(contas, never()).save(any());
	}

	private void codigoValido(FinalidadeCodigo finalidade, String codigo) {
		when(codigos.findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(EMAIL, finalidade))
			.thenReturn(Optional.of(new CodigoPortal(EMAIL, finalidade, PortalService.hash(codigo), relogio.agora,
					relogio.agora.plus(Duration.ofMinutes(10)))));
	}

}
