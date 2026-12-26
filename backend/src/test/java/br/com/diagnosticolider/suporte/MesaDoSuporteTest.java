package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.ANA;
import static br.com.diagnosticolider.suporte.Exemplos.atendimento;
import static br.com.diagnosticolider.suporte.Exemplos.comAAna;
import static br.com.diagnosticolider.suporte.Exemplos.depois;
import static br.com.diagnosticolider.suporte.Exemplos.junto;
import static br.com.diagnosticolider.suporte.Exemplos.texto;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.mensagens.CifraDasMensagens;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.Exemplos.Relogio;
import br.com.diagnosticolider.suporte.FilaDoSuporte.Retrato;
import br.com.diagnosticolider.suporte.MediasDoSuporte.Medias;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;
import br.com.diagnosticolider.suporte.SuporteDtos.Anotar;
import br.com.diagnosticolider.suporte.SuporteDtos.EncerrarNaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.EscreverNaMesa;

/** O que a equipe faz numa conversa em que o líder também está mexendo: nada do que um escreve passa por cima do outro. */
class MesaDoSuporteTest {

	private static final String CHAVE = new UUID(9, 100).toString();

	private final BancoDoSuporte banco = mock(BancoDoSuporte.class);

	private final EscritaDoSuporte escrita = mock(EscritaDoSuporte.class);

	private final EquipeDoSuporte equipe = mock(EquipeDoSuporte.class);

	private final FilaDoSuporte fila = mock(FilaDoSuporte.class);

	private final AjustesDoSuporte ajustes = mock(AjustesDoSuporte.class);

	private final Relogio relogio = new Relogio(depois(10));

	private final MesaDoSuporte mesa = new MesaDoSuporte(banco, escrita, mock(RegistroDoSuporte.class), equipe, mock(EventosDoSuporte.class), fila, ajustes,
			mock(AssuntosDoSuporte.class), mock(CifraDasMensagens.class), relogio);

	private final Atendimento conversa = comAAna(9);

	@BeforeEach
	void aAnaEstaComABeatriz() {
		when(equipe.garantir(ANA.id())).thenReturn(ANA);
		when(equipe.daId(ANA.id())).thenReturn(Optional.of(ANA));
		when(ajustes.horario()).thenReturn(Exemplos.horario());
		when(ajustes.geral()).thenReturn(new AjustesDoSuporte.Geral(true, null, null, null, null, null, true, 5, 10, 2880, 3, true, true, 60, 6, null, null));
		when(banco.travar(9)).thenReturn(Optional.of(conversa));
		when(banco.daChaveDaMensagem(anyLong(), any())).thenReturn(Optional.empty());
		when(escrita.texto(any(), any(), any(), any(), any())).thenReturn(texto(6, Quem.EQUIPE, depois(10)));
		when(escrita.aviso(any(), any(), any(), any(), any())).thenReturn(Exemplos.aviso(7, Quem.EQUIPE, Aviso.ENTROU, "Ana", depois(10)));
	}

	/** A Beatriz escreveu às 10h09, e a tela da Ana ainda mostrava só até a mensagem 4. */
	private void aBeatrizAcabouDeEscrever() {
		conversa.escreveuOLider(depois(9));
		conversa.ultimaSeq = 5;
		when(banco.mensagens(9, 4)).thenReturn(List.of(texto(5, Quem.LIDER, depois(9))));
	}

	@Test
	void oQueOLiderEscreveuEnquantoARespostaSaiaContinuaSemLer() {
		aBeatrizAcabouDeEscrever();
		mesa.escrever(ANA.id(), 9, new EscreverNaMesa(CHAVE, "Já vou ver.", 4L));
		assertThat(conversa.lidaPelaEquipe).isEqualTo(4);
		assertThat(conversa.esperandoDesde).as("ela continua esperando, desde a mensagem que ninguém viu").isEqualTo(depois(9));
	}

	@Test
	void responderDepoisDeVerTudoPassaAVezParaOLider() {
		aBeatrizAcabouDeEscrever();
		mesa.escrever(ANA.id(), 9, new EscreverNaMesa(CHAVE, "Já vou ver.", 5L));
		assertThat(conversa.lidaPelaEquipe).isEqualTo(5);
		assertThat(conversa.esperandoDesde).isNull();
	}

