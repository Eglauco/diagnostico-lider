package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.notificacao.EmailSender;

/** As regras puras dos avisos: o número do sino, a máscara do e-mail, o dia do resumo e os textos do e-mail. */
class AvisosDoPortalTest {

	private static final Instant AGORA = Instant.parse("2026-12-09T12:00:00Z");

	private static AvisoPortal aviso(TipoDeAviso tipo, String chave) {
		Instant quando = AGORA.minus(Duration.ofHours(2));
		return new AvisoPortal(1L, new ProdutoresDeAvisos.Desejado(tipo, chave, "Título", "Texto", null, null, quando), quando, AGORA);
	}

	@Test
	void oNumeroDoSinoContaSoOsAvisosParaVoceQueChegaramDesdeAUltimaVez() {
		List<AvisoPortal> sino = List.of(aviso(TipoDeAviso.CERTIFICADO, "c"), aviso(TipoDeAviso.REVISAO, "r"),
				aviso(TipoDeAviso.NOVIDADE, "n"), aviso(TipoDeAviso.EM_BREVE, "e"));

		AvisosDoPortal.Contagem antes = AvisosDoPortal.contagem(sino, AGORA.minus(Duration.ofDays(1)));
		assertThat(antes.novos()).as("as novidades do portal entram na lista sem tocar o sino").isEqualTo(2);
		assertThat(antes.naoLidos()).isEqualTo(4);

		AvisosDoPortal.Contagem depois = AvisosDoPortal.contagem(sino, AGORA.plusSeconds(1));
		assertThat(depois.novos()).as("abrir o sino zera o número").isZero();
		assertThat(depois.naoLidos()).as("e não marca nada como lido").isEqualTo(4);
	}

	@Test
	void semNuncaTerAbertoOSinoTudoQueEParaVoceENovo() {
		assertThat(AvisosDoPortal.contagem(List.of(aviso(TipoDeAviso.INDICACAO, "i")), null).novos()).isEqualTo(1);
	}

	@Test
	void soAsNovidadesDoPortalNaoSaoParaVoce() {
		for (TipoDeAviso tipo : TipoDeAviso.values()) {
			assertThat(tipo.paraVoce()).as(tipo.name()).isEqualTo(tipo.categoria() != TipoDeAviso.Categoria.NOVIDADES);
		}
		assertThat(TipoDeAviso.Categoria.ESSENCIAIS.opcional()).isFalse();
	}

	@Test
	void mascaraOEmailDoLinkDeDescadastro() {
		assertThat(AvisosDoPortal.mascarar("clara@empresa.com.br")).isEqualTo("cl•••@empresa.com.br");
		assertThat(AvisosDoPortal.mascarar("ab@x.com")).isEqualTo("a•••@x.com");
		assertThat(AvisosDoPortal.mascarar("a@x.com")).isEqualTo("a•••@x.com");
		assertThat(AvisosDoPortal.mascarar("sem-arroba")).isEmpty();
		assertThat(AvisosDoPortal.mascarar(null)).isEmpty();
	}

	@Test
	void oResumoSaiNaSegundaOuNoPrimeiroDiaUtilDepoisDoFeriado() {
		assertThat(DiaDoResumo.pascoa(2026)).isEqualTo(LocalDate.of(2026, 4, 5));
		assertThat(DiaDoResumo.pascoa(2027)).isEqualTo(LocalDate.of(2027, 3, 28));
		// Uma segunda comum.
		assertThat(DiaDoResumo.da(LocalDate.of(2026, 12, 14), DayOfWeek.MONDAY)).isEqualTo(LocalDate.of(2026, 12, 14));
		// Finados e a Independência numa segunda: sai na terça.
		assertThat(DiaDoResumo.da(LocalDate.of(2026, 11, 2), DayOfWeek.MONDAY)).isEqualTo(LocalDate.of(2026, 11, 3));
		assertThat(DiaDoResumo.da(LocalDate.of(2026, 9, 7), DayOfWeek.MONDAY)).isEqualTo(LocalDate.of(2026, 9, 8));
		// Carnaval (segunda e terça): sai na quarta.
		assertThat(DiaDoResumo.da(LocalDate.of(2027, 2, 8), DayOfWeek.MONDAY)).isEqualTo(LocalDate.of(2027, 2, 10));
		// Natal numa segunda.
		assertThat(DiaDoResumo.da(LocalDate.of(2028, 12, 25), DayOfWeek.MONDAY)).isEqualTo(LocalDate.of(2028, 12, 26));
	}

