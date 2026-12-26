package br.com.diagnosticolider.suporte;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.Atendimento.Situacao;

class AtendimentoTest {

	private static final Instant AS_DEZ = Instant.parse("2026-12-23T13:00:00Z");

	private static final long ANA = 1;

	private static final long BRUNO = 2;

	private static Instant depois(int minutos) {
		return AS_DEZ.plusSeconds(minutos * 60L);
	}

	private static Atendimento novo(long id, Instant quando) {
		Atendimento a = new Atendimento();
		a.id = id;
		a.situacao = Situacao.NA_FILA;
		a.abertoEm = quando;
		a.naFilaDesde = quando;
		a.escreveuOLider(quando);
		return a;
	}

	@Test
	void assumirGuardaAEsperaDaPrimeiraVezSo() {
		Atendimento a = novo(7, AS_DEZ);
		a.assumir(ANA, Duration.ofMinutes(4), depois(4));
		assertThat(a.com(ANA)).isTrue();
		assertThat(a.espera).isEqualTo(240);
		a.voltarParaAFila(depois(6));
		assertThat(a.naFila()).isTrue();
		assertThat(a.voltou).isTrue();
		assertThat(a.preferidoId).isEqualTo(ANA);
		assertThat(a.naFilaDesde).as("o lugar que tinha").isEqualTo(AS_DEZ);
		a.assumir(BRUNO, Duration.ofMinutes(9), depois(9));
		assertThat(a.espera).isEqualTo(240);
		assertThat(a.voltou).isFalse();
	}

	@Test
	void umRecadoViraConversaQuandoOLiderVoltaAEscrever() {
		Atendimento a = novo(7, AS_DEZ);
		a.recado = true;
		assertThat(a.recadoSemVolta()).as("na fila").isTrue();
		a.assumir(ANA, Duration.ofMinutes(4), depois(4));
		a.escreveuAEquipe(Duration.ofMinutes(5), depois(5));
		a.leuOLider(a.ultimaSeq);
		assertThat(a.recadoSemVolta()).as("viu, e ainda não respondeu").isTrue();
		a.escreveuOLider(depois(90));
		assertThat(a.recadoSemVolta()).isFalse();
		a.passarPara(BRUNO, depois(95));
		assertThat(a.recadoSemVolta()).as("a mesma conversa, com outra pessoa da equipe").isFalse();
		a.encerrar(Fim.RESOLVIDO, Quem.EQUIPE, BRUNO, depois(100));
		a.reabrir(true, depois(700));
		a.escreveuOLider(depois(700));
		a.assumir(ANA, Duration.ZERO, depois(1_400));
		assertThat(a.recadoSemVolta()).as("reabriu à noite: é um recado de novo").isTrue();
	}

	@Test
	void aConversaSomaSoAteAUltimaPalavra() {
		Atendimento a = novo(7, AS_DEZ);
		a.assumir(ANA, Duration.ZERO, depois(0));
		a.escreveuAEquipe(Duration.ofMinutes(1), depois(1));
		a.escreveuOLider(depois(5));
		a.passarPara(BRUNO, depois(6));
		a.escreveuAEquipe(Duration.ofMinutes(8), depois(8));
		assertThat(a.resposta).as("a primeira resposta é a da Ana").isEqualTo(60);
		a.encerrar(Fim.INATIVIDADE, Quem.EQUIPE, BRUNO, depois(40));
		assertThat(a.conversa).as("5 minutos com a Ana e 2 com o Bruno").isEqualTo(420);
		assertThat(a.atendenteId).isEqualTo(BRUNO);
	}

	@Test
	void umSilencioLongoContaSoDezMinutosDeConversa() {
		Atendimento a = novo(7, AS_DEZ);
		a.assumir(ANA, Duration.ZERO, AS_DEZ);
		a.escreveuAEquipe(Duration.ofMinutes(1), depois(1));
		a.escreveuOLider(depois(16 * 60));
		a.escreveuAEquipe(Duration.ZERO, depois(16 * 60 + 2));
		a.encerrar(Fim.RESOLVIDO, Quem.EQUIPE, ANA, depois(16 * 60 + 30));
		assertThat(a.conversa).as("1 minuto, 10 da noite inteira e mais 2").isEqualTo(13 * 60);
	}

