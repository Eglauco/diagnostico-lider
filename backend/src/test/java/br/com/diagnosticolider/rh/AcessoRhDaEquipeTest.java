package br.com.diagnosticolider.rh;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.Usuario;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.campanha.LinksDaEmpresa;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.notificacao.Correio;

/**
 * A equipe do painel no Portal do Gestor: entrando com a senha do painel (a conta do Portal do
 * Líder), vê todas as empresas e as visitas dela não entram no histórico dos gestores. Pelo código
 * ou pelo botão do e-mail ela não entra: o e-mail sozinho não pode abrir todas as empresas.
 */
class AcessoRhDaEquipeTest {

	private static final Instant AGORA = Instant.parse("2026-12-02T12:00:00Z");

	private static final String ANA = "ana@painel.com";

	private final EmpresaRepository empresas = mock(EmpresaRepository.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);

	private final CodigoRhRepository codigos = mock(CodigoRhRepository.class);

	private final AcessoRhRepository acessos = mock(AcessoRhRepository.class);

	private final AtividadeRhRepository atividades = mock(AtividadeRhRepository.class);

	private final Correio correio = mock(Correio.class);

	private final LinksDaEmpresa links = mock(LinksDaEmpresa.class);

	private final Empresa acme = empresa(1L, "Acme");

	private AcessoRhService servico;

	@BeforeEach
	void montar() {
		Clock clock = Clock.fixed(AGORA, ZoneOffset.UTC);
		when(links.codigos(anyList())).thenReturn(Map.of(1L, "acme", 2L, "beta", 3L, "ceu"));
		when(correio.ativo()).thenReturn(true);
		// Os mocks das empresas nascem antes do when (criar um mock no meio de outro stub quebra o Mockito).
		var todas = List.of(acme, empresa(2L, "Beta"), empresa(3L, "Céu Azul"));
		when(empresas.findAll(any(Sort.class))).thenReturn(todas);
		servico = new AcessoRhService(codigos, acessos, atividades, empresas, new ProtecaoRh(clock), correio,
				mock(ITemplateEngine.class), clock, new AppProperties("https://exemplo.com", null, null, null, null),
				links, usuarios);
	}

	private static Empresa empresa(Long id, String nome) {
		Empresa empresa = mock(Empresa.class);
		when(empresa.getId()).thenReturn(id);
		when(empresa.getNome()).thenReturn(nome);
		return empresa;
	}

	/** Ana tem acesso ao painel (ativa ou não) e também está na lista de gestores da Acme. */
	private void anaNoPainel(boolean ativa) {
		var ana = new Usuario("Ana Souza", ANA, "{x}hash", AGORA.minus(Duration.ofDays(30)));
		if (!ativa) {
			ana.desativar(AGORA.minus(Duration.ofDays(1)));
		}
		when(usuarios.findByEmailIgnoreCase(ANA)).thenReturn(Optional.of(ana));
		when(empresas.dosGestores(ANA)).thenReturn(List.of(acme));
	}

	private static void recusa(ThrowingCallable acao, HttpStatus status, String trecho) {
		assertThatThrownBy(acao).isInstanceOfSatisfying(RegraNegocioException.class, e -> {
			assertThat(e.getStatusCode()).isEqualTo(status);
			assertThat(e.getBody().getDetail()).contains(trecho);
		});
	}

	@Test
	void comASenhaDoPainelAEquipeVeTodasAsEmpresas() {
		anaNoPainel(true);

		var gestor = servico.gestorDoPortal(" Ana@Painel.com ").orElseThrow();

		assertThat(gestor.equipe()).isTrue();
		assertThat(gestor.empresas()).extracting(AcessoRhService.EmpresaDoGestor::nome)
			.containsExactly("Acme", "Beta", "Céu Azul");
		assertThat(gestor.empresas()).extracting(AcessoRhService.EmpresaDoGestor::codigo)
			.containsExactly("acme", "beta", "ceu");
		assertThat(gestor.acompanha(3L)).isTrue();
	}

	@Test
	void oGestorVeSoAsEmpresasDaLista() {
		when(usuarios.findByEmailIgnoreCase("rh@acme.com")).thenReturn(Optional.empty());
		when(empresas.dosGestores("rh@acme.com")).thenReturn(List.of(acme));

		var gestor = servico.gestorDoPortal("rh@acme.com").orElseThrow();

		assertThat(gestor.equipe()).isFalse();
		assertThat(gestor.empresas()).extracting(AcessoRhService.EmpresaDoGestor::nome).containsExactly("Acme");
		assertThat(gestor.acompanha(3L)).isFalse();
		verify(empresas, never()).findAll(any(Sort.class));
	}

	@Test
	void quemSaiDaEquipeVoltaAVerSoAsEmpresasDaLista() {
		anaNoPainel(false);

		var gestor = servico.gestorDoPortal(ANA).orElseThrow();
		assertThat(gestor.equipe()).isFalse();
		assertThat(gestor.empresas()).hasSize(1);

		when(empresas.dosGestores(ANA)).thenReturn(List.of());
		assertThat(servico.gestorDoPortal(ANA)).isEmpty();
	}

	@Test
	void aEquipeNaoRecebeCodigoNemConvite() {
		anaNoPainel(true);

		servico.pedirCodigo(ANA, "1.1.1.1", "acme");
		verify(codigos, never()).save(any());

		when(empresas.findById(1L)).thenReturn(Optional.of(acme));
		when(acme.getGestores()).thenReturn(List.of(ANA));
		recusa(() -> servico.convidar(1L, ANA), HttpStatus.CONFLICT, "senha do painel");

		verify(correio, never()).enviar(any(), any());
	}

	@Test
	void aEquipeNaoEntraPeloBotaoNemComUmAcessoAntigoDeGestora() {
		anaNoPainel(true);
		var botao = new CodigoRh(ANA, CodigoRh.Tipo.CONVITE, null, AcessoRhService.hash("botao"),
				AGORA.minus(Duration.ofDays(1)), AGORA.plus(Duration.ofDays(6)));
		when(codigos.findByLinkHash(AcessoRhService.hash("botao"))).thenReturn(Optional.of(botao));

		recusa(() -> servico.entrarComLink("botao", "1.1.1.1", "iPhone"), HttpStatus.FORBIDDEN, "senha do painel");
		verify(acessos, never()).save(any());

		// Entrou por código quando ainda era só gestora: o acesso deixa de valer, e ela entra com a senha.
		var antigo = new AcessoRh(ANA, AcessoRhService.hash("token"), AGORA.minus(Duration.ofDays(2)),
				AcessoRhService.LEMBRAR, "iPhone");
		when(acessos.findByTokenHash(AcessoRhService.hash("token"))).thenReturn(Optional.of(antigo));
		assertThat(servico.gestor("token")).isEmpty();
	}

	@Test
	void asVisitasDaEquipeNaoEntramNoHistoricoDosGestores() {
		var daAcme = List.of(new AcessoRhService.EmpresaDoGestor(1L, "Acme", "acme"));

		var equipe = new AcessoRhService.Gestor(null, ANA, daAcme, false, true);
		servico.registrarEntrada(equipe, "iPhone");
		servico.registrar(equipe, 1L, AtividadeRh.Tipo.ABRIU, "iPhone");
		verify(atividades, never()).save(any());

		var gestor = new AcessoRhService.Gestor(null, "rh@acme.com", daAcme, false, false);
		servico.registrarEntrada(gestor, "iPhone");
		servico.registrar(gestor, 1L, AtividadeRh.Tipo.ABRIU, "iPhone");
		verify(atividades, times(2)).save(any());
	}

}
