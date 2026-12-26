package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.ANA;
import static br.com.diagnosticolider.suporte.Exemplos.BEATRIZ;
import static br.com.diagnosticolider.suporte.Exemplos.atendimento;
import static br.com.diagnosticolider.suporte.Exemplos.comAAna;
import static br.com.diagnosticolider.suporte.Exemplos.depois;
import static br.com.diagnosticolider.suporte.Exemplos.horario;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.PlatformTransactionManager;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.Exemplos.Relogio;
import br.com.diagnosticolider.suporte.FilaDoSuporte.Retrato;
import br.com.diagnosticolider.suporte.MediasDoSuporte.Medias;

/** Os e-mails do Suporte: a resposta sem ler, a cópia e o aviso à equipe. */
class EmailsDoSuporteTest {

	private final BancoDoSuporte banco = mock(BancoDoSuporte.class);

	private final EquipeDoSuporte equipe = mock(EquipeDoSuporte.class);

	private final FilaDoSuporte fila = mock(FilaDoSuporte.class);

	private final AjustesDoSuporte ajustes = mock(AjustesDoSuporte.class);

	private final PresencaDoLider lideres = mock(PresencaDoLider.class);

	private final Correio correio = mock(Correio.class);

	private final RegistroDoSuporte registro = mock(RegistroDoSuporte.class);

	private final Relogio relogio = new Relogio(depois(30));

	private EmailsDoSuporte emails;

	@BeforeEach
	void montar() {
		emails = new EmailsDoSuporte(banco, registro, equipe, fila, ajustes, lideres, Exemplos.templates(), correio,
				mock(PlatformTransactionManager.class), relogio, new AppProperties("https://exemplo.com/", null, null, null, null));
		when(equipe.daId(ANA.id())).thenReturn(Optional.of(ANA));
		when(equipe.emails()).thenReturn(List.of("ana@exemplo.test"));
		when(banco.email(BEATRIZ)).thenReturn(Optional.of("beatriz@exemplo.test"));
		when(banco.avisarAEquipe(any(), any())).thenReturn(true);
		ligados(true);
	}

	private void ligados(boolean sim) {
		when(ajustes.geral()).thenReturn(new AjustesDoSuporte.Geral(true, null, null, null, null, null, true, 5, 10, 2880, 3, sim, sim, 60, 6, null, null));
	}

	private EmailSender.Mensagem enviado() {
		ArgumentCaptor<EmailSender.Mensagem> m = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(correio).enviar(m.capture(), any());
		return m.getValue();
	}

	/** A Ana respondeu, e a Beatriz ainda não viu. */
	private Atendimento semLer() {
		Atendimento a = comAAna(9);
		when(banco.paraEmail(any(), any())).thenReturn(List.of(9L));
		when(banco.travar(9)).thenReturn(Optional.of(a));
		when(banco.novasParaOLider(anyLong(), anyLong())).thenReturn(1);
		return a;
	}

	private void foraDoAr() {
		doThrow(new IllegalStateException("fora do ar")).when(correio).enviar(any(), any());
	}

	private void esperando(Atendimento... quem) {
		when(fila.agora()).thenReturn(new Retrato(List.of(quem), List.<Atendente>of(), 0, 0, new Medias(300, null, false), horario(), true, depois(30)));
	}

	/** A Ana está disponível, com lugar para três conversas, e já se passaram estes minutos desde as 10h. */
	private void tocando(int ocupadas, int minutos, Atendimento... quem) {
		when(fila.agora())
			.thenReturn(new Retrato(List.of(quem), List.of(Exemplos.ANA), 3, ocupadas, new Medias(300, null, false), horario(), true, depois(minutos)));
	}

	@Test
	void aRespostaSemLerVaiUmaVezSemOTextoDaConversa() {
		Atendimento a = semLer();

		emails.respostasSemLer();
		emails.respostasSemLer();

		EmailSender.Mensagem m = enviado();
		assertThat(m.para()).containsExactly("beatriz@exemplo.test");
		assertThat(m.assunto()).isEqualTo("Ana respondeu ao seu atendimento");
		assertThat(m.html()).contains("Ana respondeu ao seu atendimento", a.protocolo(), "https://exemplo.com/portal-lider/suporte/9", "Abrir a conversa")
			.doesNotContain("lang:", "$" + "{");
		assertThat(a.emailEm).isEqualTo(depois(30));
		verify(registro).anotar(eq(a), eq("EMAIL"), eq(Quem.SISTEMA), any(), any(), eq(depois(30)));
	}

