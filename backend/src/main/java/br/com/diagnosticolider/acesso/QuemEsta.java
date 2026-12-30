package br.com.diagnosticolider.acesso;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Quem está fazendo a ação, para a auditoria ("Editado por Ana"): o administrador logado no painel. Null fora dessas
 * requisições: o líder no link pessoal, o agendador, o envio em segundo plano. Até 21/12/2026 o gestor também agia pela
 * página do RH ("RH · rh@empresa.com.br"); esses autores ficaram no histórico, mas nada novo sai assim.
 */
@Component
public class QuemEsta {

	private final UsuarioRepository usuarios;

	QuemEsta(UsuarioRepository usuarios) {
		this.usuarios = usuarios;
	}

	public String nome() {
		Authentication autenticacao = SecurityContextHolder.getContext().getAuthentication();
		if (autenticacao != null && autenticacao.getPrincipal() instanceof UsuarioLogado logado) {
			return usuarios.findById(logado.getId()).map(Usuario::getNome).orElse(logado.getUsername());
		}
		return null;
	}

	/** O código de quem está no painel (nulo fora dele). */
	public Long id() {
		Authentication autenticacao = SecurityContextHolder.getContext().getAuthentication();
		return autenticacao != null && autenticacao.getPrincipal() instanceof UsuarioLogado logado ? logado.getId() : null;
	}

}
