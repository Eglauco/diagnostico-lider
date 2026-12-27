package br.com.diagnosticolider.revisores;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.matches;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.ErrorResponseException;

import br.com.diagnosticolider.portal.DemonstracaoDoPortal;
import br.com.diagnosticolider.revisores.BancoDosRevisores.Guardada;
import br.com.diagnosticolider.revisores.BancoDosRevisores.Numeros;
import br.com.diagnosticolider.revisores.RevisoresDtos.NoPainel;
import br.com.diagnosticolider.revisores.RevisoresDtos.Situacao;

/**
 * A conta dos revisores das lojas: os dados refeitos sem perder o acesso, a volta depois que o revisor a exclui e o lembrete da virada do
 * mês, em que ela fica vazia no ranking.
 */
class ContaDosRevisoresTest {

	/** 10 de dezembro, 12h em Brasília: longe da virada do mês. */
	private static final Instant AGORA = Instant.parse("2026-12-10T15:00:00Z");

	private static final String SENHA = "UmaSenha2026";

	private static final Demonstracao TEXTOS = Demonstracao.ler();

	private static final Demonstracao.Conta DELA = TEXTOS.conta();

	private final BancoDosRevisores banco = mock(BancoDosRevisores.class);

	private final MontadorDaDemonstracao montador = mock(MontadorDaDemonstracao.class);

	private final DemonstracaoDoPortal portal = mock(DemonstracaoDoPortal.class);

	private final PasswordEncoder encoder = mock(PasswordEncoder.class);

	/** O que está na tabela conta_dos_revisores (nula: ainda não criaram a conta). */
	private Guardada tabela;

	private final ContaDosRevisores conta = em(AGORA);

	private ContaDosRevisores em(Instant agora) {
		return new ContaDosRevisores(banco, montador, portal, encoder, new TransactionTemplate(mock(PlatformTransactionManager.class)),
				Clock.fixed(agora, ZoneOffset.UTC));
	}

	@BeforeEach
	void montar() {
		when(montador.textos()).thenReturn(TEXTOS);
		when(encoder.encode(anyString())).thenAnswer(i -> "hash de " + i.getArgument(0));
		when(banco.guardada()).thenAnswer(i -> Optional.ofNullable(tabela));
		when(banco.numeros(anyLong(), any())).thenReturn(new Numeros(3, 153, 8, 2, 1, 1_204));
		when(montador.montar(any(), any())).thenReturn(100L);
	}

	private static Guardada guardada(Long contaId, Instant refazerEm, Instant feitaEm) {
		return new Guardada(DELA.email(), DELA.nome(), "hash", "123456", contaId, refazerEm, feitaEm, null);
	}

	private static void recusou(Throwable e, int status, String detalhe) {
		assertThat(e).isInstanceOf(ErrorResponseException.class);
		ErrorResponseException erro = (ErrorResponseException) e;
		assertThat(erro.getStatusCode().value()).isEqualTo(status);
		assertThat(erro.getBody().getDetail()).isEqualTo(detalhe);
	}

	// ------------------------------------------------------------------ criar

