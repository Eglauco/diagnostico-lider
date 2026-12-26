import { HttpErrorResponse } from '@angular/common/http';

import { problemaDe } from '../../api/diagnostico-api';

/**
 * A mensagem de uma falha da API da Comunidade para a tela: a do servidor (o problem+json traz { mensagem, detail } e,
 * num 422, os `campos`; vale primeiro o do campo pedido), a de quem está sem internet ou a `padrao`, que diz o que
 * fazer. Com a `padrao` vazia, só volta o que o servidor explicou. Fica num arquivo à parte para o painel
 * (admin/comunidade) usar sem levar o estado do Portal do Líder junto.
 */
export function falhaDe(erro: unknown, padrao: string, campo?: string): string {
  if (erro instanceof HttpErrorResponse) {
    const corpo = erro.error as { mensagem?: unknown; detail?: unknown; campos?: unknown } | null;
    if (corpo && typeof corpo === 'object') {
      const campos = corpo.campos as Record<string, unknown> | null | undefined;
      const doCampo = campo && campos && typeof campos === 'object' ? campos[campo] : null;
      if (typeof doCampo === 'string' && doCampo) return doCampo;
      if (typeof corpo.mensagem === 'string' && corpo.mensagem) return corpo.mensagem;
      if (typeof corpo.detail === 'string' && corpo.detail) return corpo.detail;
    }
    if (erro.status === 0 && padrao) return problemaDe(erro).detail ?? padrao;
  }
  return padrao;
}

/** A mensagem de um campo num 422 (nula quando o servidor não falou daquele campo). */
export function falhaDoCampo(erro: unknown, campo: string): string | null {
  if (!(erro instanceof HttpErrorResponse)) return null;
  const corpo = erro.error as { campos?: unknown } | null;
  const campos = corpo && typeof corpo === 'object' ? corpo.campos : null;
  const doCampo =
    campos && typeof campos === 'object' ? (campos as Record<string, unknown>)[campo] : null;
  return typeof doCampo === 'string' && doCampo ? doCampo : null;
}

/** O status HTTP de uma falha (-1 quando não veio do servidor). */
export function situacaoDe(erro: unknown): number {
  return erro instanceof HttpErrorResponse ? erro.status : -1;
}
