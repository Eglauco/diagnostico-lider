import { Pipe, PipeTransform } from '@angular/core';

import { nomeEmPartes } from '../catalogo';

/**
 * Quanto cada letra ocupa no tipo dos nomes (Bricolage Grotesque a 75% da largura, peso 800, maiúscula), em partes do corpo dela. As outras
 * ficam em até 0,53.
 */
const LARGURAS: Record<string, number> = {
  I: 0.26,
  J: 0.33,
  L: 0.39,
  F: 0.4,
  E: 0.42,
  Z: 0.43,
  T: 0.45,
  N: 0.58,
  M: 0.74,
  W: 0.78,
};
const DAS_OUTRAS = 0.53;

/** A largura da palavra mais comprida, em partes do corpo da letra: é ela que diz até que tamanho o nome cabe numa capa sem corte. */
export function maiorPalavra(nome: string): number {
  const semAcento = nome.normalize('NFD').replace(/\p{M}/gu, '').toLocaleUpperCase('pt-BR');
  const larguras = semAcento
    .split(/\s+/)
    .map((p) => [...p].reduce((soma, letra) => soma + (LARGURAS[letra] ?? DAS_OUTRAS), 0));
  return Math.max(1, ...larguras);
}

/** O nome que vai por cima de uma capa: sem o complemento dos nomes compridos, que não caberia ("Nome: complemento" vira "Nome"). */
@Pipe({ name: 'nomeDaCapa' })
export class NomeDaCapa implements PipeTransform {
  transform(nome: string): string {
    return nomeEmPartes(nome)[0];
  }
}
