/**
 * Os nomes da marca, num lugar só. O portal vai mudar de nome: troque aqui e as páginas públicas mudam juntas. As formas com artigo
 * existem porque o nome novo pode ser feminino.
 */
export const MARCA = 'Liderança Adulta';

export const PORTAL = {
  nome: 'Portal do Líder',
  o: 'o Portal do Líder',
  O: 'O Portal do Líder',
  do: 'do Portal do Líder',
  no: 'no Portal do Líder',
  No: 'No Portal do Líder',
} as const;

/** O link geral do diagnóstico (sem empresa). Até 24/12/2026 ele era a página inicial; os links das empresas não mudaram. */
export const DIAGNOSTICO = '/diagnostico';

/**
 * Os dois endereços da marca: o do site (a página inicial, a política, os Termos e o suporte, na hospedagem) e o do sistema (o
 * portal, o diagnóstico e o painel, no Railway). Para montar um link, use SITE e SISTEMA, de enderecos.ts.
 */
export const ENDERECO_DO_SITE = 'https://liderancaadulta.com.br';
export const ENDERECO_DO_SISTEMA = 'https://app.liderancaadulta.com.br';

/** O contato público da marca, o mesmo da política de privacidade. */
export const EMAIL_DE_CONTATO = 'contato@liderancaadulta.com.br';
