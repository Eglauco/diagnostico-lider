package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.AS_DEZ;
import static br.com.diagnosticolider.suporte.Exemplos.em;
import static br.com.diagnosticolider.suporte.Exemplos.horario;
import static br.com.diagnosticolider.suporte.Exemplos.junto;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.ContaDaEspera.Faixa;
import br.com.diagnosticolider.suporte.FrasesDoSuporte.NaFila;
import br.com.diagnosticolider.suporte.HorarioDoSuporte.Intervalo;

/** O que o líder lê enquanto espera: o lugar, a faixa de tempo e o que acontece fora da hora. */
class FrasesDoSuporteTest {

	private static final Optional<Faixa> DE_5_A_10 = Optional.of(new Faixa(5, 10));

	private static NaFila naFila(int posicao, boolean ninguem, Optional<Faixa> faixa, boolean demorou) {
		return FrasesDoSuporte.naFila(posicao, horario(), false, ninguem, faixa, demorou, AS_DEZ);
	}

	@Test
	void oLugarEAFaixa() {
		assertThat(naFila(1, false, DE_5_A_10, false)).isEqualTo(new NaFila("Sua vez é a próxima", "Costuma levar de 5 a 10 minutos.", "Sua vez é a próxima", false));
		assertThat(naFila(2, false, DE_5_A_10, false).titulo()).isEqualTo("Há 1 pessoa na sua frente");
		assertThat(naFila(2, false, DE_5_A_10, false).pilula()).isEqualTo("2º lugar na fila");
		assertThat(naFila(1200, false, DE_5_A_10, false).titulo()).isEqualTo("Há 1.199 pessoas na sua frente");
	}

	@Test
	void semNinguemDisponivelNaoInventaUmTempo() {
		assertThat(naFila(1, true, Optional.empty(), false).espera()).isEqualTo("Ninguém da equipe está disponível agora. O seu lugar está guardado.");
	}

	@Test
	void quandoPassaDoQueATelaDisseElaConta() {
		assertThat(naFila(1, false, DE_5_A_10, true).espera()).isEqualTo("Está demorando mais que o normal. O seu lugar continua guardado.");
		assertThat(naFila(9, false, Optional.empty(), false).espera()).startsWith("Hoje a espera está maior que o normal.");
	}

	@Test
	void foraDaHoraDizQuandoVoltaSemLugarNaFila() {
		Instant noite = em("2026-12-23T20:00");
		NaFila recado = FrasesDoSuporte.naFila(3, horario(), true, true, Optional.empty(), false, noite);
		assertThat(recado).isEqualTo(new NaFila("Recado guardado", junto("Estamos fechados agora. Voltamos amanhã, às 9h."), null, false));
		assertThat(FrasesDoSuporte.naFila(3, horario(), false, true, Optional.empty(), false, noite).titulo()).isEqualTo("O seu lugar está guardado");
		assertThat(FrasesDoSuporte.naFila(1, horario(false), false, false, DE_5_A_10, false, AS_DEZ).espera())
			.isEqualTo("O Suporte está fora do ar agora. Respondemos assim que voltar.");
	}

	@Test
	void oFuncionamentoDizAteQuando() {
		var aberto = FrasesDoSuporte.funcionamento(horario(), AS_DEZ);
		assertThat(aberto.titulo()).isEqualTo("Atendendo agora");
		assertThat(aberto.frase()).isEqualTo(junto("Hoje, até as 18h."));
		assertThat(aberto.fecha()).isEqualTo(em("2026-12-23T18:00"));
		assertThat(FrasesDoSuporte.funcionamento(horario(), em("2026-12-25T19:00")).frase()).isEqualTo(junto("Voltamos na segunda, às 9h."));
		var ficou = new HorarioDoSuporte(true, Map.of(), Map.of(), d -> false, null, null, null, em("2026-12-24T00:43"));
		assertThat(FrasesDoSuporte.funcionamento(ficou, em("2026-12-23T23:50")).frase()).isEqualTo(junto("Até a 0h43."));
	}

	@Test
	void quemAtendeAteODiaSeguinteOuSempreNaoDizHoje() {
		var ateAmanha = new HorarioDoSuporte(true, Map.of(), Map.of(), d -> false, null, null, null, em("2026-12-24T13:00"));
		assertThat(FrasesDoSuporte.funcionamento(ateAmanha, em("2026-12-23T20:00")).frase()).isEqualTo(junto("Até amanhã, às 13h."));
		var sempre = new HorarioDoSuporte(true, todosOsDias(), Map.of(), d -> false, null, null, null, null);
		var f = FrasesDoSuporte.funcionamento(sempre, AS_DEZ);
		assertThat(f.frase()).isEqualTo("Atendemos dia e noite.");
		assertThat(f.fecha()).isNull();
	}

	private static Map<DayOfWeek, List<Intervalo>> todosOsDias() {
		return Arrays.stream(DayOfWeek.values()).collect(Collectors.toMap(d -> d, d -> List.of(new Intervalo(0, 1440))));
	}

	@Test
	void osPrazosPorExtenso() {
		assertThat(List.of(6, 12, 18, 60).stream().map(FrasesDoSuporte::prazo)).containsExactly("6 meses", "1 ano", "1 ano e 6 meses", "5 anos");
	}

	@Test
	void oFimNaoCulpaOLider() {
		assertThat(FrasesDoSuporte.fim(Fim.NAO_RESOLVIDO)).as("a pessoa não lê que o problema ficou sem solução").isEqualTo("Encerrado");
		assertThat(FrasesDoSuporte.fim(Fim.RESOLVIDO, false)).isEqualTo("Resolvido");
		assertThat(FrasesDoSuporte.fim(Fim.RESOLVIDO, true)).as("quem disse que não resolveu não lê o contrário").isEqualTo("Encerrado");
		assertThat(FrasesDoSuporte.fim(Fim.INATIVIDADE, true)).isEqualTo("Encerrado sem a sua resposta");
		assertThat(FrasesDoSuporte.fimParaAEquipe(Fim.NAO_RESOLVIDO)).isEqualTo("Não resolvido");
		assertThat(FrasesDoSuporte.fimNoRegistro(Fim.INATIVIDADE)).isEqualTo("sem resposta do líder");
	}

}
