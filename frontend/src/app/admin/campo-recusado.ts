import { HttpErrorResponse } from '@angular/common/http';

/**
 * Num 422, qual campo o servidor recusou (nulo: a falha não é de um campo). Ele manda { campos: { nome: mensagem } }, com o detail ao
 * lado; um { campo: nome } também vale. O texto sai de falhaDe(erro, padrao, campo).
 */
export function campoRecusado(erro: unknown): string | null {
  if (!(erro instanceof HttpErrorResponse) || erro.status !== 422) return null;
  const corpo = erro.error as { campo?: unknown; campos?: unknown } | null;
  if (corpo?.campos && typeof corpo.campos === 'object') {
    return Object.keys(corpo.campos)[0] ?? null;
  }
  return typeof corpo?.campo === 'string' ? corpo.campo : null;
}
