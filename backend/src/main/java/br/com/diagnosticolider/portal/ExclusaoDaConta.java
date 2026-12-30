package br.com.diagnosticolider.portal;

import java.util.List;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;

/**
 * Excluir a conta, como a Apple, o Google e a LGPD pedem (21/12/2026): no app Liderança Adulta (Meu perfil) e na página
 * pública /excluir-conta, sem o app. O código do e-mail confirma ({@link PortalService#excluirConta}); depois que o
 * banco confirma, a foto sai da S3 e a pessoa recebe a confirmação por e-mail (a Apple pede que ela saiba que terminou).
 * <p>
 * O diagnóstico respondido no site (hoje, só pelo link de uma empresa) não faz parte da conta e fica: é de outro serviço (o diagnóstico de carreira), e a
 * tela de exclusão diz isso.
 */
@Service
public class ExclusaoDaConta {

	private static final Logger log = LoggerFactory.getLogger(ExclusaoDaConta.class);

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	/** O que o template email/conta-excluida.html usa (público: o Thymeleaf lê os campos por reflexão). */
	public record ContaExcluidaEmail(String nome, boolean app, List<String> avisos) {
	}

	private final PortalService portal;

	private final PerfilDoPortal perfil;

	private final List<AoExcluirConta> acertos;

	private final Correio correio;

	private final ITemplateEngine templates;

	ExclusaoDaConta(PortalService portal, PerfilDoPortal perfil, List<AoExcluirConta> acertos, Correio correio,
			ITemplateEngine templates) {
		this.portal = portal;
		this.perfil = perfil;
		this.acertos = acertos;
		this.correio = correio;
		this.templates = templates;
	}

	/**
	 * Exclui a conta do e-mail, com o código que foi para ele. Fora de transação de propósito: a foto e o e-mail só
	 * saem depois que o banco confirmou a exclusão.
	 */
	public void excluir(String email, String codigo, String ip, boolean peloApp) {
		PortalService.ContaExcluida excluida = portal.excluirConta(email, codigo, ip, acertos);
		perfil.apagarFoto(excluida.contaId(), excluida.foto());
		confirmar(excluida, peloApp);
	}

	/** Tira uma conta de demonstração, com tudo o que é dela, sem código e sem e-mail (o pacote revisores a refaz). */
	void excluirDeTeste(long conta) {
		portal.excluirDeTeste(conta, acertos).ifPresent(e -> perfil.apagarFoto(e.contaId(), e.foto()));
	}

	/** A confirmação por e-mail. Se não sair, a conta já saiu do mesmo jeito: fica só o registro. */
	private void confirmar(PortalService.ContaExcluida excluida, boolean peloApp) {
		String nome = excluida.nome() == null || excluida.nome().isBlank() ? null : excluida.nome().strip().split("\\s+")[0];
		var contexto = new Context(PT_BR);
		contexto.setVariable("a", new ContaExcluidaEmail(nome, peloApp, excluida.avisos()));
		try {
			String html = templates.process("email/conta-excluida", contexto);
			correio.enviar(new EmailSender.Mensagem(excluida.email(), "Sua conta foi excluída", html, List.of()),
					new Correio.Origem(EmailEnviado.Tipo.ACESSO_PORTAL, null, null, null));
		}
		catch (RuntimeException e) {
			log.warn("A conta {} saiu, mas o e-mail de confirmação não foi: {}", excluida.contaId(), e.getMessage());
		}
	}

}
