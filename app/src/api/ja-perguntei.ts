import { create } from 'zustand';

import { gravar, ler } from './armazenamento';

/** Os combinados de colegas sobre os quais eu já fui perguntar: o cartão "É hoje" não insiste. */
const CHAVE = 'mensagens.perguntei';
const GUARDADOS = 20;

export const useJaPerguntei = create<{ ids: readonly string[] }>(() => ({ ids: [] }));

void ler(CHAVE).then((texto) => {
  const antes = (texto ?? '').split(',').filter(Boolean);
  if (antes.length) useJaPerguntei.setState((e) => ({ ids: [...antes, ...e.ids] }));
});

export function jaPerguntei(id: string): void {
  const ids = [...useJaPerguntei.getState().ids.filter((x) => x !== id), id].slice(-GUARDADOS);
  useJaPerguntei.setState({ ids });
  void gravar(CHAVE, ids.join(',')).catch(() => undefined);
}
