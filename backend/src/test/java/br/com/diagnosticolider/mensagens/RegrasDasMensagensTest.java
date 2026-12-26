package br.com.diagnosticolider.mensagens;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/** A hora da pergunta do combinado, os avisos de quem recebe e o freio de quem escreve rápido demais. */
class RegrasDasMensagensTest {

	private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

	private static final Instant MANHA = Instant.parse("2026-12-23T12:00:00Z");

	@Test
	void aPerguntaChegaNoFimDaTardeDeOndeAPessoaEsta() {
		LocalDate dia = LocalDate.of(2026, 12, 28);
		assertThat(RegrasDasMensagens.perguntarEm(dia, BRASILIA, MANHA)).isEqualTo(Instant.parse("2026-12-28T20:30:00Z"));
		assertThat(RegrasDasMensagens.perguntarEm(dia, ZoneId.of("America/Manaus"), MANHA)).isEqualTo(Instant.parse("2026-12-28T21:30:00Z"));
	}

	@Test
	void oCombinadoDeHojeFeitoNoFimDaTardeGanhaDuasHoras() {
		Instant seisDaTarde = Instant.parse("2026-12-23T21:00:00Z");
		assertThat(RegrasDasMensagens.perguntarEm(LocalDate.of(2026, 12, 23), BRASILIA, seisDaTarde)).isEqualTo(seisDaTarde.plus(Duration.ofHours(2)));
	}

	@Test
	void osNomesCabemNumaLinha() {
		assertThat(RegrasDasMensagens.nomes(List.of())).isEmpty();
		assertThat(RegrasDasMensagens.nomes(List.of("Ana"))).isEqualTo("Ana");
		assertThat(RegrasDasMensagens.nomes(List.of("Ana", "Bruno"))).isEqualTo("Ana e Bruno");
		assertThat(RegrasDasMensagens.nomes(List.of("Ana", "Bruno", "Carla"))).isEqualTo("Ana, Bruno e Carla");
		assertThat(RegrasDasMensagens.nomes(List.of("Ana", "Bruno", "Carla", "Davi", "Eva"))).isEqualTo("Ana, Bruno e mais 3");
	}

	@Test
	void oAvisoDeGolpeSoApareceNosPrimeirosDias() {
		Instant aceita = MANHA.minus(Duration.ofDays(1));
		assertThat(AlertaDaMensagem.de("Faz um PIX para mim?", MANHA, aceita)).isEqualTo("pix");
		assertThat(AlertaDaMensagem.de("Veja https://exemplo.com/a", MANHA, aceita)).isEqualTo("link");
		assertThat(AlertaDaMensagem.de("Me chama no WhatsApp", MANHA, aceita)).isEqualTo("fora");
		assertThat(AlertaDaMensagem.de("Como você fez a conversa com a equipe?", MANHA, aceita)).isNull();
		Instant faz4Dias = MANHA.minus(Duration.ofDays(4));
		assertThat(AlertaDaMensagem.de("Faz um PIX para mim?", MANHA, faz4Dias)).isNull();
		assertThat(AlertaDaMensagem.de("Veja https://exemplo.com/a", MANHA, faz4Dias)).isNull();
	}

	@Test
	void aOfensaPesadaChegaCobertaSempre() {
		assertThat(AlertaDaMensagem.de("vou te matar", MANHA, MANHA.minus(Duration.ofDays(400)))).isEqualTo(AlertaDaMensagem.OFENSA);
		assertThat(AlertaDaMensagem.de("vou te matar", MANHA, null)).isEqualTo(AlertaDaMensagem.OFENSA);
		assertThat(AlertaDaMensagem.de(null, MANHA, null)).isNull();
	}

	@Test
	void vinteEmTrintaSegundosEDepoisEspera() {
		AtomicReference<Instant> hora = new AtomicReference<>(MANHA);
		RitmoDasMensagens ritmo = new RitmoDasMensagens(new Clock() {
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
				return hora.get();
			}
		});
		for (int i = 0; i < RegrasDasMensagens.RAJADA; i++) {
			assertThatCode(() -> ritmo.escrever(1)).doesNotThrowAnyException();
		}
		assertThatThrownBy(() -> ritmo.escrever(1))
			.isInstanceOfSatisfying(RegraNegocioException.class, e -> assertThat(e.getStatusCode().value()).isEqualTo(429));
		assertThatCode(() -> ritmo.escrever(2)).as("cada pessoa tem o seu ritmo").doesNotThrowAnyException();
		hora.set(MANHA.plus(RegrasDasMensagens.JANELA_DA_RAJADA).plusSeconds(1));
		assertThatCode(() -> ritmo.escrever(1)).doesNotThrowAnyException();
	}

	@Test
	void abrirConversasEProcurarTemOSeuLimiteSemTirarODeEscrever() {
		RitmoDasMensagens ritmo = new RitmoDasMensagens(Clock.fixed(MANHA, ZoneOffset.UTC));
		for (int i = 0; i < RitmoDasMensagens.LEITURAS; i++) {
			ritmo.ler(1);
		}
		for (int i = 0; i < RitmoDasMensagens.BUSCAS; i++) {
			ritmo.procurar(1);
		}
		assertThatThrownBy(() -> ritmo.ler(1))
			.isInstanceOfSatisfying(RegraNegocioException.class, e -> assertThat(e.getStatusCode().value()).isEqualTo(429));
		assertThatThrownBy(() -> ritmo.procurar(1))
			.isInstanceOfSatisfying(RegraNegocioException.class, e -> assertThat(e.getStatusCode().value()).isEqualTo(429));
		assertThatCode(() -> ritmo.escrever(1)).doesNotThrowAnyException();
	}

	@Test
	void umCodigoComCaractereDeControleNaoChegaAoBanco() {
		assertThat(Conferencia.codigo(" ana-prado-x1y2 ")).isEqualTo("ana-prado-x1y2");
		assertThat(Conferencia.codigo("ana\u0000prado")).isEmpty();
		assertThat(Conferencia.codigo("a".repeat(121))).isEmpty();
		assertThat(Conferencia.codigo(null)).isEmpty();
	}

}
