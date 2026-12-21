/**
 * Os endereços que abrem um e-mail já escrito no Outlook na web, no Gmail na web ou no programa do computador
 * (mailto): a mensagem do Portal do Líder que a equipe manda a um líder do próprio e-mail (mensagem-portal-rh.ts).
 */

export interface EmailPronto {
  para: string[];
  ocultos: string[];
  assunto: string;
  corpo: string;
}

export type ProgramaEmail = 'OUTLOOK' | 'GMAIL' | 'APP';

/** Os endereços que abrem o e-mail já escrito: Outlook na web, Gmail na web e o programa padrão (mailto). */
export function enderecoDoEmail(programa: ProgramaEmail, e: EmailPronto): string {
  const para = e.para.join(',');
  const ocultos = e.ocultos.join(',');
  const consulta = (partes: Record<string, string>) =>
    Object.entries(partes)
      .filter(([, valor]) => valor)
      .map(([chave, valor]) => `${chave}=${encodeURIComponent(valor)}`)
      .join('&');
  switch (programa) {
    case 'OUTLOOK':
      return `https://outlook.office.com/mail/deeplink/compose?${consulta({ to: para, bcc: ocultos, subject: e.assunto, body: e.corpo })}`;
    case 'GMAIL':
      return `https://mail.google.com/mail/?view=cm&fs=1&${consulta({ to: para, bcc: ocultos, su: e.assunto, body: e.corpo })}`;
    case 'APP':
      return `mailto:${e.para.map(encodeURIComponent).join(',')}?${consulta({ bcc: ocultos, subject: e.assunto, body: e.corpo })}`;
  }
}
