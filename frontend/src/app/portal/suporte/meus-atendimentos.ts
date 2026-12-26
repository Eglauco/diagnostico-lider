import { afterRenderEffect, Component, ElementRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { IconeDoAssunto } from '../../compartilhado/assuntos-do-suporte';
import { Icone } from '../icone';
import { quandoNaLista } from '../mensagens/regras-das-mensagens';
import { DesenhoDoAssunto } from './icone-do-assunto';
import { CAMINHO, SuporteDoPortal } from './suporte-do-portal';
import type { Resumo } from './tipos-do-suporte';

/** "Meus atendimentos": o aberto em cima e os que já encerraram, com o protocolo. */
@Component({
  selector: 'app-meus-atendimentos',
  imports: [RouterLink, Icone, DesenhoDoAssunto],
  template: `
    @if (suporte.lista(); as lista) {
      <ul>
        @for (r of lista; track r.id) {
          <li>
            <a
              [routerLink]="[caminho, r.id]"
              [class.aqui]="aberto() === r.id"
              [attr.aria-current]="aberto() === r.id ? 'page' : null"
            >
              <span class="icone"><app-icone-do-assunto [icone]="icone(r)" [tamanho]="21" /></span>
              <span class="linha">
                <b>{{ r.assunto ?? 'Atendimento' }}</b>
                <span class="quando">{{ quando(r) }}</span>
              </span>
              <span class="comeco">{{ r.comeco }}</span>
              <span class="linha" [class.cabe]="!r.novas">
                <span class="situacao" [class.viva]="r.situacao !== 'encerrado'">{{
                  situacao(r)
                }}</span>
                @if (r.novas) {
                  <span class="m-numero">
                    {{ r.novas }}
                    <span class="sr-only">{{ r.novas === 1 ? 'nova' : 'novas' }}</span>
                  </span>
                } @else {
                  <span class="protocolo">{{ r.protocolo }}</span>
                }
              </span>
            </a>
          </li>
        }
      </ul>
      @if (!lista.length) {
        <p class="vazio">
          Os seus atendimentos aparecem aqui, com tudo o que foi conversado e o protocolo de cada
          um.
        </p>
      }
      @if (falha(); as f) {
        <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
      }
      @if (suporte.temMais()) {
        <button type="button" class="m-texto mais" [disabled]="lendo()" (click)="mais()">
          @if (lendo()) {
            <span class="m-girando" aria-hidden="true"></span>
          }
          Ver os mais antigos
        </button>
      }
    } @else if (suporte.erroDaLista(); as erro) {
      <p class="vazio" role="alert">{{ erro }}</p>
      <button type="button" class="m-texto mais" (click)="suporte.lerLista()">
        Tentar de novo
      </button>
    } @else {
      <div class="esboco" aria-hidden="true"><i></i><i></i></div>
    }
  `,
  styleUrls: ['../mensagens/mensagens-base.css'],
  styles: `
    :host {
      display: block;
    }
    ul {
      display: grid;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    a {
      display: grid;
      grid-template-columns: 42px minmax(0, 1fr);
      gap: 3px 14px;
      padding: 12px 14px;
      border-radius: 14px;
      color: rgba(255, 255, 255, 0.66);
      font-size: 14px;
      line-height: 1.4;
      text-decoration: none;
    }
    a:hover {
      background: rgba(255, 255, 255, 0.05);
    }
    a.aqui {
      background: rgba(255, 255, 255, 0.09);
    }
    a:focus-visible {
      outline-offset: -2px;
    }
    .icone {
      grid-row: 1 / span 3;
      align-self: center;
      display: grid;
      place-items: center;
      height: 42px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.07);
      color: #8fe9b2;
    }
    .linha {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    /* Sem lugar ao lado da situação, o protocolo sai: ele está no alto da conversa. */
    .cabe {
      flex-wrap: wrap;
      align-content: flex-start;
      height: 1.4em;
      overflow: hidden;
    }
    b {
      overflow: hidden;
      color: #fff;
      font-size: 15.5px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .comeco {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .quando,
    .protocolo {
      flex: none;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
    }
    .situacao {
      min-width: 0;
      overflow: hidden;
      font-size: 13px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .viva {
      color: #7fe3a7;
      font-weight: 600;
    }
    .vazio {
      margin: 0;
      padding: 10px 14px;
      color: rgba(255, 255, 255, 0.62);
      font-size: 14.5px;
      line-height: 1.5;
      text-wrap: pretty;
    }
    .mais {
      margin-left: 4px;
    }
    .esboco {
      display: grid;
      gap: 10px;
      padding: 6px 14px;
    }
    .esboco i {
      height: 64px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.05);
    }
  `,
})
export class MeusAtendimentos {
  protected readonly suporte = inject(SuporteDoPortal);
  protected readonly caminho = CAMINHO;

  /** O que está na tela ao lado. */
  readonly aberto = input<number | null>(null);

  protected readonly lendo = signal(false);
  protected readonly falha = signal<string | null>(null);

  constructor() {
    const no = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let mostrado: number | null = null;
    // Um atendimento novo entra no alto: quem rolou a lista para baixo também o vê.
    afterRenderEffect(() => {
      const id = this.aberto();
      if (id === mostrado || !this.suporte.lista()?.some((r) => r.id === id)) return;
      mostrado = id;
      no.querySelector('.aqui')?.scrollIntoView({ block: 'nearest' });
    });
  }

  /** O desenho do assunto. Um que saiu da lista (ou mudou de nome) fica com o de "Outro". */
  protected icone(r: Resumo): IconeDoAssunto {
    const assuntos = this.suporte.inicio()?.assuntos ?? [];
    return assuntos.find((x) => x.nome === r.assunto)?.icone ?? 'outro';
  }

  protected quando(r: Resumo): string {
    return quandoNaLista(r.ultima, this.suporte.agora());
  }

  protected situacao(r: Resumo): string {
    if (r.situacao === 'encerrado') return r.fimPorExtenso ?? 'Encerrado';
    return r.situacao === 'fila' ? 'Na fila' : 'Em atendimento';
  }

  protected async mais(): Promise<void> {
    this.lendo.set(true);
    this.falha.set(await this.suporte.lerMaisDaLista());
    this.lendo.set(false);
  }
}
