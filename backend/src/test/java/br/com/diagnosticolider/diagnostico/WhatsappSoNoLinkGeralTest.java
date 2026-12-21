package br.com.diagnosticolider.diagnostico;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.campanha.Campanha;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.diagnostico.DiagnosticoDtos.IniciarRequest;
import br.com.diagnosticolider.empresa.Empresa;

/**
 * O WhatsApp só no link geral (desde 20/12/2026): o diagnóstico pela empresa é só um diagnóstico, não capta contato. Nem
 * um número enviado por engano é guardado; no link geral o WhatsApp continua obrigatório e conferido.
 */
class WhatsappSoNoLinkGeralTest {

	private static IniciarRequest pedido(String whatsapp) {
		return new IniciarRequest("Carla Dias", "carla@exemplo.com", whatsapp, null, null, null, null);
	}

	private static Campanha daEmpresa() {
		Empresa empresa = mock(Empresa.class);
		when(empresa.getNome()).thenReturn("Vale Norte");
		Campanha campanha = mock(Campanha.class);
		when(campanha.vinculadaAEmpresa()).thenReturn(true);
		when(campanha.getEmpresa()).thenReturn(empresa);
		return campanha;
	}

	private static Campanha geral() {
		Campanha campanha = mock(Campanha.class);
		when(campanha.vinculadaAEmpresa()).thenReturn(false);
		return campanha;
	}

	@Test
	void oLinkDaEmpresaNaoPedeNemGuardaOWhatsapp() {
		assertThat(DiagnosticoService.respondente(daEmpresa(), pedido(null)).getWhatsapp()).isNull();
		Respondente comNumero = DiagnosticoService.respondente(daEmpresa(), pedido("(11) 98765-4321"));
		assertThat(comNumero.getWhatsapp()).isNull();
		assertThat(comNumero.getEmpresaInformada()).isEqualTo("Vale Norte");
	}

	@Test
	void oLinkGeralContinuaPedindoOWhatsapp() {
		assertThatThrownBy(() -> DiagnosticoService.respondente(geral(), pedido(" ")))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("detail='Informe seu WhatsApp.'");
		assertThat(DiagnosticoService.respondente(geral(), pedido("(11) 98765-4321")).getWhatsapp())
			.isEqualTo("5511987654321");
	}

}
