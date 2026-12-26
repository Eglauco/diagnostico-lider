package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.ANA;
import static br.com.diagnosticolider.suporte.Exemplos.AS_DEZ;
import static br.com.diagnosticolider.suporte.Exemplos.BEATRIZ;
import static br.com.diagnosticolider.suporte.Exemplos.atendimento;
import static br.com.diagnosticolider.suporte.Exemplos.aviso;
import static br.com.diagnosticolider.suporte.Exemplos.comAAna;
import static br.com.diagnosticolider.suporte.Exemplos.depois;
import static br.com.diagnosticolider.suporte.Exemplos.imagem;
import static br.com.diagnosticolider.suporte.Exemplos.junto;
import static br.com.diagnosticolider.suporte.Exemplos.texto;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.portal.MensagensNoCelular;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.Exemplos.Relogio;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;

/** O que o celular do líder mostra: quem é e o que aconteceu, nunca o que foi escrito. */
class AvisoDoSuporteTest {

	private final BancoDoSuporte banco = mock(BancoDoSuporte.class);

	private final EquipeDoSuporte equipe = mock(EquipeDoSuporte.class);

	private final Relogio relogio = new Relogio(depois(5));

	private final AvisoDoSuporte avisos = new AvisoDoSuporte(banco, equipe, relogio);

	private Optional<String> diz(Atendimento a, MensagemDoSuporte... novas) {
		return aviso(a, novas).map(x -> x.titulo() + " / " + x.texto());
	}

	private Optional<MensagensNoCelular.Aviso> aviso(Atendimento a, MensagemDoSuporte... novas) {
		when(banco.daConta(BEATRIZ, a.id)).thenReturn(Optional.of(a));
		when(banco.mensagens(anyLong(), anyLong())).thenReturn(List.of(novas));
		when(equipe.daId(ANA.id())).thenReturn(Optional.of(ANA));
		return avisos.aviso(BEATRIZ, a.id, Datas.FUSO);
	}

	@Test
	void aVezChegou() {
		assertThat(diz(comAAna(9), Exemplos.aviso(2, Quem.EQUIPE, Aviso.ENTROU, "Ana", depois(2)), texto(3, Quem.EQUIPE, depois(2))))
			.contains("Chegou a sua vez / Ana, do suporte, entrou na sua conversa.");
	}

	@Test
	void umaRespostaVariasEUmaImagem() {
		assertThat(diz(comAAna(9), texto(4, Quem.EQUIPE, depois(3)))).contains("Ana, do suporte / Respondeu a sua mensagem.");
		assertThat(diz(comAAna(9), texto(4, Quem.EQUIPE, depois(3)), texto(5, Quem.EQUIPE, depois(3)), texto(6, Quem.EQUIPE, depois(4))))
			.contains("Ana, do suporte / 3 mensagens novas.");
		assertThat(diz(comAAna(9), imagem(4, Quem.EQUIPE, depois(3)))).contains("Ana, do suporte / Mandou uma imagem.");
	}

	@Test
	void outraPessoaAssumiuOuVoltouAFalar() {
		assertThat(diz(comAAna(9), Exemplos.aviso(4, Quem.EQUIPE, Aviso.TROCOU, "Ana", depois(3))))
			.contains("Ana, do suporte / Assumiu a sua conversa e já tem o histórico.");
		assertThat(diz(comAAna(9), Exemplos.aviso(4, Quem.EQUIPE, Aviso.CONTINUOU, "Ana", depois(3)))).contains("Ana, do suporte / Voltou a falar com você.");
	}