	@Test
	void antesDeCriarOPainelJaMostraQualEAConta() {
		NoPainel p = conta.ver();

		assertThat(p.situacao()).isEqualTo(Situacao.NAO_CRIADA);
		assertThat(p.nome()).isEqualTo("Alex Moreira");
		assertThat(p.email()).isEqualTo("revisor@liderancaadulta.com.br");
		assertThat(p.codigo()).isNull();
		assertThat(p.aviso()).isNull();
		assertThat(p.resumo()).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "Curta2026", "SoLetrasAqui", "123456789012", "Com espaco2026", "ComSimbolo#26", "ComAcentuação26",
			"a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a" })
	void aSenhaQueORevisorNaoDigitariaNumCelularERecusadaNoCampoDela(String senha) {
		Throwable e = catchThrowable(() -> conta.criar(senha));

		recusou(e, 422, "Use de 12 a 64 letras e números, sem espaços nem símbolos.");
		assertThat(((ErrorResponseException) e).getBody().getProperties()).containsEntry("campos",
				Map.of("senha", "Use de 12 a 64 letras e números, sem espaços nem símbolos."));
		verify(banco, never()).inserir(any(), any(), any(), any());
		recusou(catchThrowable(() -> conta.trocarSenha(senha)), 422, "Use de 12 a 64 letras e números, sem espaços nem símbolos.");
		verify(banco, never()).trocarSenha(any());
	}

	@Test
	void aContaNasceComASenhaOCodigoEOsDados() {
		doAnswer(i -> {
			tabela = guardada(null, null, null);
			return null;
		}).when(banco).inserir(any(), any(), any(), any());

		conta.criar(SENHA);

		var ordem = inOrder(banco, montador);
		ordem.verify(banco).travar();
		ordem.verify(banco).inserir(eq(DELA.email()), eq(DELA.nome()), eq("hash de " + SENHA), matches("\\d{6}"));
		ordem.verify(montador).montar(tabela, AGORA);
		ordem.verify(banco).feita(100L, AGORA);
		ordem.verify(montador).perguntaDaSemana();
	}

	@Test
	void criarDeNovoNaoMexeNaQueJaExiste() {
		tabela = guardada(100L, null, AGORA);

		recusou(catchThrowable(() -> conta.criar(SENHA)), 409, "A conta dos revisores já existe. Atualize a página.");
		verify(banco, never()).inserir(any(), any(), any(), any());
		verify(montador, never()).desmontar(any());
	}

	/** A Pergunta de segunda vem depois de tudo gravado: se ela falhar, a conta vale do mesmo jeito. */
	@Test
	void semAPerguntaDeSegundaAContaFicaPronta() {
		tabela = guardada(100L, null, AGORA);
		doThrow(new IllegalStateException("sem perguntas")).when(montador).perguntaDaSemana();

		assertThat(conta.refazer().situacao()).isEqualTo(Situacao.PRONTA);
	}

	// ------------------------------------------------------------------ senha e dados

	@Test
	void aSenhaNovaValeParaAContaDeAgora() {
		tabela = guardada(100L, null, AGORA);

		conta.trocarSenha(SENHA);

		verify(banco).trocarSenha("hash de " + SENHA);
		verify(portal).trocarSenha(100L, "hash de " + SENHA, AGORA);
	}

	/** O revisor acabou de excluir a conta: a senha nova fica guardada, e é com ela que a conta volta. */
	@Test
	void aSenhaNovaTambemValeParaAContaQueAindaVaiVoltar() {
		tabela = guardada(null, AGORA.plus(Duration.ofMinutes(4)), AGORA);

		NoPainel p = conta.trocarSenha(SENHA);

		verify(banco).trocarSenha("hash de " + SENHA);
		verify(portal, never()).trocarSenha(anyLong(), anyString(), any());
		assertThat(p.situacao()).isEqualTo(Situacao.VOLTA);
		assertThat(p.voltaEm()).isEqualTo(AGORA.plus(Duration.ofMinutes(4)));
	}

	@Test
	void refazerTiraTudoAntesDeFazerDeNovoEGuardaASenha() {
		tabela = guardada(90L, null, AGORA.minus(Duration.ofDays(3)));

		conta.refazer();

		var ordem = inOrder(banco, montador);
		ordem.verify(banco).travar();
		ordem.verify(montador).desmontar(90L);
		ordem.verify(montador).montar(tabela, AGORA);
		ordem.verify(banco).feita(100L, AGORA);
		verify(banco, never()).trocarSenha(any());
		verify(banco, never()).inserir(any(), any(), any(), any());
	}

	@Test
	void semAContaNaoHaSenhaNemDadosParaMudar() {
		recusou(catchThrowable(() -> conta.trocarSenha(SENHA)), 409, "Crie a conta dos revisores primeiro.");
		recusou(catchThrowable(conta::refazer), 409, "Crie a conta dos revisores primeiro.");
		verify(montador, never()).desmontar(any());
	}

	// ------------------------------------------------------------------ a volta depois da exclusão

	@Test
	void aContaQueORevisorExcluiuVoltaSozinhaSemRefazerOsColegas() {
		tabela = guardada(null, AGORA.minus(Duration.ofSeconds(5)), AGORA.minus(Duration.ofDays(1)));

		conta.trazerDeVolta();

		verify(montador).montar(tabela, AGORA);
		verify(banco).feita(100L, AGORA);
		verify(montador, never()).desmontar(any());
	}

	@Test
	void antesDaHoraESemNinguemPorVoltarNemTravaOBanco() {
		conta.trazerDeVolta();
		tabela = guardada(null, AGORA.plus(Duration.ofSeconds(1)), AGORA);
		conta.trazerDeVolta();
		tabela = guardada(100L, null, AGORA);
		conta.trazerDeVolta();

		verify(banco, never()).travar();
		verify(montador, never()).montar(any(), any());
	}

	/** Duas instâncias acordam no mesmo minuto: a segunda espera a trava, lê de novo e não faz outra conta igual. */
	@Test
	void quemChegouDepoisNaoFazAContaDeNovo() {
		tabela = guardada(null, AGORA, AGORA);
		doAnswer(i -> {
			tabela = guardada(100L, null, AGORA);
			return null;
		}).when(banco).travar();

		conta.trazerDeVolta();

		verify(banco).travar();
		verify(montador, never()).montar(any(), any());
	}

	// ------------------------------------------------------------------ o que o painel conta

	@Test
	void oPainelContaOQueAContaTemComoLiderEComoMentor() {
		tabela = guardada(100L, null, AGORA);

		NoPainel p = conta.ver();

		assertThat(p.codigo()).isEqualTo("123456");
		assertThat(p.resumo()).containsExactly("3 conteúdos concluídos, com certificado", "153 pontos no ranking do mês",
				"8 publicações na comunidade", "1 conversa nas mensagens", "2 perguntas feitas nas aulas",
				"1.204 perguntas das aulas para responder como mentor");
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
		tabela = guardada(100L, null, feitaEm);

		assertThat(em(agora).ver().aviso()).isEqualTo(aviso);
	}

}
