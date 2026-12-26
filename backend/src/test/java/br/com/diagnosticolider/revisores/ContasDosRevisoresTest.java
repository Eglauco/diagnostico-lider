package br.com.diagnosticolider.revisores;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.ErrorResponseException;

import br.com.diagnosticolider.portal.DemonstracaoDoPortal;
import br.com.diagnosticolider.revisores.BancoDosRevisores.Guardada;
import br.com.diagnosticolider.revisores.BancoDosRevisores.Numeros;
import br.com.diagnosticolider.revisores.RevisoresDtos.ContaDoRevisor;
import br.com.diagnosticolider.revisores.RevisoresDtos.Revisores;
import br.com.diagnosticolider.revisores.RevisoresDtos.Situacao;

/**
 * As contas dos revisores das lojas: uma senha para as três, os dados refeitos sem perder o acesso, a volta de quem o revisor excluiu e o
 * lembrete da virada do mês, em que a conta fica vazia no ranking.
 */
class ContasDosRevisoresTest {

	/** 10 de dezembro, 12h em Brasília: longe da virada do mês. */
	private static final Instant AGORA = Instant.parse("2026-12-10T15:00:00Z");

	private static final String SENHA = "UmaSenha2026";

	private static final Demonstracao TEXTOS = Demonstracao.ler();

	private final BancoDosRevisores banco = mock(BancoDosRevisores.class);

	private final MontadorDaDemonstracao montador = mock(MontadorDaDemonstracao.class);

	private final DemonstracaoDoPortal portal = mock(DemonstracaoDoPortal.class);

	private final PasswordEncoder encoder = mock(PasswordEncoder.class);

	/** O que está na tabela conta_dos_revisores. */
	private final List<Guardada> tabela = new ArrayList<>();

	private final ContasDosRevisores contas = em(AGORA);

	private ContasDosRevisores em(Instant agora) {
		return new ContasDosRevisores(banco, montador, portal, encoder, new TransactionTemplate(mock(PlatformTransactionManager.class)),
				Clock.fixed(agora, ZoneOffset.UTC));
	}

	@BeforeEach
	void montar() {
		when(montador.textos()).thenReturn(TEXTOS);
		when(encoder.encode(anyString())).thenAnswer(i -> "hash de " + i.getArgument(0));
		when(banco.todas()).thenAnswer(i -> List.copyOf(tabela));
		when(banco.numeros(anyLong(), any())).thenReturn(new Numeros(3, 8, 2, 4, 153, 6, 5));
		when(montador.criar(any(), any())).thenAnswer(i -> 100L + i.<Guardada>getArgument(0).papel().ordinal());
	}

	private static Guardada guardada(Papel papel, Long conta, Instant refazerEm, Instant feitaEm) {
		Demonstracao.Conta c = TEXTOS.conta(papel);
		return new Guardada(papel, c.email(), c.nome(), "hash", "123456", conta, refazerEm, feitaEm, null);
	}

	private void asTresProntas(Instant feitaEm) {
		for (Papel papel : Papel.values()) {
			tabela.add(guardada(papel, 100L + papel.ordinal(), null, feitaEm));
		}
	}

	private static void recusou(Throwable e, int status, String detalhe) {
		assertThat(e).isInstanceOf(ErrorResponseException.class);
		ErrorResponseException erro = (ErrorResponseException) e;
		assertThat(erro.getStatusCode().value()).isEqualTo(status);
		assertThat(erro.getBody().getDetail()).isEqualTo(detalhe);
	}

	private static List<Situacao> situacoes(Revisores r) {
		return r.contas().stream().map(ContaDoRevisor::situacao).toList();
	}

	// ------------------------------------------------------------------ criar

