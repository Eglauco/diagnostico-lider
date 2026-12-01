package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Locale;

import org.junit.jupiter.api.Test;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

/**
 * O e-mail do código: os 6 números aparecem em dois grupos de 3, para ler, mas sem um espaço de
 * verdade entre eles. Copiar e colar no campo traz só os números (com o espaço, o campo cortava o
 * último dígito).
 */
class EmailDoCodigoTest {

	private final SpringTemplateEngine templates = new SpringTemplateEngine();

	EmailDoCodigoTest() {
		var resolvedor = new ClassLoaderTemplateResolver();
		resolvedor.setPrefix("templates/");
		resolvedor.setSuffix(".html");
		resolvedor.setTemplateMode(TemplateMode.HTML);
		resolvedor.setCharacterEncoding("UTF-8");
		templates.setTemplateResolver(resolvedor);
	}

	@Test
	void codigoEmDoisGruposSemEspacoDeVerdade() {
		var contexto = new Context(Locale.forLanguageTag("pt-BR"));
		contexto.setVariable("a", new CodigoPortalEmail("672997", true, "10 minutos", "https://exemplo.com/portal-lider"));

		String html = templates.process("email/acesso-portal", contexto);

		// Os dois grupos ficam em spans colados: nada entre eles vira espaço ao copiar.
		assertThat(html).contains(">672</span><span").contains(">997</span>");
		// O texto do e-mail (o que vai para a área de transferência) nunca separa os números.
		assertThat(html.replaceAll("<[^>]+>", "")).doesNotContain("672 997").contains("672997");
	}

}
