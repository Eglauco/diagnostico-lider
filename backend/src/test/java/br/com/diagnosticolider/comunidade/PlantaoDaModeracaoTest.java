package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.denuncia;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import br.com.diagnosticolider.comunidade.DenunciaDaComunidade.Alvo;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;

/**
 * O e-mail ao plantão: vai para a titular e a substituta, com o motivo, a comunidade, o prazo e o link do painel, e
 * nunca com o texto denunciado. Sem plantão, não sai nada. O envio de verdade fica no mock do Correio.
 */
class PlantaoDaModeracaoTest {

	private final PlantaoDaComunidadeRepository plantoes = mock(PlantaoDaComunidadeRepository.class);

	private final ApplicationEventPublisher eventos = mock(ApplicationEventPublisher.class);

	private final Correio correio = mock(Correio.class);

	private final SpringTemplateEngine templates = new SpringTemplateEngine();

	private final PlantaoDaModeracao plantao;

	PlantaoDaModeracaoTest() {
		var resolvedor = new ClassLoaderTemplateResolver();
		resolvedor.setPrefix("templates/");
		resolvedor.setSuffix(".html");
		resolvedor.setTemplateMode(TemplateMode.HTML);
		resolvedor.setCharacterEncoding("UTF-8");
		templates.setTemplateResolver(resolvedor);
		plantao = new PlantaoDaModeracao(plantoes, eventos, templates, correio, new AppProperties("https://exemplo.com/", null, null, null, null),
				Clock.fixed(AGORA, ZoneOffset.UTC));
	}

	@Test
	void vaiParaATitularEASubstitutaSoComOMotivoAComunidadeEOPrazo() {
		when(plantoes.findById(1)).thenReturn(Optional.of(new PlantaoDaComunidade("ana@exemplo.test", "bia@exemplo.test")));
		DenunciaDaComunidade d = new DenunciaDaComunidade(90L, Alvo.POST, 31L, DadosDeTeste.COMUNIDADE, 8L, MotivoDaDenuncia.VIDA,
				"Texto que ninguém do plantão lê por e-mail", AGORA);

		plantao.avisar(d, RegrasDaComunidade.TITULO);

		ArgumentCaptor<PlantaoDaModeracao.EmailUrgente> evento = ArgumentCaptor.forClass(PlantaoDaModeracao.EmailUrgente.class);
		verify(eventos).publishEvent(evento.capture());
		PlantaoDaModeracao.EmailUrgente e = evento.getValue();
		assertThat(e.para()).containsExactly("ana@exemplo.test", "bia@exemplo.test");
		assertThat(e.assunto()).isEqualTo("Denúncia grave na comunidade: Alguém pode estar correndo risco de vida");
		assertThat(e.modelo().link()).isEqualTo("https://exemplo.com/administrador/comunidade?aba=denuncias");
		assertThat(e.modelo().prazo()).isEqualTo("15 de dezembro, às 14h");

		plantao.enviar(e);

		ArgumentCaptor<EmailSender.Mensagem> mensagem = ArgumentCaptor.forClass(EmailSender.Mensagem.class);
		ArgumentCaptor<Correio.Origem> origem = ArgumentCaptor.forClass(Correio.Origem.class);
		verify(correio).enviar(mensagem.capture(), origem.capture());
		assertThat(origem.getValue().tipo()).isEqualTo(EmailEnviado.Tipo.COMUNIDADE);
		String texto = mensagem.getValue().html().replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ");
		assertThat(texto).contains("Alguém pode estar correndo risco de vida", RegrasDaComunidade.TITULO, "15 de dezembro, às 14h", "Abrir as denúncias")
			.doesNotContain("Texto que ninguém");
		assertThat(mensagem.getValue().para()).containsExactly("ana@exemplo.test", "bia@exemplo.test");
	}

	@Test
	void oEmailDizOQueFoiEscondido() {
		when(plantoes.findById(1)).thenReturn(Optional.of(new PlantaoDaComunidade("ana@exemplo.test", null)));

		plantao.avisar(denuncia(90, Alvo.PERGUNTA, 31, 8, MotivoDaDenuncia.VIDA, 0), RegrasDaComunidade.TITULO);
		plantao.avisar(denuncia(91, Alvo.PERFIL, 8, 8, MotivoDaDenuncia.VIDA, 0), RegrasDaComunidade.TITULO);

		ArgumentCaptor<PlantaoDaModeracao.EmailUrgente> evento = ArgumentCaptor.forClass(PlantaoDaModeracao.EmailUrgente.class);
		verify(eventos, times(2)).publishEvent(evento.capture());
		EmailDoPlantao daPergunta = evento.getAllValues().getFirst().modelo();
		assertThat(daPergunta.titulo()).isEqualTo("Denúncia grave numa pergunta de aula");
		assertThat(daPergunta.explicacao()).contains("escondeu uma pergunta de uma aula", "a devolve à aula");
		assertThat(evento.getAllValues().getLast().modelo().explicacao()).contains("escondeu um perfil", "o devolve à comunidade");
	}

	@Test
	void semPlantaoNaoSaiNada() {
		when(plantoes.findById(1)).thenReturn(Optional.of(new PlantaoDaComunidade(null, null)));

		plantao.avisar(denuncia(90, Alvo.POST, 31, 8, MotivoDaDenuncia.INTIMO, 0), "Comunidade aberta");

		verify(eventos, never()).publishEvent(any());
		verify(correio, never()).enviar(any(), eq(new Correio.Origem(EmailEnviado.Tipo.COMUNIDADE, null, null, null)));
	}

	@Test
	void aSubstitutaIgualATitularNaoRecebeDuasVezes() {
		assertThat(new PlantaoDaComunidade("ana@exemplo.test", "ANA@exemplo.test").destinatarios()).containsExactly("ana@exemplo.test");
		assertThat(new PlantaoDaComunidade(null, "bia@exemplo.test").destinatarios()).containsExactly("bia@exemplo.test");
		assertThat(new PlantaoDaComunidade(" ", null).destinatarios()).isEqualTo(List.of());
	}

}
