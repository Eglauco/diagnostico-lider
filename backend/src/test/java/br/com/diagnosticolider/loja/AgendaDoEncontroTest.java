package br.com.diagnosticolider.loja;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;

class AgendaDoEncontroTest {

	private static final UUID CODIGO = UUID.fromString("0f5b1d2e-3c4a-4b6d-8e9f-a0b1c2d3e4f5");

	private static AgendaDoEncontro encontro(String titulo, int sequencia) {
		return new AgendaDoEncontro(CODIGO, sequencia, titulo, Instant.parse("2027-01-14T22:00:00Z"), Instant.parse("2027-01-14T23:00:00Z"),
				"https://app.exemplo.test/portal-lider/loja/pedidos#pedido-2401", "app.exemplo.test");
	}

	@Test
	void oArquivoTemOQueUmaAgendaPrecisa() {
		String ics = encontro("Exigir com respeito", 0).ics(Instant.parse("2026-12-27T12:00:00Z"));
		assertThat(ics).startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n").endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n");
		assertThat(ics).contains("\r\nUID:encontro-" + CODIGO + "@app.exemplo.test\r\n", "\r\nSEQUENCE:0\r\n", "\r\nDTSTART:20270114T220000Z\r\n",
				"\r\nDTEND:20270114T230000Z\r\n", "\r\nSUMMARY:Exigir com respeito\r\n", "\r\nTRIGGER:-PT15M\r\n");
		assertThat(ics).doesNotContain("\n\n");
	}

	/** Uma data nova sobe a sequência e mantém o UID: a agenda move o compromisso em vez de criar outro. */
	@Test
	void aMudancaDeDataMexeNoMesmoCompromisso() {
		assertThat(encontro("Exigir com respeito", 2).ics(Instant.EPOCH)).contains("UID:encontro-" + CODIGO + "@", "SEQUENCE:2");
	}

	@Test
	void linhasDeAte75BytesComVirgulasEAcentosInteiros() {
		String ics = encontro("Chega de “deixa que eu faço”; combinado é combinado, com dono, com data e sem procurar culpado nenhum", 0).ics(Instant.EPOCH);
		for (String linha : ics.split("\r\n")) {
			assertThat(linha.getBytes(StandardCharsets.UTF_8).length).as(linha).isLessThanOrEqualTo(75);
		}
		String inteiro = ics.replace("\r\n ", "");
		assertThat(inteiro).contains("SUMMARY:Chega de “deixa que eu faço”\\; combinado é combinado\\, com dono\\, com data e sem procurar culpado nenhum\r\n");
	}

	@Test
	void oGoogleAgendaJaVaiPreenchido() {
		assertThat(encontro("Quem é o adulto da sala?", 0).google())
			.startsWith("https://calendar.google.com/calendar/render?action=TEMPLATE&text=Quem%20%C3%A9%20o%20adulto%20da%20sala%3F")
			.contains("&dates=20270114T220000Z/20270114T230000Z&")
			.endsWith("&location=On-line");
	}

}
