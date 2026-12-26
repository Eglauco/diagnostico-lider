package br.com.diagnosticolider.notificacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;

/** Nenhum e-mail sai para uma conta de teste (V64): o endereço dela não existe, e uma devolução sujaria o domínio. */
class CorreioTest {

	private static final Correio.Origem LOJA = new Correio.Origem(EmailEnviado.Tipo.LOJA, null, null, null);

	private final EmailSender sender = mock(EmailSender.class);

	private final EmailEnviadoRepository emails = mock(EmailEnviadoRepository.class);

	private final LogoEmbutida logo = mock(LogoEmbutida.class);

	private final Correio correio = new Correio(sender, emails, mock(ApplicationEventPublisher.class),
			Clock.fixed(Instant.parse("2026-12-26T12:00:00Z"), ZoneOffset.UTC), logo, email -> email.endsWith(".example"));

	@BeforeEach
	void montar() {
		when(logo.embutir(any())).thenAnswer(inv -> inv.getArgument(0));
		when(emails.save(any())).thenAnswer(inv -> inv.getArgument(0));
	}

	private static EmailSender.Mensagem para(String... emails) {
		return new EmailSender.Mensagem(List.of(emails), "Pedido confirmado", "<p>oi</p>", List.of());
	}

	@Test
	void paraUmaContaDeTesteNadaSaiENadaEntraNoHistorico() {
		assertThat(correio.enviar(para("clara@vale-norte.example"), LOJA)).isNull();

		verify(sender, never()).enviar(any());
		verify(emails, never()).save(any());
	}

	@Test
	void osOutrosDestinatariosContinuamRecebendo() {
		correio.enviar(para("clara@vale-norte.example", "ana@exemplo.test"), LOJA);

		var enviada = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		verify(sender).enviar(enviada.capture());
		assertThat(enviada.getValue().para()).containsExactly("ana@exemplo.test");
	}

}
