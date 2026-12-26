package br.com.diagnosticolider.acesso;

import org.springframework.stereotype.Component;

/** Confere de novo quem entrou no painel e ficou com algo aberto (a linha do Suporte): a mesma regra de {@link SessaoValidaFilter}. */
@Component
public class AcessoAoPainel {

	private final UsuarioRepository usuarios;

	AcessoAoPainel(UsuarioRepository usuarios) {
		this.usuarios = usuarios;
	}

	/** O usuário continua ativo e com a mesma senha de quando entrou (credenciais: UsuarioLogado#getCredenciaisEm, em texto). */
	public boolean aindaVale(long usuario, String credenciais) {
		return usuarios.findById(usuario).filter(Usuario::isAtivo).filter(u -> u.getCredenciaisEm().toString().equals(credenciais)).isPresent();
	}

}
