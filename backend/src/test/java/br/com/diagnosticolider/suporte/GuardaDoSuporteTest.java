package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.depois;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.CorrenteDoRegistro.Linha;
import br.com.diagnosticolider.suporte.Exemplos.Relogio;
import tools.jackson.databind.json.JsonMapper;

/** A prova fora do banco: quem mexe no registro, refazendo todas as marcas, ainda fica diferente do que a S3 guardou. */
class GuardaDoSuporteTest {

	private final Armazenamento s3 = mock(Armazenamento.class);

	private final GuardaDoSuporte guarda = new GuardaDoSuporte(mock(BancoDoSuporte.class), mock(JdbcClient.class), mock(RegistroDoSuporte.class),
			mock(AjustesDoSuporte.class), s3, JsonMapper.builder().build(), mock(PlatformTransactionManager.class), new Relogio(depois(0)));

	private static Linha linha(int seq, int marca) {
		return new Linha(9, seq, depois(seq), "TEXTO", Quem.LIDER, null, null, null, null, null, new byte[] { (byte) marca });
	}

	private static String guardada(int seq, int marca) {
		return seq + ":" + HexFormat.of().toHexDigits((byte) marca);
	}

	private void guardou(String... noites) {
		StringBuilder json = new StringBuilder();
		for (int i = 0; i < noites.length; i++) {
			json.append(i == 0 ? "" : ",").append("\"2026-12-2").append(i + 1).append("\":\"").append(noites[i]).append('"');
		}
		when(s3.ler("suporte/registro/atendimentos/9.json"))
			.thenReturn(Optional.of(("{\"corrente\":9,\"noites\":{" + json + "}}").getBytes(StandardCharsets.UTF_8)));
	}

	@Test
	void oQueFoiGuardadoContinuaLaIgual() {
		guardou(guardada(2, 20), guardada(3, 30));
		assertThat(guarda.diferente(9, List.of(linha(1, 10), linha(2, 20), linha(3, 30), linha(4, 40)))).isEmpty();
	}

	@Test
	void tirarAsUltimasLinhasAparece() {
		guardou(guardada(2, 20), guardada(3, 30));
		assertThat(guarda.diferente(9, List.of(linha(1, 10), linha(2, 20)))).contains(3);
		assertThat(guarda.diferente(9, List.of())).as("a primeira que falta").contains(2);
	}

	@Test
	void umaLinhaRefeitaAparece() {
		guardou(guardada(2, 20), guardada(3, 30));
		assertThat(guarda.diferente(9, List.of(linha(1, 10), linha(2, 21), linha(3, 31)))).contains(2);
	}

	@Test
	void semNenhumaNoiteGuardadaNaoHaOQueComparar() {
		when(s3.ler("suporte/registro/atendimentos/9.json")).thenReturn(Optional.empty());
		assertThat(guarda.diferente(9, List.of(linha(1, 10)))).isEmpty();
	}

}
