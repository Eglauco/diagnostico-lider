import { Component, computed, input } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { noMeioDaFrase } from '../catalogo';
import { Icone, type NomeDoIcone } from '../icone';
import type { Conversa, EmComum } from './tipos-das-mensagens';

const DO_MOMENTO: Record<string, string> = {
  primeira: 'Vocês dois estão na primeira liderança',
  lideres: 'Vocês dois lideram outros líderes',
  gerencia: 'Vocês dois estão na gerência',
  transicao: 'Vocês dois estão em transição',
};

const juntar = (nomes: string[]) =>
  nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];

/** O que os dois mostram no perfil e têm em comum, em frases (a mais útil para puxar assunto primeiro). */
export function oQueTemEmComum(e: EmComum | null): { icone: NomeDoIcone; texto: string }[] {
  if (!e) return [];
  const itens: { icone: NomeDoIcone; texto: string }[] = [];
  if (e.temas.length)
    itens.push({
      icone: 'pessoas',
      texto: `Vocês dois topam ajudar com ${juntar(e.temas.slice(0, 3).map(noMeioDaFrase))}`,
    });
  if (e.conteudos.length)
    itens.push({
      icone: 'selo',
      texto: `Vocês dois têm o certificado de ${juntar(e.conteudos.slice(0, 2).map((c) => c.nome))}`,
    });
  const momento = e.momento ? DO_MOMENTO[e.momento] : undefined;
  if (momento) itens.push({ icone: 'curva', texto: momento });
  if (e.conversaramNoMural)
    itens.push({ icone: 'conversa', texto: 'Vocês já conversaram no mural' });
  return itens;
}

/** "desde outubro, com 6 respostas que ajudaram outros líderes". */
export function desdeQuando(
  c: Pick<Conversa, 'naComunidadeDesde' | 'ajudou'>,
  agora: number,
): string | null {
  if (!c.naComunidadeDesde) return null;
  const d = new Date(c.naComunidadeDesde);
  const deste = d.getFullYear() === new Date(agora).getFullYear();
  const desde = `desde ${d.toLocaleDateString('pt-BR', { month: 'long', ...(deste ? {} : { year: 'numeric' }) })}`;
  if (!c.ajudou) return desde;
  return `${desde}, com ${numero(c.ajudou)} ${c.ajudou === 1 ? 'resposta que ajudou' : 'respostas que ajudaram'} outros líderes`;
}

/** O que os dois têm em comum, em poucas linhas: um bom jeito de começar. Vazio, não ocupa lugar. */
@Component({
  selector: 'app-em-comum',
  imports: [Icone],
  template: `
    @if (itens().length) {
      <h2>O que vocês têm em comum</h2>
      <ul>
        @for (i of itens(); track i.texto) {
          <li>
            <app-icone [nome]="i.icone" [tamanho]="21" [espessura]="1.7" /><span>{{
              i.texto
            }}</span>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    h2 {
      margin: 0 0 6px;
      font: 700 15px/1.35 var(--pl-fonte);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      gap: 12px;
      padding: 7px 0;
      color: rgba(255, 255, 255, 0.86);
      font-size: 14.5px;
      line-height: 1.42;
      text-wrap: pretty;
    }
    app-icone {
      flex: none;
      color: rgba(255, 255, 255, 0.62);
    }
  `,
})
export class EmComumDosDois {
  readonly conversa = input.required<Conversa>();
  protected readonly itens = computed(() => oQueTemEmComum(this.conversa().emComum));
}
