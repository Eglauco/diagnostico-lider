package br.com.diagnosticolider.portal;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Quem emite os certificados do Portal do Líder (application.yml, app.certificado). emissor: o nome no
 * rodapé do certificado. cnpj: sai só se preenchido. assinatura e cargo: a linha da assinatura (sem o
 * nome, o certificado sai sem ela: a autenticidade vem do código e do QR Code). linkedinOrganizacao: o id
 * (o número) da página da empresa no LinkedIn, para o "Adicionar ao perfil" ligar o certificado à página;
 * vazio, vai só o nome do emissor.
 */
@ConfigurationProperties("app.certificado")
public record CertificadoProperties(String emissor, String cnpj, String assinatura, String cargo, String linkedinOrganizacao) {
}