	@Test
	void oQueNaoSaiuNaoFicaNoRegistroETentaDeNovoDezMinutosDepois() {
		Atendimento a = semLer();
		foraDoAr();
		emails.respostasSemLer();
		assertThat(a.emailEm).as("volta a esperar um e-mail").isNull();
		relogio.passar(Duration.ofMinutes(9));
		emails.respostasSemLer();
		verify(correio).enviar(any(), any());
		verify(registro, never()).anotar(any(), any(), any(), any(), any(), any());

		reset(correio);
		relogio.passar(Duration.ofMinutes(1));
		emails.respostasSemLer();
		enviado();
		assertThat(a.emailEm).isEqualTo(depois(40));
		verify(registro).anotar(eq(a), eq("EMAIL"), eq(Quem.SISTEMA), any(), any(), eq(depois(40)));
	}

	@Test
	void quemEstaComATelaAbertaOuJaLeuNaoRecebe() {
		Atendimento a = semLer();
		when(lideres.naTela(BEATRIZ)).thenReturn(true);
		emails.respostasSemLer();
		when(lideres.naTela(BEATRIZ)).thenReturn(false);
		a.leuOLider(a.ultimaSeq);
		emails.respostasSemLer();
		verify(correio, never()).enviar(any(), any());
		assertThat(a.emailEm).isNull();
	}

	@Test
	void aEquipeSabeQueHaAlguemEsperandoENinguemAtendendo() {
		Atendimento teste = atendimento(8);
		teste.teste = true;
		when(banco.daEquipe(teste.contaId)).thenReturn(true);
		esperando(atendimento(9), teste);
		emails.ninguemAtendendo();
		EmailSender.Mensagem m = enviado();
		assertThat(m.para()).containsExactly("ana@exemplo.test");
		assertThat(m.assunto()).as("quem testa a tela não conta").isEqualTo("Há 1 pessoa esperando no Suporte");
		assertThat(m.html()).contains("30 minutos", "https://exemplo.com/administrador/suporte").doesNotContain("Beatriz");
	}

	@Test
	void oAvisoAEquipeQueNaoSaiuTentaDeNovoEmCincoMinutos() {
		esperando(atendimento(9));
		foraDoAr();
		emails.ninguemAtendendo();
		verify(banco).avisarDeNovoDepoisDe(depois(5));
		when(equipe.emails()).thenReturn(List.of());
		emails.ninguemAtendendo();
		verify(banco).avisarAEquipe(any(), any());
	}

	@Test
	void quemVoltouParaAFilaAgoraNaoEsperaDesdeOComeco() {
		Atendimento voltou = comAAna(9);
		voltou.voltarParaAFila(depois(29));
		esperando(voltou);
		emails.ninguemAtendendo();
		verify(correio, never()).enviar(any(), any());
	}

	@Test
	void aFilaQueTocaSemNinguemAssumirTambemViraEmail() {
		tocando(1, 9, atendimento(9));
		emails.ninguemAtendendo();
		tocando(3, 25, atendimento(9));
		emails.ninguemAtendendo();
		Atendimento recado = atendimento(7);
		recado.recado = true;
		tocando(1, 25, recado);
		emails.ninguemAtendendo();
		verify(correio, never()).enviar(any(), any());

		tocando(1, 11, atendimento(9));
		emails.ninguemAtendendo();
		assertThat(enviado().html()).contains("A fila está tocando, e ninguém assumiu ainda.", "11 minutos").doesNotContain("Ninguém da equipe");
	}

	@Test
	void comEmailsDesligadosOuSoTesteNadaSai() {
		Atendimento teste = atendimento(8);
		teste.teste = true;
		when(banco.daEquipe(teste.contaId)).thenReturn(true);
		esperando(teste);
		emails.ninguemAtendendo();
		ligados(false);
		esperando(atendimento(9));
		emails.ninguemAtendendo();
		emails.respostasSemLer();
		verify(correio, never()).enviar(any(), any());
		verify(banco, never()).paraEmail(any(), any());
	}

	/** O revisor de uma loja escreve no Suporte e espera a resposta: a equipe precisa saber, e o assunto diz que é teste. */
	@Test
	void aContaDeTesteTambemChamaAEquipe() {
		Atendimento revisor = atendimento(9);
		revisor.teste = true;
		esperando(revisor);
		emails.ninguemAtendendo();
		assertThat(enviado().assunto()).isEqualTo("Teste. Há 1 pessoa esperando no Suporte");
	}

	@Test
	void aCopiaLevaOPdfEContaSeNaoSaiu() {
		byte[] pdf = "pdf".getBytes(StandardCharsets.UTF_8);
		Atendimento a = comAAna(9);
		assertThat(emails.copia(a, "beatriz@exemplo.test", pdf)).isTrue();
		EmailSender.Mensagem m = enviado();
		assertThat(m.anexos()).singleElement().satisfies(x -> {
			assertThat(x.nome()).isEqualTo("atendimento-" + a.protocolo() + ".pdf");
			assertThat(x.conteudo()).isEqualTo(pdf);
		});
		foraDoAr();
		assertThat(emails.copia(a, "beatriz@exemplo.test", pdf)).isFalse();
	}

}
