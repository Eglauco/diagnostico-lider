import type { JornadaDoServidor, Pessoa } from '@/api/tipos';

/**
 * O resultado do diagnóstico de carreira aparece no app. Desligado pelo dono em 30/12/2026, por enquanto: o app não fala de
 * diagnóstico em lugar nenhum. Com `false`, o que o servidor mandar dele é esquecido aqui, na entrada, e as telas seguem como as de
 * quem nunca respondeu: nenhuma fileira, sugestão ou vantagem do plano parte dele. Assim, ligar de novo no servidor não muda o app
 * já publicado, que só muda com uma versão nova, vista pelas lojas. Mude junto com `DIAGNOSTICO_INDIVIDUAL`, do site
 * (frontend/src/app/compartilhado/nomes.ts), e com `diagnostico-individual`, do servidor (um teste confere).
 */
export const DIAGNOSTICO_NO_APP: boolean = false;

/** Quem está no app, com o que o app mostra do diagnóstico dela. */
export const pessoaDoApp = (p: Pessoa): Pessoa =>
  DIAGNOSTICO_NO_APP ? p : { ...p, faixa: null, faixaTitulo: null, dimensaoFraca: null, dimensaoFracaCodigo: null };

/** A jornada, com o que o app mostra do diagnóstico. */
export const jornadaDoApp = (j: JornadaDoServidor): JornadaDoServidor =>
  DIAGNOSTICO_NO_APP ? j : { ...j, diagnostico: null, medidas: [] };
