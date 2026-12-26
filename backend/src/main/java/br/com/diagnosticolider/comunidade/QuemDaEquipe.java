package br.com.diagnosticolider.comunidade;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.acesso.UsuarioLogado;

/**
 * Quem da equipe do painel está agindo na comunidade (respondendo pelo mentor, decidindo uma denúncia): o id do
 * usuário e o nome, como o histórico da Store guarda.
 */
@Component
public class QuemDaEquipe {

	/** id: o usuário do painel (nulo fora do painel); nome: como aparece no histórico. */
	public record Autor(Long id, String nome) {
	}

	private final QuemEsta quem;

	QuemDaEquipe(QuemEsta quem) {
		this.quem = quem;
	}

	public Autor agora() {
		Authentication a = SecurityContextHolder.getContext().getAuthentication();
		Long id = a != null && a.getPrincipal() instanceof UsuarioLogado u ? u.getId() : null;
		return new Autor(id, quem.nome());
	}

}