	@Test
	void aEsperaCoubeOuNaoNoQueATelaDisse() {
		Atendimento a = novo(7, AS_DEZ);
		a.assumir(ANA, Duration.ofMinutes(4), depois(4));
		assertThat(a.contaCerta).as("a tela não disse nenhum tempo").isNull();

		Atendimento naHora = novo(8, AS_DEZ);
		naHora.prometidoAte = depois(10);
		naHora.assumir(ANA, Duration.ofMinutes(10), depois(10));
		assertThat(naHora.contaCerta).isTrue();
		naHora.voltarParaAFila(depois(11));
		naHora.prometidoAte = depois(12);
		naHora.assumir(BRUNO, Duration.ofMinutes(40), depois(40));
		assertThat(naHora.contaCerta).as("só a primeira espera conta").isTrue();

		Atendimento tarde = novo(9, AS_DEZ);
		tarde.prometidoAte = depois(10);
		tarde.assumir(ANA, Duration.ofMinutes(11), depois(11));
		assertThat(tarde.contaCerta).isFalse();

		Atendimento cansou = novo(10, AS_DEZ);
		cansou.prometidoAte = depois(10);
		cansou.encerrar(Fim.DESISTENCIA, Quem.LIDER, null, depois(12));
		assertThat(cansou.contaCerta).as("esperou mais do que a tela disse, e saiu").isFalse();
		Atendimento saiuAntes = novo(11, AS_DEZ);
		saiuAntes.prometidoAte = depois(10);
		saiuAntes.encerrar(Fim.DESISTENCIA, Quem.LIDER, null, depois(3));
		assertThat(saiuAntes.contaCerta).as("não dá para saber").isNull();
	}

	@Test
	void quemVoltaParaAFilaEsperaDeNovoAPartirDali() {
		Atendimento a = novo(7, AS_DEZ);
		assertThat(a.esperaNaFilaDesde()).isEqualTo(AS_DEZ);
		a.assumir(ANA, Duration.ofMinutes(2), depois(2));
		a.voltarParaAFila(depois(30));
		assertThat(a.naFilaDesde).as("a ordem é pela primeira espera").isEqualTo(AS_DEZ);
		assertThat(a.esperaNaFilaDesde()).isEqualTo(depois(30));
	}

	@Test
	void aConversaQueMudaDeMaosNaoNasceParada() {
		Atendimento a = novo(7, AS_DEZ);
		a.assumir(ANA, Duration.ZERO, AS_DEZ);
		a.escreveuAEquipe(Duration.ZERO, depois(1));
		a.passarPara(BRUNO, depois(50));
		assertThat(a.silencio(depois(51))).as("a vez é do líder, e o silêncio recomeça com o Bruno").contains(Duration.ofMinutes(1));
		a.voltarParaAFila(depois(52));
		a.assumir(ANA, Duration.ZERO, depois(90));
		assertThat(a.silencio(depois(91))).contains(Duration.ofMinutes(1));
	}

	@Test
	void oSilencioContaSoDepoisDaMensagemDaEquipe() {
		Atendimento a = novo(7, AS_DEZ);
		a.assumir(ANA, Duration.ZERO, AS_DEZ);
		assertThat(a.silencio(depois(30))).isEmpty();
		a.escreveuAEquipe(Duration.ZERO, depois(1));
		assertThat(a.silencio(depois(11))).contains(Duration.ofMinutes(10));
		a.lembradoEm = depois(6);
		a.encerraEm = depois(16);
		a.perguntouEm = depois(2);
		a.escreveuOLider(depois(12));
		assertThat(a.silencio(depois(13))).isEmpty();
		assertThat(a.encerraEm).isNull();
		assertThat(a.lembradoEm).isNull();
		assertThat(a.perguntouEm).isNull();
		assertThat(a.esperandoDesde).isEqualTo(depois(12));
		a.escreveuOLider(depois(14));
		assertThat(a.esperandoDesde).as("espera desde a primeira sem resposta").isEqualTo(depois(12));
	}

	@Test
	void reabreOMesmoPorSeteDias() {
		Atendimento a = novo(7, AS_DEZ);
		a.assumir(ANA, Duration.ZERO, AS_DEZ);
		a.encerrar(Fim.RESOLVIDO, Quem.LIDER, null, depois(10));
		assertThat(a.podeReabrir(depois(10).plus(Duration.ofDays(7)).minusSeconds(1))).isTrue();
		assertThat(a.podeReabrir(depois(10).plus(Duration.ofDays(7)))).isFalse();
		a.reabrir(false, depois(60));
		assertThat(a.naFila()).isTrue();
		assertThat(a.voltou).isTrue();
		assertThat(a.fim).isNull();
		assertThat(a.encerradoEm).isNull();
		assertThat(a.reaberturas).isEqualTo(1);
		assertThat(a.preferidoId).isEqualTo(ANA);
		assertThat(a.naFilaDesde).isEqualTo(depois(60));
	}

	@Test
	void quemSaiDaFilaDepoisDeAtendidoGuardaQuemAtendeu() {
		Atendimento a = novo(7, AS_DEZ);
		assertThat(a.quemAtendeu()).as("ninguém ainda").isNull();
		a.assumir(ANA, Duration.ZERO, depois(1));
		a.encerrar(Fim.RESOLVIDO, Quem.LIDER, null, depois(5));
		a.reabrir(false, depois(10));
		a.encerrar(Fim.NAO_RESOLVIDO, Quem.LIDER, null, depois(12));
		assertThat(a.atendenteId).isNull();
		assertThat(a.quemAtendeu()).isEqualTo(ANA);
		a.reabrir(false, depois(20));
		assertThat(a.preferidoId).as("reabriu de novo, sem ninguém no meio").isEqualTo(ANA);
		a.assumir(BRUNO, Duration.ZERO, depois(21));
		assertThat(a.quemAtendeu()).isEqualTo(BRUNO);
	}

