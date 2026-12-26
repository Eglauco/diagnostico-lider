package br.com.diagnosticolider.portal;

/**
 * Como o mentor recebe as perguntas novas por e-mail: a primeira na hora e as seguintes juntas, uma vez por dia (às 8h) ou
 * nunca. O sino e o push não mudam com esta escolha.
 */
public enum AvisoPorEmail {
	NA_HORA, UMA_VEZ_POR_DIA, DESLIGADO
}
