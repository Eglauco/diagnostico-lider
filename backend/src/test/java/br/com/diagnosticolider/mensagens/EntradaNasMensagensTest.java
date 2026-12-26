package br.com.diagnosticolider.mensagens;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.portal.PortalService.Pessoa;
import br.com.diagnosticolider.portal.TermosDeUso;

/** Quem usa as Mensagens, e o que depende dos Termos de uso: escrever, sim; ler, apagar e recusar, não. */
class EntradaNasMensagensTest {

	private final LideresDaComunidade lideres = mock(LideresDaComunidade.class);

	private final ChavesGerais chaves = mock(ChavesGerais.class);

	private final EntradaNasMensagens entrada = new EntradaNasMensagens(lideres, mock(BancoDasConversas.class), chaves, Clock.systemUTC());

	@BeforeEach
	void ligadas() {
		ChavesGerais.Geral geral = mock(ChavesGerais.Geral.class);
		when(geral.ligadas()).thenReturn(true);
		when(chaves.agora()).thenReturn(geral);
		when(lideres.entrar(any())).thenReturn(mock(LideresDaComunidade.Eu.class));
	}

	private static Pessoa lider(boolean aceitarTermos) {
		return new Pessoa(7L, "conta7@exemplo.test", "Simone Cardoso", true, false, null, null, null, null, false, null, null, false, aceitarTermos);
	}

	@Test
	void semOsTermosAPessoaLeMasNaoEscreve() {
		assertThat(entrada.entrar(lider(true))).isNotNull();
		assertThatThrownBy(() -> entrada.paraConversar(lider(true))).hasMessageContaining(TermosDeUso.FALTA_ACEITAR);
		assertThat(entrada.paraConversar(lider(false))).isNotNull();
	}

}
