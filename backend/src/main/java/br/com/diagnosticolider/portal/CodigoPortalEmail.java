package br.com.diagnosticolider.portal;

/**
 * O que o template email/acesso-portal.html usa. Público porque o Thymeleaf lê os campos por reflexão.
 *
 * @param codigo   os 6 dígitos, sem espaço ("482913"): o template mostra 3 + 3 sem um espaço de verdade,
 *                 para copiar e colar trazer só os números
 * @param cadastro true no primeiro acesso; false no "esqueci a senha" e na exclusão
 * @param validade "10 minutos"
 * @param portal   o endereço do portal, para entrar outro dia
 * @param app      o pedido veio do app Liderança Adulta (a marca do e-mail muda)
 * @param exclusao o código confirma a exclusão da conta
 */
public record CodigoPortalEmail(String codigo, boolean cadastro, String validade, String portal, boolean app,
		boolean exclusao) {

	public CodigoPortalEmail(String codigo, boolean cadastro, String validade, String portal, boolean app) {
		this(codigo, cadastro, validade, portal, app, false);
	}

	public CodigoPortalEmail(String codigo, boolean cadastro, String validade, String portal) {
		this(codigo, cadastro, validade, portal, false, false);
	}

	/** O título do e-mail (e da aba do navegador): para que serve o código. */
	public String titulo() {
		if (exclusao) {
			return "Seu código para excluir a conta";
		}
		return cadastro ? "Seu código para criar o acesso" : "Seu código para trocar a senha";
	}

}
