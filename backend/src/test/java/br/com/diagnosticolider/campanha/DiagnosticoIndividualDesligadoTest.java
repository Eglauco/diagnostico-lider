package br.com.diagnosticolider.campanha;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.relatorio.PreviaLinkService;

/**
 * Com o diagnóstico individual desligado (30/12/2026), o link geral leva ao portal e ninguém começa um por ele. O de uma empresa abre e começa
 * do mesmo jeito, ligado ou desligado.
 */
class DiagnosticoIndividualDesligadoTest {

	private final CampanhaRepository campanhas = mock(CampanhaRepository.class);

	private final PaginaDoLink pagina = mock(PaginaDoLink.class);

	private final ArquivosDoDiagnostico arquivos = mock(ArquivosDoDiagnostico.class);

	private final Campanha geral = mock(Campanha.class);

	private final Campanha daEmpresa = mock(Campanha.class);

	@BeforeEach
	void umLinkGeralEOdeUmaEmpresa() {
		RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
		Empresa empresa = mock(Empresa.class);
		when(empresa.getNome()).thenReturn("Vale Norte");
		when(geral.isAtiva()).thenReturn(true);
		when(geral.getCodigo()).thenReturn("geral");
		when(daEmpresa.isAtiva()).thenReturn(true);
		when(daEmpresa.getCodigo()).thenReturn("vale-norte");
		when(daEmpresa.getEmpresa()).thenReturn(empresa);
		when(daEmpresa.vinculadaAEmpresa()).thenReturn(true);
		existe("geral", geral);
		existe("vale-norte", daEmpresa);
		when(arquivos.avisos()).thenReturn("");
		when(pagina.responder(any())).thenReturn(ResponseEntity.ok("a página"));
	}

	@AfterEach
	void soltarOPedido() {
		RequestContextHolder.resetRequestAttributes();
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = "geral")
	void oLinkGeralLevaAoPortal(String codigo) {
		ResponseEntity<String> resposta = links(false).pagina(codigo);

		assertThat(resposta.getStatusCode().value()).isEqualTo(302);
		assertThat(resposta.getHeaders().getLocation()).hasToString("/portal-lider");
		verify(pagina, never()).responder(any());
	}

	@Test
	void oLinkDaEmpresaAbreComOConviteDela() {
		assertThat(links(false).pagina("vale-norte").getBody()).isEqualTo("a página");
		verify(pagina).responder(contains("Vale Norte convida você para o Diagnóstico de Carreira do Líder."));
	}

	/** O endereço errado continua na tela que explica: não é o link geral. */
	@Test
	void umLinkQueNaoExisteNaoVaiParaOPortal() {
		assertThat(links(false).pagina("nao-existe").getStatusCode().value()).isEqualTo(200);
	}

	@Test
	void ligadoOLinkGeralAbreODiagnostico() {
		assertThat(links(true).pagina(null).getStatusCode().value()).isEqualTo(200);
		verify(pagina).responder(contains("/diagnostico"));
	}

	@Test
	void ninguemComecaPeloLinkGeral() {
		assertThatThrownBy(() -> servico(false).campanhaAtiva("geral")).isInstanceOf(NaoEncontradoException.class);
		assertThat(servico(true).campanhaAtiva("geral")).isSameAs(geral);
		assertThat(servico(false).campanhaAtiva("vale-norte")).isSameAs(daEmpresa);
	}

	private void existe(String codigo, Campanha campanha) {
		when(campanhas.findByCodigo(codigo)).thenReturn(Optional.of(campanha));
		when(campanhas.findByCodigoAndAtivaTrue(codigo)).thenReturn(Optional.of(campanha));
	}

	private PreviaLinkController links(boolean individual) {
		return new PreviaLinkController(campanhas, mock(PreviaLinkService.class), pagina, arquivos, new DiagnosticoIndividual(individual),
				new AppProperties("https://exemplo.com", null, null, null, null));
	}

	private CampanhaService servico(boolean individual) {
		return new CampanhaService(campanhas, null, null, null, new DiagnosticoIndividual(individual), Clock.systemUTC());
	}

}
