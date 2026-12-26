package br.com.diagnosticolider.compartilhado;

import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * O que o painel do administrador está mostrando: os líderes de verdade ou as contas de teste (V64). Com a chave do menu da conta ligada,
 * cada chamada do painel leva {@code ?teste=true}. Fora do painel (o portal, o app, os agendadores), são sempre os líderes de verdade.
 */
public final class MundoDoPainel {

	private static final String PAINEL = "/api/admin/";

	private MundoDoPainel() {
	}

	public static boolean teste() {
		return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes a
				&& a.getRequest().getRequestURI().startsWith(PAINEL) && "true".equals(a.getRequest().getParameter("teste"));
	}

}