	@Test
	void antesDeCriarOPainelJaMostraQuaisSaoAsTres() {
		Revisores r = contas.ver();

		assertThat(r.criadas()).isFalse();
		assertThat(r.codigo()).isNull();
		assertThat(r.aviso()).isNull();
		assertThat(r.contas()).extracting(ContaDoRevisor::papel).containsExactlyInAnyOrder(Papel.values());
		assertThat(r.contas()).allSatisfy(c -> {
			assertThat(c.situacao()).isEqualTo(Situacao.NAO_CRIADA);
			assertThat(c.email()).endsWith("@liderancaadulta.com.br");
			assertThat(c.resumo()).isEmpty();
		});
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "Curta2026", "SoLetrasAqui", "123456789012", "Com espaco2026", "ComSimbolo#26", "ComAcentuação26",
			"a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a" })
	void aSenhaQueORevisorNaoDigitariaNumCelularERecusadaNoCampoDela(String senha) {
		Throwable e = catchThrowable(() -> contas.criar(senha));

		recusou(e, 422, "Use de 12 a 64 letras e números, sem espaços nem símbolos.");
		assertThat(((ErrorResponseException) e).getBody().getProperties()).containsEntry("campos",
				Map.of("senha", "Use de 12 a 64 letras e números, sem espaços nem símbolos."));
		verify(banco, never()).inserir(any(), any(), any(), any(), any());
		recusou(catchThrowable(() -> contas.trocarSenha(senha)), 422, "Use de 12 a 64 letras e números, sem espaços nem símbolos.");
		verify(banco, never()).trocarSenha(any());
	}

	@Test
	void asTresNascemComAMesmaSenhaOMesmoCodigoEOsDados() {
		when(banco.todas()).thenReturn(List.of()).thenAnswer(i -> {
			tabela.clear();
			asTresProntas(null);
			return List.copyOf(tabela);
		});

		contas.criar(SENHA);

		var codigo = ArgumentCaptor.forClass(String.class);
		for (Papel papel : Papel.values()) {
			Demonstracao.Conta c = TEXTOS.conta(papel);
			verify(banco).inserir(eq(papel), eq(c.email()), eq(c.nome()), eq("hash de " + SENHA), codigo.capture());
			verify(banco).feita(papel, 100L + papel.ordinal(), AGORA);
		}
		assertThat(codigo.getAllValues()).allMatch(c -> c.matches("\\d{6}")).containsOnly(codigo.getAllValues().getFirst());
		var ordem = inOrder(banco, montador);
		ordem.verify(banco).travar();
		ordem.verify(montador, times(3)).criar(any(), eq(AGORA));
		ordem.verify(montador).completar(eq(Map.of(Papel.PRINCIPAL, 100L, Papel.NOVA, 101L, Papel.MENTOR, 102L)), any(), eq(AGORA));
		ordem.verify(montador).perguntaDaSemana();
	}

	@Test
	void criarDeNovoNaoMexeNasQueJaExistem() {
		asTresProntas(AGORA);

		recusou(catchThrowable(() -> contas.criar(SENHA)), 409, "As contas dos revisores já existem. Atualize a página.");
		verify(banco, never()).inserir(any(), any(), any(), any(), any());
		verify(montador, never()).desmontar(any());
	}

	/** A Pergunta de segunda vem depois de tudo gravado: se ela falhar, as contas valem do mesmo jeito. */
	@Test
	void semAPerguntaDeSegundaAsContasFicamProntas() {
		asTresProntas(AGORA);
		doThrow(new IllegalStateException("sem perguntas")).when(montador).perguntaDaSemana();

		assertThat(situacoes(contas.refazer())).containsOnly(Situacao.PRONTA);
	}

	// ------------------------------------------------------------------ senha e dados

	@Test
	void aSenhaNovaValeParaAsTresInclusiveAQueVaiVoltar() {
		tabela.add(guardada(Papel.PRINCIPAL, 100L, null, AGORA));
		tabela.add(guardada(Papel.NOVA, null, AGORA.plus(Duration.ofMinutes(9)), AGORA));
		tabela.add(guardada(Papel.MENTOR, 102L, null, AGORA));

		Revisores r = contas.trocarSenha(SENHA);

		verify(banco).trocarSenha("hash de " + SENHA);
		verify(portal).trocarSenha(100L, "hash de " + SENHA, AGORA);
		verify(portal).trocarSenha(102L, "hash de " + SENHA, AGORA);
		verify(portal, times(2)).trocarSenha(anyLong(), anyString(), any());
		assertThat(r.contas()).filteredOn(c -> c.papel() == Papel.NOVA).singleElement().satisfies(c -> {
			assertThat(c.situacao()).isEqualTo(Situacao.VOLTA);
			assertThat(c.voltaEm()).isEqualTo(AGORA.plus(Duration.ofMinutes(9)));
		});
	}

	@Test
	void refazerTiraTudoAntesDeFazerDeNovoEGuardaASenha() {
		asTresProntas(AGORA.minus(Duration.ofDays(3)));

		contas.refazer();

		var ordem = inOrder(banco, montador);
		ordem.verify(banco).travar();
		ordem.verify(montador).desmontar(tabela);
		ordem.verify(montador, times(3)).criar(any(), eq(AGORA));
		ordem.verify(montador).completar(any(), any(), eq(AGORA));
		verify(banco, never()).trocarSenha(any());
		verify(banco, never()).inserir(any(), any(), any(), any(), any());
	}

	@Test
	void semAsContasNaoHaSenhaNemDadosParaMudar() {
		recusou(catchThrowable(() -> contas.trocarSenha(SENHA)), 409, "Crie as contas dos revisores primeiro.");
		recusou(catchThrowable(contas::refazer), 409, "Crie as contas dos revisores primeiro.");
		verify(montador, never()).desmontar(any());
	}

	// ------------------------------------------------------------------ a volta de quem foi excluída

	@Test
	void aContaQueORevisorExcluiuVoltaSozinhaESoEla() {
		tabela.add(guardada(Papel.PRINCIPAL, 100L, null, AGORA));
		tabela.add(guardada(Papel.NOVA, null, AGORA.minus(Duration.ofSeconds(5)), AGORA));
		tabela.add(guardada(Papel.MENTOR, null, AGORA.plus(Duration.ofMinutes(4)), AGORA));
		when(banco.algumaPorVoltar(AGORA)).thenReturn(true);

		contas.trazerDeVolta();

		verify(montador).criar(tabela.get(1), AGORA);
		verify(montador, times(1)).criar(any(), any());
		verify(banco).feita(Papel.NOVA, 101L, AGORA);
		verify(montador).completar(Map.of(Papel.PRINCIPAL, 100L, Papel.NOVA, 101L), tabela, AGORA);
		verify(montador, never()).desmontar(any());
	}

	@Test
	void semNinguemPorVoltarNemTravaOBanco() {
		contas.trazerDeVolta();

		verify(banco, never()).travar();
		verify(montador, never()).criar(any(), any());
	}

	/** Duas instâncias acordam no mesmo minuto: a segunda espera a trava, lê de novo e não faz outra conta igual. */
	@Test
	void quemChegouDepoisNaoFazAContaDeNovo() {
		asTresProntas(AGORA);
		when(banco.algumaPorVoltar(AGORA)).thenReturn(true);

		contas.trazerDeVolta();

		verify(banco).travar();
		verify(montador, never()).criar(any(), any());
		verify(montador, never()).completar(any(), any(), any());
	}

	// ------------------------------------------------------------------ o que o painel conta

	@Test
	void oPainelContaOQueCadaUmaTem() {
		asTresProntas(AGORA);

		Revisores r = contas.ver();

		assertThat(r.codigo()).isEqualTo("123456");
		assertThat(r.contas()).filteredOn(c -> c.papel() == Papel.PRINCIPAL).singleElement().extracting(ContaDoRevisor::resumo).asString()
			.contains("3 conteúdos concluídos, com certificado", "153 pontos no ranking do mês", "8 publicações na comunidade");
		assertThat(r.contas()).filteredOn(c -> c.papel() == Papel.MENTOR).singleElement().extracting(ContaDoRevisor::resumo).asString()
			.contains("6 perguntas esperando resposta", "5 perguntas já respondidas");
		assertThat(r.contas()).filteredOn(c -> c.papel() == Papel.NOVA).singleElement().extracting(ContaDoRevisor::resumo).asString()
			.contains("Sem nada preenchido");
		// O mês do ranking começa à meia-noite de Brasília, não à de Londres.
		verify(banco).numeros(100L, Instant.parse("2026-12-01T03:00:00Z"));
	}

	/** O ranking recomeça no dia 1º: o painel lembra uma semana antes e continua avisando até alguém refazer os dados. */
	@ParameterizedTest
	@CsvSource(nullValues = "-", textBlock = """
			2026-12-10T15:00:00Z, 2026-12-24T15:00:00Z, -
			2026-12-10T15:00:00Z, 2026-12-25T15:00:00Z, O ranking recomeça no dia 1º. Refaça os dados em janeiro para a conta não aparecer vazia.
			2026-12-31T15:00:00Z, 2027-01-01T02:59:00Z, O ranking recomeça no dia 1º. Refaça os dados em janeiro para a conta não aparecer vazia.
			2026-12-31T15:00:00Z, 2027-01-01T03:00:00Z, 'O ranking recomeçou no dia 1º, e a conta está vazia nele. Refaça os dados antes de enviar o app para a revisão.'
			2027-01-01T03:00:00Z, 2027-01-02T15:00:00Z, -
			""")
	void oLembreteDaViradaDoMes(Instant feitaEm, Instant agora, String aviso) {
		asTresProntas(feitaEm);

		assertThat(em(agora).ver().aviso()).isEqualTo(aviso);
	}

}
