import { DOCUMENT, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';

import { SISTEMA } from './enderecos';
import { EMAIL_DE_CONTATO, ENDERECO_DO_SITE, MARCA } from './nomes';

/**
 * As tags das páginas do site (a inicial e a política), para o Google e para a prévia do link no WhatsApp. Chame no construtor: elas
 * precisam estar no HTML que sai pronto do build, porque quem monta a prévia não roda JavaScript. O título vem da rota. A descrição da
 * página inicial e a imagem da prévia, a mesma nas duas, ficam no index.html: uma imagem nova leva um nome novo, porque o WhatsApp e o
 * LinkedIn guardam a antiga pelo endereço.
 */
export function descreverPagina(titulo: string, descricao: string): void {
  const meta = inject(Meta);
  meta.updateTag({ name: 'description', content: descricao });
  meta.updateTag({ property: 'og:title', content: titulo });
  meta.updateTag({ property: 'og:description', content: descricao });
}

/** O endereço oficial da página. O site também abre por outros (com "www", pelo servidor do sistema), e o Google precisa de um só. */
export function dizerOEndereco(caminho: string): void {
  const pagina = inject(DOCUMENT);
  const endereco = ENDERECO_DO_SITE + caminho;
  noAlto(pagina, 'link', 'link[rel="canonical"]', { rel: 'canonical', href: endereco });
  noAlto(pagina, 'meta', 'meta[property="og:url"]', { property: 'og:url', content: endereco });
}

/** O nome e o logotipo que o Google mostra ao lado dos resultados. Só na página inicial. */
export function apresentarAMarca(): void {
  const site = ENDERECO_DO_SITE + '/#site';
  const organizacao = ENDERECO_DO_SITE + '/#organizacao';
  const dados = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': site,
        name: MARCA,
        url: ENDERECO_DO_SITE + '/',
        inLanguage: 'pt-BR',
        publisher: { '@id': organizacao },
      },
      {
        '@type': 'Organization',
        '@id': organizacao,
        name: MARCA,
        url: ENDERECO_DO_SITE + '/',
        logo: ENDERECO_DO_SITE + '/icones/icone-512.png',
        email: EMAIL_DE_CONTATO,
      },
    ],
  };
  const tipo = 'application/ld+json';
  noAlto(inject(DOCUMENT), 'script', `script[type="${tipo}"]`, { type: tipo }).textContent =
    JSON.stringify(dados);
}

/**
 * O diagnóstico mora em outro servidor, mais longe. Quando a pessoa chega perto de um botão que leva para lá, o navegador que sabe
 * (Chrome, Edge) já busca a página, e o toque abre na hora. Os outros ignoram isto.
 */
export function adiantarOSistema(): void {
  const pagina = inject(DOCUMENT);
  if (!SISTEMA) return;
  const tipo = 'speculationrules';
  noAlto(pagina, 'script', `script[type="${tipo}"]`, { type: tipo }).textContent = JSON.stringify({
    prefetch: [{ where: { href_matches: SISTEMA + '/*' }, eagerness: 'moderate' }],
  });
}

/**
 * Muda a tag que já existe (o HTML pronto passa por aqui de novo no navegador) ou põe uma nova logo depois do título: quem monta a
 * prévia lê só o começo da página.
 */
function noAlto(
  pagina: Document,
  nome: string,
  seletor: string,
  atributos: Record<string, string>,
): HTMLElement {
  const achada = pagina.head.querySelector<HTMLElement>(seletor);
  const tag = achada ?? pagina.createElement(nome);
  for (const [atributo, valor] of Object.entries(atributos)) tag.setAttribute(atributo, valor);
  if (!achada)
    pagina.head.insertBefore(tag, pagina.head.querySelector('title')?.nextSibling ?? null);
  return tag;
}
