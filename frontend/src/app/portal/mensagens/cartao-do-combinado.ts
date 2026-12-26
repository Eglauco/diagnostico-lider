import { Component, computed, inject, input } from '@angular/core';

import { Icone } from '../icone';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import {
  diaDoCombinado,
  diasAte,
  feitoQuando,
  posicaoDoCombinado,
  quandoFoi,
} from './regras-das-mensagens';
import { Subida } from './subida';
import type { Combinado } from './tipos-das-mensagens';

/**
 * Um combinado na conversa: o que a pessoa vai praticar, a curva que sobe até o dia marcado e o que dá para fazer agora.
 * No seu, contar como foi (ou remarcar); no do outro, dizer que está junto.
 */
@Component({
  selector: 'app-cartao-do-combinado',
  imports: [Icone, Subida],
  template: `
    <p class="etiqueta">
      <app-icone nome="combinado" [tamanho]="18" [espessura]="1.9" />
      {{ combinado().meu ? 'Seu combinado' : 'Combinado de ' + mesa.nomeNoMeio() }}
    </p>
    <p class="texto">{{ combinado().texto }}</p>
    @if (combinado().trecho; as t) {
      @if (t.nome || t.conteudoNome) {
        <p class="aula">
          Da {{ t.aula ? 'aula' : 'página de' }} <b>{{ t.nome ?? t.conteudoNome }}</b>
        </p>
      }
    }
    <app-subida [ate]="ate()" [altura]="66" [apagada]="desfeito()" />
    <div class="pe">
      <span>{{ comecou() === fim() ? '' : comecou() }}</span>
      <span>{{ fim() }}</span>
    </div>
    @switch (combinado().situacao) {
      @case ('feito') {
        <p class="estado bom"><app-icone nome="ok" [tamanho]="18" /> {{ feito() }}</p>
      }
      @case ('desfeito') {
        <p class="estado">Combinado desfeito</p>
      }
      @default {
        @if (combinado().meu) {
          <button
            type="button"
            class="botao"
            [class.claro]="chegou() && combinado().situacao === 'aberto'"
            (click)="mesa.janela.set({ qual: 'como-foi', combinado: combinado() })"
          >
            Contar como foi
          </button>
          @if (combinado().junto) {
            <p class="junto">
              <app-icone nome="ok" [tamanho]="16" /> {{ mesa.nome() }} está nessa com você
            </p>
          }
        } @else if (combinado().situacao === 'ainda-nao') {
          <p class="estado">Ainda não deu</p>
        } @else {
          <button
            type="button"
            class="botao"
            [class.verde]="combinado().junto"
            [attr.aria-pressed]="combinado().junto"
            [disabled]="!mesa.podeEscrever()"
            (click)="mesa.estouJunto(combinado(), !combinado().junto)"
          >
            @if (combinado().junto) {
              <app-icone nome="ok" [tamanho]="18" /> Você está junto
            } @else {
              Estou junto
            }
          </button>
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 16px;
    }
    p {
      margin: 0;
    }
    .etiqueta {
      display: flex;
      align-items: center;
      gap: 7px;
      color: #7fe3a7;
      font: 700 12px/1.3 var(--pl-fonte);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .texto {
      margin: 7px 0 0;
      font: 700 20px/1.25 var(--pl-fonte-titulo);
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    .aula {
      margin-top: 6px;
      color: rgba(255, 255, 255, 0.66);
      font-size: 14px;
      line-height: 1.4;
    }
    .aula b {
      color: rgba(255, 255, 255, 0.86);
      font-weight: 600;
    }
    app-subida {
      margin: 8px 0 2px;
    }
    .pe {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
      color: rgba(255, 255, 255, 0.66);
      font: 500 13.5px/1.3 var(--pl-fonte);
    }
    .pe span:last-child {
      color: rgba(255, 255, 255, 0.86);
      font-weight: 600;
      text-align: right;
    }
    .botao {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 100%;
      min-height: 44px;
      padding: 0 18px;
      border: 0;
      border-radius: 999px;
      background: rgba(128, 130, 138, 0.32);
      color: #fff;
      font: 600 15px/1.2 var(--pl-fonte);
      cursor: pointer;
      transition: background-color 150ms;
    }
    .botao:hover {
      background: rgba(128, 130, 138, 0.46);
    }
    .botao:disabled {
      opacity: 0.55;
      cursor: default;
    }
    .botao:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .claro {
      background: #fff;
      color: #0b0b0c;
    }
    .claro:hover {
      background: rgba(255, 255, 255, 0.86);
    }
    .verde {
      color: #7fe3a7;
    }
    .estado,
    .junto {
      display: flex;
      align-items: center;
      gap: 7px;
      color: rgba(255, 255, 255, 0.72);
      font-size: 14.5px;
      font-weight: 600;
      line-height: 1.4;
    }
    .junto {
      justify-content: center;
      margin-top: 10px;
      color: #7fe3a7;
      font-size: 14px;
    }
    .bom {
      color: #7fe3a7;
    }
    @media (max-width: 839px), (pointer: coarse) {
      .botao {
        min-height: 48px;
      }
    }
  `,
})
export class CartaoDoCombinado {
  readonly combinado = input.required<Combinado>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly agora = inject(MensagensDoPortal).agora;

  protected readonly ate = computed(() => posicaoDoCombinado(this.combinado(), this.agora()));
  protected readonly desfeito = computed(() => this.combinado().situacao === 'desfeito');
  protected readonly chegou = computed(() => diasAte(this.combinado().dia, this.agora()) <= 0);
  /** O começo da curva: o dia em que combinou ("hoje", "ontem" ou "18 de dez."). */
  protected readonly comecou = computed(() => quandoFoi(this.combinado().criadoEm, this.agora()));
  protected readonly fim = computed(() => {
    const c = this.combinado();
    const dia = diaDoCombinado(c.dia, this.agora());
    return c.situacao === 'aberto' && c.remarcado ? `remarcado: ${dia}` : dia;
  });
  protected readonly feito = computed(() =>
    feitoQuando(this.combinado().respondidoEm, this.agora()),
  );
}
