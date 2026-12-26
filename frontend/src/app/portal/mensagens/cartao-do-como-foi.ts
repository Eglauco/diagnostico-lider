import { Component, computed, inject, input } from '@angular/core';

import { Icone } from '../icone';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { diaDoCombinado } from './regras-das-mensagens';
import { Subida } from './subida';
import type { Combinado, ComoFoi } from './tipos-das-mensagens';

/**
 * "Como foi?": o que a pessoa contou do combinado, na hora em que contou. Feito, a curva chega inteira ao alto (e se
 * desenha uma vez, quando aparece). "Ainda não" e "Remarcado" aparecem com o mesmo peso, sem cobrança.
 */
@Component({
  selector: 'app-cartao-do-como-foi',
  imports: [Icone, Subida],
  template: `
    <p class="etiqueta" [class.feito]="como().como === 'feito'">
      <app-icone [nome]="icone()" [tamanho]="18" [espessura]="1.9" />
      {{ titulo() }}
    </p>
    @if (combinado(); as c) {
      <p class="texto" [class.leve]="leve()">{{ c.texto }}</p>
    }
    @if (como().como === 'feito') {
      <app-subida [ate]="1" [altura]="66" [animar]="novo()" />
    }
    @if (como().como === 'remarcado' && como().dia) {
      <p class="dia">Agora para {{ dia() }}</p>
    }
    @if (como().aconteceu || como().diferente) {
      <div class="contou">
        @if (como().aconteceu; as a) {
          <p class="pergunta">
            {{ como().como === 'ainda-nao' ? 'O que atrapalhou' : 'O que aconteceu' }}
          </p>
          <p class="resposta">{{ a }}</p>
        }
        @if (como().diferente; as d) {
          <p class="pergunta">
            {{ minha() ? 'O que eu faria diferente' : 'O que faria diferente' }}
          </p>
          <p class="resposta">{{ d }}</p>
        }
      </div>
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
      color: rgba(255, 255, 255, 0.7);
      font: 700 12px/1.3 var(--pl-fonte);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .feito {
      color: #7fe3a7;
    }
    .texto {
      margin-top: 7px;
      font: 700 20px/1.25 var(--pl-fonte-titulo);
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    /* O título grande já está no cartão do combinado, logo acima: aqui, a novidade é o dia. */
    .leve {
      color: rgba(255, 255, 255, 0.72);
      font: 500 15px/1.4 var(--pl-fonte);
      letter-spacing: 0;
    }
    app-subida {
      margin-top: 8px;
    }
    .dia {
      margin-top: 6px;
      font: 700 19px/1.3 var(--pl-fonte-titulo);
      letter-spacing: -0.01em;
    }
    .contou {
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.12);
    }
    .pergunta {
      color: rgba(255, 255, 255, 0.62);
      font-size: 13.5px;
      font-weight: 600;
    }
    .resposta {
      margin-top: 2px;
      font-size: 16px;
      line-height: 1.45;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
    .resposta + .pergunta {
      margin-top: 12px;
    }
  `,
})
export class CartaoDoComoFoi {
  readonly como = input.required<ComoFoi>();
  readonly combinado = input<Combinado | null>(null);
  readonly minha = input(false);
  /** Acabou de chegar: a curva se desenha. */
  readonly novo = input(false);

  private readonly mesa = inject(MesaDaConversa);
  private readonly agora = inject(MensagensDoPortal).agora;

  protected readonly titulo = computed(() => {
    const quem = this.minha() ? 'Você' : this.mesa.nome();
    switch (this.como().como) {
      case 'feito':
        return `${quem} fez`;
      case 'ainda-nao':
        return 'Ainda não deu';
      case 'remarcado':
        return `${quem} remarcou`;
      default:
        return `${quem} desfez o combinado`;
    }
  });
  protected readonly leve = computed(() => ['remarcado', 'desfeito'].includes(this.como().como));
  protected readonly icone = computed(() => {
    switch (this.como().como) {
      case 'feito':
        return 'ok' as const;
      case 'ainda-nao':
        return 'relogio' as const;
      case 'remarcado':
        return 'calendario' as const;
      default:
        return 'fechar' as const;
    }
  });
  protected readonly dia = computed(() => {
    const d = this.como().dia;
    return d ? diaDoCombinado(d, this.agora()) : '';
  });
}
