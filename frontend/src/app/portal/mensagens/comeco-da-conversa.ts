import { Component, computed, inject, input } from '@angular/core';

import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { PontoPreso } from '../comunidade/ponto-preso';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone, type NomeDoIcone } from '../icone';
import { desdeQuando, oQueTemEmComum } from './em-comum';
import { MensagensDoPortal } from './mensagens-do-portal';
import type { Conversa } from './tipos-das-mensagens';

/** O alto da conversa, antes da primeira mensagem: com quem é e o que vocês têm em comum. */
@Component({
  selector: 'app-comeco-da-conversa',
  imports: [AvatarDaComunidade, PontoPreso, SeloDoMentor, Icone],
  template: `
    @if (conversa().pessoa; as p) {
      <app-avatar-da-comunidade
        [nome]="p.nome"
        [cor]="p.cor"
        [foto]="p.foto"
        [foco]="p.foco"
        [tamanho]="72"
      />
      <b>{{ p.nome }}</b>
      @if (p.mentor) {
        <app-selo-do-mentor />
      }
      @if (p.linha) {
        <span class="linha">{{ p.linha | pontoPreso }}</span>
      }
      @if (fatos().length) {
        <ul>
          @for (f of fatos(); track f.texto) {
            <li>
              <app-icone [nome]="f.icone" [tamanho]="18" [espessura]="1.7" /><span>{{
                f.texto
              }}</span>
            </li>
          }
        </ul>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: 4px;
      max-width: 100%;
    }
    b {
      margin-top: 8px;
      overflow-wrap: anywhere;
      color: #fff;
      font: 700 20px/1.25 var(--pl-fonte-titulo);
      letter-spacing: -0.01em;
      text-wrap: balance;
    }
    .linha {
      max-width: 26em;
      color: rgba(255, 255, 255, 0.76);
      font-size: 15px;
      line-height: 1.4;
      text-wrap: balance;
    }
    ul {
      display: grid;
      gap: 8px;
      max-width: 340px;
      margin: 12px 0 4px;
      padding: 13px 16px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.045);
      list-style: none;
      text-align: left;
    }
    li {
      display: flex;
      gap: 10px;
      color: rgba(255, 255, 255, 0.82);
      font-size: 14px;
      line-height: 1.4;
      text-wrap: pretty;
    }
    app-icone {
      flex: none;
      margin-top: 1px;
      color: rgba(255, 255, 255, 0.6);
    }
  `,
})
export class ComecoDaConversa {
  readonly conversa = input.required<Conversa>();

  private readonly mensagens = inject(MensagensDoPortal);
  protected readonly fatos = computed<{ icone: NomeDoIcone; texto: string }[]>(() => {
    const c = this.conversa();
    const desde = desdeQuando(c, this.mensagens.agora());
    return [
      ...oQueTemEmComum(c.emComum),
      ...(desde ? [{ icone: 'calendario' as const, texto: `Na comunidade ${desde}` }] : []),
    ];
  });
}