	@Test
	void ninguemEncerraPorCimaDoQueOLiderAcabouDeEscrever() {
		aBeatrizAcabouDeEscrever();
		assertThatThrownBy(() -> mesa.encerrar(ANA.id(), 9, new EncerrarNaMesa("resolvido", null, null, 4L)))
			.hasMessageContaining("Beatriz acabou de escrever. Veja a mensagem antes de encerrar.");
		assertThat(conversa.encerrado()).isFalse();
		mesa.encerrar(ANA.id(), 9, new EncerrarNaMesa("resolvido", null, null, 5L));
		assertThat(conversa.encerrado()).isTrue();
	}

	@Test
	void aUltimaMensagemQueNaoChegouNaoSomeCalada() {
		conversa.encerrar(Fim.RESOLVIDO, Quem.LIDER, null, depois(9));
		assertThatThrownBy(() -> mesa.encerrar(ANA.id(), 9, new EncerrarNaMesa("resolvido", "Até mais!", CHAVE, 4L)))
			.hasMessageContaining("Beatriz encerrou antes: a sua última mensagem não foi enviada.");
		mesa.encerrar(ANA.id(), 9, new EncerrarNaMesa("resolvido", null, null, 4L));
		when(banco.daChaveDaMensagem(9, UUID.fromString(CHAVE))).thenReturn(Optional.of(texto(6, Quem.EQUIPE, depois(9))));
		mesa.encerrar(ANA.id(), 9, new EncerrarNaMesa("resolvido", "Até mais!", CHAVE, 4L));
		verify(escrita, never()).concluir(any(), any());
	}

	@Test
	void quemFoiAvisadoDaHoraTemAteEla() {
		conversa.escreveuAEquipe(Duration.ofMinutes(3), depois(3));
		conversa.vaiEncerrar(depois(20));
		relogio.passar(Duration.ofMinutes(9));
		assertThatThrownBy(() -> mesa.encerrar(ANA.id(), 9, new EncerrarNaMesa("inatividade", null, null, null)))
			.hasMessageContaining(junto("Beatriz tem até as 10h20 para responder."));
		relogio.passar(Duration.ofMinutes(1));
		mesa.encerrar(ANA.id(), 9, new EncerrarNaMesa("inatividade", null, null, null));
		assertThat(conversa.fim).isEqualTo(Fim.INATIVIDADE);
	}

	@Test
	void umRecadoRespondidoEsperaOLiderVoltar() {
		conversa.recado = true;
		conversa.escreveuAEquipe(Duration.ofMinutes(3), depois(3));
		relogio.passar(Duration.ofHours(4));
		assertThatThrownBy(() -> mesa.avisar(ANA.id(), 9)).hasMessageContaining("Beatriz deixou um recado e ainda não respondeu.");
		assertThatThrownBy(() -> mesa.encerrar(ANA.id(), 9, new EncerrarNaMesa("inatividade", null, null, null)))
			.hasMessageContaining("A conversa espera a resposta.");
		assertThat(conversa.encerraEm).isNull();
		// Voltou a escrever: daqui em diante, é uma conversa como as outras.
		conversa.escreveuOLider(relogio.instant());
		conversa.escreveuAEquipe(Duration.ZERO, relogio.instant());
		relogio.passar(Duration.ofMinutes(12));
		mesa.avisar(ANA.id(), 9);
		assertThat(conversa.encerraEm).isNotNull();
	}

	@Test
	void ninguemAnotaNadaSobreQuemExcluiuAConta() {
		conversa.contaId = null;
		assertThatThrownBy(() -> mesa.anotar(ANA.id(), 9, new Anotar("Pediu para ligar depois.", null))).hasMessageContaining("excluiu a conta");
		verify(banco, never()).abrirNota(anyLong(), anyLong(), any(), any(), any());
	}

	@Test
	void oUnicoDaFilaEscrevendoAgoraNaoEUmaFilaVazia() {
		Atendimento naFila = atendimento(9);
		when(fila.agora()).thenReturn(new Retrato(List.of(naFila), List.of(ANA), 3, 0, new Medias(300, null, false), Exemplos.horario(), true, depois(10)));
		when(banco.travarSeLivre(9)).thenReturn(Optional.empty());
		when(banco.travar(9)).thenReturn(Optional.of(naFila));
		assertThat(mesa.proximo(ANA.id())).isEmpty();
		assertThat(mesa.proximoEsperandoAVez(ANA.id())).contains(9L);
		assertThat(naFila.com(ANA.id())).isTrue();
		verify(equipe).passaAAtender(eq(ANA.id()));
	}

}
