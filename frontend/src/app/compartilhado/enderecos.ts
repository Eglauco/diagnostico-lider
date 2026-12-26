/**
 * Onde mora cada metade. Desde 26/12/2026 a página inicial, a política, os Termos e o suporte público ficam na hospedagem de sites (o
 * SITE, em liderancaadulta.com.br), e o portal, o diagnóstico e o painel, no Railway (o SISTEMA, em app.liderancaadulta.com.br). Um
 * link de uma metade para a outra é um `href` com um destes na frente, nunca um `routerLink`: a outra não está neste pacote.
 *
 * Vazio quer dizer "neste mesmo endereço". Este arquivo é o do `ng serve`, em que tudo abre junto. No build, o angular.json
 * (fileReplacements) põe no lugar dele o enderecos.sistema.ts ou o enderecos.site.ts.
 */
export const SITE = '';
export const SISTEMA = '';
