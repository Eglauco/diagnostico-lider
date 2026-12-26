package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.AS_DEZ;
import static br.com.diagnosticolider.suporte.Exemplos.comAAna;
import static br.com.diagnosticolider.suporte.Exemplos.depois;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;

import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Presenca;
import br.com.diagnosticolider.suporte.Exemplos.Relogio;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;
import br.com.diagnosticolider.temporeal.TempoRealDaMesa;

/** Quem fecha o painel sai sozinho, e o líder que esperava uma resposta dessa pessoa volta para a fila. */
class PresencaDaEquipeTest {

	private static final long ANA = 1;

	private final Relogio relogio = new Relogio(AS_DEZ);

	private final TempoRealDaMesa linhas = mock(TempoRealDaMesa.class);

	private final EquipeDoSuporte equipe = mock(EquipeDoSuporte.class);

	private final BancoDoSuporte banco = mock(BancoDoSuporte.class);

	private final EscritaDoSuporte escrita = mock(EscritaDoSuporte.class);

	private final PresencaDaEquipe presenca = new PresencaDaEquipe(linhas, equipe, banco, escrita, mock(EventosDoSuporte.class),
			mock(PlatformTransactionManager.class), relogio);

	private final Atendimento esperando = comAAna(9);

	@BeforeEach
	void aAnaAtendeABeatriz() {
		ana(Presenca.DISPONIVEL, true);
		when(equipe.mudar(anyLong(), any(), any(), any())).thenReturn(true);
		when(banco.esperandoPor(ANA)).thenReturn(List.of(9L));
		when(banco.travar(9)).thenReturn(Optional.of(esperando));
		when(escrita.paraAFila(any(), any(), any(), any())).thenReturn(Exemplos.aviso(2, Quem.SISTEMA, Aviso.VOLTOU, null, AS_DEZ));
		esperando.escreveuOLider(depois(3));
		presenca.entrou(ANA);
		when(linhas.conectada(ANA)).thenReturn(true);
	}

	@Test
	void quemFechaOPainelSaiPoucoDepoisEOLiderVoltaParaAFila() {
		fechar();
		passar(Duration.ofSeconds(74));
		verify(equipe, never()).mudar(anyLong(), any(), any(), any());
		passar(Duration.ofSeconds(2));
		verify(equipe).mudar(eq(ANA), eq(Presenca.FORA), eq(Quem.SISTEMA), contains("fechou o painel"));
		verify(escrita).paraAFila(eq(esperando), any(), contains("fechou o painel"), any());
		verify(escrita).concluir(eq(esperando), any());
	}

	@Test
	void trocarDePaginaOuUmaInternetQuePiscouNaoTiraNinguem() {
		fechar();
		passar(Duration.ofSeconds(60));
		presenca.entrou(ANA);
		when(linhas.conectada(ANA)).thenReturn(true);
		passar(Duration.ofMinutes(5));
		verify(equipe, never()).mudar(anyLong(), any(), any(), any());
		verify(escrita, never()).concluir(any(), any());
	}

	@Test
	void umaRedeQueBloqueiaALinhaNaoTiraQuemEstaNoPainel() {
		fechar();
		for (int i = 0; i < 90; i++) {
			passar(Duration.ofSeconds(8));
			presenca.leuAMesa(ANA, i % 10 == 0);
		}
		verify(equipe, never()).mudar(anyLong(), any(), any(), any());
		verify(escrita, never()).concluir(any(), any());
		passar(Duration.ofSeconds(76));
		verify(equipe).mudar(eq(ANA), eq(Presenca.FORA), eq(Quem.SISTEMA), contains("ficou sem internet"));
	}

	@Test
	void quemSaiuDaMesaDevolveSoQuemEsperaHaTempo() {
		// A Ana respondeu às 10h02 e saiu da mesa com o painel aberto; o líder escreveu de novo às 10h03.
		esperando.escreveuAEquipe(Duration.ofMinutes(2), depois(2));
		esperando.escreveuOLider(depois(3));
		passar(Duration.ofMinutes(12));
		verify(escrita, never()).concluir(any(), any());
		passar(Duration.ofMinutes(1));
		verify(escrita).paraAFila(eq(esperando), any(), contains("longe do painel"), any());
		verify(escrita).concluir(eq(esperando), any());
		verify(equipe, never()).mudar(anyLong(), any(), any(), any());
	}

	@Test
	void umaLinhaQuePiscaNaoFazDeContaQueAPessoaVoltou() {
		for (int i = 0; i < 5; i++) {
			passar(Duration.ofMinutes(2));
			presenca.saiu(ANA);
			presenca.entrou(ANA);
		}
		verify(escrita, never()).concluir(any(), any());
		passar(Duration.ofMinutes(1));
		verify(escrita).paraAFila(eq(esperando), any(), contains("longe do painel"), any());
	}

	@Test
	void semALinhaQuemSaiuDaMesaTambemDevolve() {
		fechar();
		for (int i = 0; i < 75; i++) {
			passar(Duration.ofSeconds(8));
			presenca.leuAMesa(ANA, false);
		}
		verify(escrita, never()).concluir(any(), any());
		passar(Duration.ofSeconds(8));
		verify(escrita).paraAFila(eq(esperando), any(), contains("longe do painel"), any());
		verify(equipe, never()).mudar(anyLong(), any(), any(), any());
	}

	@Test
	void quemEstaMexendoNoPainelNaoPerdeAConversa() {
		for (int i = 0; i < 6; i++) {
			passar(Duration.ofMinutes(9));
			presenca.ouviu(ANA, "ativo", null);
		}
		verify(escrita, never()).concluir(any(), any());
	}

	@Test
	void umaHoraSemMexerViraPausaSemLargarAsConversas() {
		esperando.escreveuAEquipe(Duration.ofMinutes(4), depois(4));
		passar(Duration.ofMinutes(59));
		presenca.ouviu(ANA, "ativo", null);
		passar(Duration.ofMinutes(59));
		verify(equipe, never()).mudar(anyLong(), any(), any(), any());
		passar(Duration.ofMinutes(2));
		verify(equipe).mudar(eq(ANA), eq(Presenca.PAUSA), eq(Quem.SISTEMA), contains("uma hora"));
		verify(escrita, never()).concluir(any(), any());

		ana(Presenca.PAUSA, true);
		passar(Duration.ofHours(2));
		verify(equipe, times(1)).mudar(anyLong(), any(), any(), any());
	}

	@Test
	void quemDeixouDeAtenderSaiNaHora() {
		ana(Presenca.DISPONIVEL, false);
		presenca.conferir();
		verify(equipe).mudar(eq(ANA), eq(Presenca.FORA), eq(Quem.SISTEMA), eq("deixou de atender"));
		verify(escrita).concluir(eq(esperando), any());
	}

	private void ana(Presenca situacao, boolean atende) {
		when(equipe.usuarios()).thenReturn(List.of(new Atendente(ANA, "Ana Ribeiro", true, atende, "Ana", null, null, situacao, AS_DEZ)));
	}

	private void fechar() {
		when(linhas.conectada(ANA)).thenReturn(false);
		presenca.saiu(ANA);
	}

	private void passar(Duration quanto) {
		relogio.passar(quanto);
		presenca.conferir();
	}

}
