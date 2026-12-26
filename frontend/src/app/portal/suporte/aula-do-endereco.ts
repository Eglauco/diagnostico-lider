import type { ParamMap } from '@angular/router';

import { aulasDe, qualAula, umVideoSo } from '../catalogo';
import type { CatalogoDoPortal } from '../catalogo-do-portal';
import { tempoDoVideo } from '../mensagens/regras-das-mensagens';

export interface AulaDoEndereco {
  conteudo: string;
  aula: string | null;
  segundos: number | null;
  /** "Destrave a sua carreira, aula 3, em 2:14". */
  texto: string;
}

/** O endereço do Suporte para falar de uma aula: quem chega por ele não precisa explicar qual é. */
export const queryDaAula = (conteudo: string, aula: string | null, segundos: number) => ({
  sobre: 'video',
  conteudo,
  aula,
  em: Math.floor(segundos) || null,
});

/** O que veio nele (nulo: nenhuma aula, ou ela saiu do portal). */
export function aulaDoEndereco(veio: ParamMap, catalogo: CatalogoDoPortal): AulaDoEndereco | null {
  const t = catalogo.titulo(veio.get('conteudo'));
  if (!t) return null;
  const aula = aulasDe(t).find((a) => a.id === veio.get('aula'));
  const em = Math.floor(Number(veio.get('em')));
  const segundos = aula && em > 0 ? em : null;
  return {
    conteudo: t.id,
    aula: aula?.id ?? null,
    segundos,
    texto:
      t.nome +
      (aula && !umVideoSo(t) ? `, ${qualAula(t, aula)}` : '') +
      (segundos ? `, em ${tempoDoVideo(segundos)}` : ''),
  };
}

/** O que vem depois do nome do conteúdo: ", módulo 1, aula 3, em 2:14: ". */
const RESTO = /^(, (módulo\s\d+, )?aula\s\d+)?(, em [\d:]*\d)?: ?/;

/** O texto com esta aula na frente. A de um pedido anterior sai: quem volta ao vídeo e pede de novo fala do ponto novo. */
export function comAAula(aula: AulaDoEndereco, texto: string, catalogo: CatalogoDoPortal): string {
  // O nome de um conteúdo pode começar com o de outro: vale o mais comprido.
  const [outra] = catalogo
    .titulos()
    .filter((t) => texto.startsWith(t.nome))
    .sort((x, y) => y.nome.length - x.nome.length);
  const resto = outra ? texto.slice(outra.nome.length) : '';
  return `${aula.texto}: ${RESTO.test(resto) ? resto.replace(RESTO, '') : texto}`;
}
