package br.com.diagnosticolider.compartilhado;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** As contas de teste só aparecem no painel, e só com a chave ligada. */
class MundoDoPainelTest {

	@AfterEach
	void limpar() {
		RequestContextHolder.resetRequestAttributes();
	}

	private static boolean pedindo(String endereco, String teste) {
		var pedido = new MockHttpServletRequest("GET", endereco);
		if (teste != null) {
			pedido.setParameter("teste", teste);
		}
		RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(pedido));
		return MundoDoPainel.teste();
	}

	@Test
	void soNoPainelESoComAChaveLigada() {
		assertThat(MundoDoPainel.teste()).as("um agendador, sem pedido nenhum").isFalse();
		assertThat(pedindo("/api/admin/loja/pedidos", null)).isFalse();
		assertThat(pedindo("/api/admin/loja/pedidos", "true")).isTrue();
		assertThat(pedindo("/api/admin/loja/pedidos", "sim")).isFalse();
		assertThat(pedindo("/api/portal/ranking", "true")).as("ninguém troca de lado pelo endereço, no portal").isFalse();
		assertThat(pedindo("/api/app/v1/config", "true")).isFalse();
	}

}
