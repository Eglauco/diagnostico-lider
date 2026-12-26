import { Component, computed, inject, input, linkedSignal } from '@angular/core';

import { ContasDeTeste } from '../acesso/contas-de-teste';
import { iniciais } from '../acesso/sessao';
import type { SituacaoDeQuemAtende } from './dados-do-suporte';

/** O rosto de alguém no Suporte: a foto ou as iniciais e, para a equipe, o ponto de quem está atendendo. */
@Component({
  selector: 'app-rosto',
  host: { '[style.--lado.px]': 'lado()', '[class.da-equipe]': 'equipe()' },
  styles: `
    :host {
      position: relative;
      display: inline-grid;
      width: var(--lado);
      height: var(--lado);
      flex: none;
      place-items: center;
    }
    img,
    .sigla {
      width: 100%;
      height: 100%;
      border-radius: 50%;
    }
    img {
      background: var(--color-nevoa);
      object-fit: cover;
    }
    .sigla {
      display: grid;
      place-items: center;
      background: #dbe6e1;
      color: var(--color-abeto);
      font-size: calc(var(--lado) * 0.36);
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    :host(.da-equipe) .sigla {
      background: var(--color-abeto);
      color: #fff;
    }
    .ponto {
      position: absolute;
      right: -1px;
      bottom: -1px;
      width: max(11px, calc(var(--lado) * 0.3));
      height: max(11px, calc(var(--lado) * 0.3));
      border: 2.5px solid #fff;
      border-radius: 50%;
      background: var(--color-abeto-3);
    }
    .disponivel,
    .na-tela {
      background: var(--color-ascensao);
    }
    /* Não só a cor: quem está em pausa tem o ponto vazado, com a meia-lua. */
    .pausa {
      background: linear-gradient(90deg, var(--color-plato) 50%, #f3d9a8 50%);
    }
    .fora {
      background: #fff;
      box-shadow: inset 0 0 0 2px var(--color-abeto-3);
    }
  `,
  template: `
    @if (!semFoto() && endereco(); as src) {
      <img
        [src]="src"
        alt=""
        [width]="lado()"
        [height]="lado()"
        decoding="async"
        (error)="semFoto.set(true)"
      />
    } @else {
      <span class="sigla" aria-hidden="true">{{ sigla() }}</span>
    }
    @if (situacao(); as s) {
      <span class="ponto" [class]="s" aria-hidden="true"></span>
    }
  `,
})
export class Rosto {
  private readonly contas = inject(ContasDeTeste);

  readonly nome = input.required<string>();
  readonly foto = input<string | null>(null);
  readonly lado = input(40);
  readonly equipe = input(false);
  /** O ponto no canto: a situação de quem atende, ou que o líder está com a tela aberta. */
  readonly situacao = input<SituacaoDeQuemAtende | 'na-tela' | null>(null);

  /** A foto não carregou (trocada ou apagada): ficam as iniciais. */
  protected readonly semFoto = linkedSignal({ source: this.foto, computation: () => false });
  protected readonly endereco = computed(() => this.contas.endereco(this.foto() ?? ''));
  protected readonly sigla = computed(() => iniciais(this.nome()));
}
