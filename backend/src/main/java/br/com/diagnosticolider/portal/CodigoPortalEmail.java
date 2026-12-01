package br.com.diagnosticolider.portal;

/**
 * O que o template email/acesso-portal.html usa. Público porque o Thymeleaf lê os campos por reflexão.
 *
 * @param codigo   os 6 dígitos, sem espaço ("482913"): o template mostra 3 + 3 sem um espaço de verdade,
 *                 para copiar e colar trazer só os números
 * @param cadastro true no primeiro acesso; false no "esqueci a senha"
 * @param validade "10 minutos"
 * @param portal   o endereço do portal, para entrar outro dia
 */
public record CodigoPortalEmail(String codigo, boolean cadastro, String validade, String portal) {
}
