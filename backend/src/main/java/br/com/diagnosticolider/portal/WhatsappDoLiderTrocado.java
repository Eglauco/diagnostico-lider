package br.com.diagnosticolider.portal;

/**
 * A pessoa salvou um WhatsApp novo no Meu perfil do Portal do Líder (só os dígitos, com DDD). Os
 * cadastros dela nas empresas passam a usar o número novo: é por ele que o gestor fala com ela.
 */
public record WhatsappDoLiderTrocado(String email, String whatsapp) {
}
