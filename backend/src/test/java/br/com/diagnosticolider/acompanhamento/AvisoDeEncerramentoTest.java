package br.com.diagnosticolider.acompanhamento;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

import org.junit.jupiter.api.Test;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import br.com.diagnosticolider.convite.ParticipacaoService.ResumoParticipacao;
import br.com.diagnosticolider.empresa.PaletaMarca;

/**
 * Desde 20/12/2026 o gestor não recebe o resultado do grupo quando a avaliação encerra: sai só o aviso de
 * encerramento, com a participação final, e a equipe envia o resultado depois, por fora.
 */
class AvisoDeEncerramentoTest {

	private static final Instant AGORA = Instant.parse("2026-12-21T12:00:00Z");

	private final SpringTemplateEngine templates = new SpringTemplateEngine();

	AvisoDeEncerramentoTest() {
		var resolvedor = new ClassLoaderTemplateResolver();
		resolvedor.setPrefix("templates/");
		resolvedor.setSuffix(".html");
		resolvedor.setTemplateMode(TemplateMode.HTML);
		resolvedor.setCharacterEncoding("UTF-8");
		templates.setTemplateResolver(resolvedor);
	}

	private static ResumoParticipacao resumo(int total, int responderam) {
		return new ResumoParticipacao(total, responderam, 0, total - responderam, total, List.of(), List.of());
	}

	@Test
	void prazoVencidoAvisaSemPrometerOResultado() {
		var t = AcompanhamentoService.textosFinais("Vale Norte", resumo(30, 24), AGORA.minusSeconds(3600), true, AGORA);

		assertThat(t.assunto()).isEqualTo("Vale Norte: avaliação encerrada");
		assertThat(t.rotulo()).startsWith("Encerramento da avaliação · ");
		assertThat(t.titulo()).isEqualTo("A avaliação terminou: 24 de 30 líderes responderam");
		assertThat(t.subtitulo()).isEqualTo("Em anexo, a participação final da Vale Norte.");
		assertThat(List.of(t.assunto(), t.rotulo(), t.titulo(), t.subtitulo())).noneMatch(s -> s.contains("resultado"));
	}

	@Test
	void todosResponderamAntesDoPrazoTambemSoAvisa() {
		var t = AcompanhamentoService.textosFinais("Vale Norte", resumo(12, 12), AGORA.plusSeconds(86_400), false, AGORA);

		assertThat(t.assunto()).isEqualTo("Vale Norte: todos os líderes responderam");
		assertThat(t.subtitulo()).isEqualTo("A participação está completa. Em anexo, a participação final da Vale Norte.");
	}

	@Test
	void oEmailDeEncerramentoDizQueOResultadoVemPelaEquipe() {
		String html = texto(render(true));

		assertThat(html).contains("O resultado do grupo vem pela nossa equipe", "nós enviamos para você depois")
			.doesNotContain("Índice médio", "consolidado", "Acompanhar ao vivo", "Ver o resultado");
	}

	@Test
	void oRelatorioDiarioNaoLevaAPaginaNenhuma() {
		// Desde 21/12/2026 o gestor só tem os e-mails: o Portal do Gestor saiu, então nada de botão nem de código.
		String bruto = render(false);
		String html = texto(bruto);

		assertThat(html).contains("Título")
			.doesNotContain("Acompanhar ao vivo", "código de acesso", "O resultado do grupo vem pela nossa equipe");
		assertThat(bruto).doesNotContain("portal-gestor", "<a ");
	}

	private String render(boolean fim) {
		var modelo = new GestorEmail("Vale Norte", "VN", null, PaletaMarca.PADRAO, fim, "Rótulo", "Título", "Subtítulo",
				null, null, List.of(), List.of(), 0, List.of(), List.of("Relatório de participação (PDF)"), "Rodapé.");
		var contexto = new Context(Locale.forLanguageTag("pt-BR"));
		contexto.setVariable("g", modelo);
		return templates.process("email/gestor", contexto);
	}

	private static String texto(String html) {
		return html.replaceAll("(?s)<!--.*?-->", "").replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ");
	}

}