	@Test
	void quemEncerrouJaDisseSeResolveu() {
		assertThat(encerrado(Fim.RESOLVIDO, Quem.LIDER).disseQueResolveu()).isEqualTo("SIM");
		assertThat(encerrado(Fim.NAO_RESOLVIDO, Quem.LIDER).disseQueResolveu()).isEqualTo("NAO");
		assertThat(encerrado(Fim.DESISTENCIA, Quem.LIDER).disseQueResolveu()).isNull();
		assertThat(encerrado(Fim.RESOLVIDO, Quem.EQUIPE).disseQueResolveu()).as("a equipe acha que sim: o líder ainda conta").isNull();
		assertThat(encerrado(Fim.INATIVIDADE, Quem.SISTEMA).disseQueResolveu()).isNull();
	}

	private static Atendimento encerrado(Fim como, Quem quem) {
		Atendimento a = novo(7, AS_DEZ);
		if (como != Fim.DESISTENCIA) {
			a.assumir(ANA, Duration.ZERO, AS_DEZ);
		}
		a.encerrar(como, quem, null, depois(5));
		return a;
	}

	@Test
	void soSeAvaliaQuemAtendeuDesdeAUltimaAbertura() {
		Atendimento a = novo(7, AS_DEZ);
		assertThat(a.atendidoDestaVez()).as("ninguém assumiu").isFalse();
		a.assumir(ANA, Duration.ZERO, depois(1));
		a.escreveuAEquipe(Duration.ZERO, depois(2));
		a.encerrar(Fim.RESOLVIDO, Quem.LIDER, null, depois(5));
		assertThat(a.atendidoDestaVez()).isTrue();

		a.reabrir(false, depois(10));
		a.encerrar(Fim.NAO_RESOLVIDO, Quem.LIDER, null, depois(12));
		assertThat(a.atendidoDestaVez()).as("reabriu e desistiu antes de alguém voltar").isFalse();

		a.reabrir(false, depois(20));
		a.assumir(BRUNO, Duration.ZERO, depois(21));
		a.encerrar(Fim.NAO_RESOLVIDO, Quem.LIDER, null, depois(22));
		assertThat(a.atendidoDestaVez()).as("alguém assumiu, mesmo sem escrever").isTrue();

		a.reabrir(false, depois(30));
		a.assumir(ANA, Duration.ZERO, depois(31));
		a.escreveuAEquipe(Duration.ZERO, depois(32));
		a.voltarParaAFila(depois(33));
		a.encerrar(Fim.NAO_RESOLVIDO, Quem.LIDER, null, depois(34));
		assertThat(a.atendidoDestaVez()).as("a equipe escreveu e depois saiu").isTrue();
	}

	@Test
	void umPassoForaDeHoraNaoPassa() {
		Atendimento a = novo(7, AS_DEZ);
		assertThatThrownBy(() -> a.passarPara(ANA, AS_DEZ)).isInstanceOf(IllegalStateException.class);
		a.encerrar(Fim.DESISTENCIA, Quem.LIDER, null, depois(1));
		assertThatThrownBy(() -> a.assumir(ANA, Duration.ZERO, AS_DEZ)).isInstanceOf(IllegalStateException.class);
		assertThatThrownBy(() -> a.encerrar(Fim.RESOLVIDO, Quem.LIDER, null, AS_DEZ)).isInstanceOf(IllegalStateException.class);
	}

	@Test
	void aFilaPoeQuemVoltouNaFrenteEOsRecadosNoFim() {
		Atendimento recado = novo(1, depois(-600));
		recado.recado = true;
		Atendimento recadoAtrasado = novo(2, depois(-300));
		recadoAtrasado.recado = true;
		Atendimento primeiro = novo(3, depois(1));
		Atendimento segundo = novo(4, depois(2));
		Atendimento voltou = novo(5, depois(30));
		voltou.voltou = true;
		List<Atendimento> ordem = OrdemDaFila.emOrdem(List.of(segundo, recado, voltou, primeiro, recadoAtrasado), a -> a.id == 2);
		assertThat(ordem).extracting(Atendimento::id).containsExactly(5L, 2L, 3L, 4L, 1L);
	}

	@Test
	void oProtocoloSeAchaDeQualquerJeito() {
		assertThat(RegrasDoSuporte.protocolo(123, AS_DEZ)).isEqualTo("2026-000123");
		for (String s : List.of("2026-000123", "2026.000123", " 2026 000123 ", "#123", "000123", "123", "2026000123")) {
			assertThat(RegrasDoSuporte.doProtocolo(s)).as(s).hasValue(123);
		}
		assertThat(RegrasDoSuporte.doProtocolo("ana")).isEmpty();
		assertThat(RegrasDoSuporte.doProtocolo(null)).isEmpty();
	}

}