	@Test
	void aPerguntaOLembreteEAHoraMarcada() {
		Atendimento a = comAAna(9);
		a.perguntou(depois(4));
		assertThat(diz(a, Exemplos.aviso(4, Quem.EQUIPE, Aviso.PERGUNTOU, "Ana", depois(4)))).contains("Ana, do suporte / Deu certo? Conte se o problema foi resolvido.");

		assertThat(diz(a)).as("já leu a pergunta").isEmpty();
		assertThat(diz(a, texto(5, Quem.EQUIPE, depois(5)))).as("a pergunta já foi lida: a novidade é a mensagem").contains("Ana, do suporte / Respondeu a sua mensagem.");

		Atendimento parado = comAAna(9);
		parado.escreveuAEquipe(Duration.ofMinutes(3), depois(3));
		assertThat(diz(parado)).as("nada novo e nenhum lembrete").isEmpty();
		parado.lembrou(depois(8));
		assertThat(diz(parado)).contains("Ana está esperando a sua resposta / Quando puder, continue a conversa.");
		parado.vaiEncerrar(depois(20));
		assertThat(diz(parado)).contains(junto("Ana está esperando a sua resposta / Sem ela, a conversa encerra às 10h20."));
	}

	@Test
	void aHoraMarcadaSaiNoRelogioDoCelular() {
		Atendimento parado = comAAna(9);
		parado.escreveuAEquipe(Duration.ofMinutes(3), depois(3));
		parado.vaiEncerrar(depois(20));
		aviso(parado);
		assertThat(avisos.aviso(BEATRIZ, 9, ZoneId.of("America/Manaus")).orElseThrow().texto()).isEqualTo(junto("Sem ela, a conversa encerra às 9h20."));
		assertThat(avisos.aviso(BEATRIZ, 9, ZoneId.of("America/Rio_Branco")).orElseThrow().texto()).isEqualTo(junto("Sem ela, a conversa encerra às 8h20."));
	}

	@Test
	void oFimSoAvisaQuemNaoEncerrou() {
		Atendimento pelaEquipe = comAAna(9);
		pelaEquipe.encerrar(Fim.RESOLVIDO, Quem.EQUIPE, ANA.id(), depois(4));
		assertThat(diz(pelaEquipe, Exemplos.aviso(4, Quem.EQUIPE, Aviso.RESOLVIDO, "Ana", depois(4)))).contains("Atendimento encerrado / Conte como foi. É um toque só.");

		Atendimento semResposta = comAAna(9);
		semResposta.encerrar(Fim.INATIVIDADE, Quem.SISTEMA, null, depois(4));
		assertThat(diz(semResposta, Exemplos.aviso(4, Quem.SISTEMA, Aviso.INATIVIDADE, null, depois(4))))
			.contains("Encerramos o seu atendimento / Ficamos sem a sua resposta. Se ainda precisar, continue por aqui.");

		Atendimento peloLider = comAAna(9);
		peloLider.encerrar(Fim.RESOLVIDO, Quem.LIDER, null, depois(4));
		assertThat(diz(peloLider, texto(4, Quem.EQUIPE, depois(3)))).isEmpty();
	}

	@Test
	void umaPerguntaQueJaPerdeuOSentidoNaoViraChegouASuaVez() {
		assertThat(diz(comAAna(9), Exemplos.aviso(4, Quem.EQUIPE, Aviso.PERGUNTOU, "Ana", depois(4)))).isEmpty();
		assertThat(diz(comAAna(9), Exemplos.aviso(4, Quem.EQUIPE, Aviso.PERGUNTOU, "Ana", depois(4)), texto(5, Quem.EQUIPE, depois(5))))
			.contains("Ana, do suporte / Respondeu a sua mensagem.");
	}

	@Test
	void voltarParaAFilaNaoTocaOCelular() {
		Atendimento a = comAAna(9);
		a.voltarParaAFila(depois(4));
		assertThat(diz(a, Exemplos.aviso(4, Quem.EQUIPE, Aviso.VOLTOU, "Ana", depois(4)))).isEmpty();
	}

	@Test
	void deNoiteSoTocaParaQuemEscreveuHaPouco() {
		Atendimento a = comAAna(9);
		assertThat(aviso(a, texto(4, Quem.EQUIPE, depois(5))).orElseThrow().acorda()).as("escreveu às 10h, são 10h05").isTrue();
		relogio.passar(Duration.ofMinutes(26));
		assertThat(aviso(a, texto(4, Quem.EQUIPE, depois(5))).orElseThrow().acorda()).isFalse();
		assertThat(aviso(atendimento(9)).isEmpty()).as("na fila, sem nada novo").isTrue();
		assertThat(AS_DEZ).isBefore(relogio.instant());
	}

}