	@Test
	void escreveOTempoComoNaMinhaJornada() {
		assertThat(ProdutoresDeAvisos.tempo(0)).isEqualTo("0 min");
		assertThat(ProdutoresDeAvisos.tempo(45)).isEqualTo("45 min");
		assertThat(ProdutoresDeAvisos.tempo(60)).isEqualTo("1 h");
		assertThat(ProdutoresDeAvisos.tempo(80)).isEqualTo("1 h 20 min");
		assertThat(ProdutoresDeAvisos.tempo(610)).isEqualTo("10 h");
		assertThat(ProdutoresDeAvisos.tempo(1234 * 60)).isEqualTo("1.234 h");
	}

	@Test
	void escreveOPeriodoEOHorarioDoResumo() {
		assertThat(ResumoSemanal.periodo(LocalDate.of(2026, 12, 7), LocalDate.of(2026, 12, 13))).isEqualTo("7 a 13 de dezembro");
		assertThat(ResumoSemanal.periodo(LocalDate.of(2026, 11, 30), LocalDate.of(2026, 12, 6)))
			.isEqualTo("30 de novembro a 6 de dezembro");
		assertThat(ResumoSemanal.periodo(LocalDate.of(2026, 12, 28), LocalDate.of(2027, 1, 3)))
			.isEqualTo("28 de dezembro de 2026 a 3 de janeiro de 2027");
		assertThat(ResumoSemanal.hora("07:30")).isEqualTo("7h30");
		assertThat(ResumoSemanal.hora("07:00")).isEqualTo("7h");
		assertThat(ResumoSemanal.hora("19:05")).isEqualTo("19h05");

		ResumoSemanal.Horario semHorario = ResumoSemanal.horario(null);
		assertThat(semHorario.texto()).isNull();
		assertThat(semHorario.dica()).isNotBlank();
		ResumoSemanal.Horario util = ResumoSemanal.horario(new AtividadeNoPortal.Horario(List.of(0, 1, 2, 3, 4), "18:00", null));
		assertThat(util.texto()).isEqualTo("Seu horário de estudo: de segunda a sexta, às 18h.");
		ResumoSemanal.Horario comDuracao = ResumoSemanal.horario(new AtividadeNoPortal.Horario(List.of(1, 3), "07:30", 30));
		assertThat(comDuracao.texto()).startsWith("Seu horário de estudo: ").endsWith(", às 7h30, por 30 min.");
	}

	@Test
	void oResumoLevaODescadastroEmUmCliqueOListIdEAChaveDeIdempotencia() {
		String descadastro = "https://portal.exemplo.com.br/api/public/avisos/descadastro?t=abcdefghijklmnopqrstuv";
		ResumoSemanal.Modelo modelo = new ResumoSemanal.Modelo("Sua semana: 1 h de estudo", null, "Clara", null, null, null, null,
				true, 50, null, List.of(), null, null, List.of(), List.of(), null, null, null, null, null, false, null, null, null,
				null, null, null, null);
		ResumoSemanal.Composicao c = new ResumoSemanal.Composicao(modelo, "<html></html>", "Texto puro", descadastro, null);

		EmailSender.Mensagem m = EnvioResumoSemanal.mensagem("clara@empresa.com.br", c, "sua-semana-1-2026-12-14");

		assertThat(m.para()).containsExactly("clara@empresa.com.br");
		assertThat(m.assunto()).isEqualTo("Sua semana: 1 h de estudo");
		assertThat(m.extras().texto()).isEqualTo("Texto puro");
		assertThat(m.extras().chave()).isEqualTo("sua-semana-1-2026-12-14");
		assertThat(m.extras().cabecalhos()).containsExactlyInAnyOrderEntriesOf(Map.of("List-Unsubscribe", "<" + descadastro + ">",
				"List-Unsubscribe-Post", "List-Unsubscribe=One-Click", "List-Id", "Sua semana <sua-semana.portal.exemplo.com.br>"));
	}

}
