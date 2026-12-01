import { Component, input } from '@angular/core';

import { MarcaEmpresaCabecalho } from '../compartilhado/marca-empresa';
import { MarcaEmpresa } from '../compartilhado/tema-marca';
import { MarcaApresentador } from './palco-api';

/** Topo das telas do palco no celular: a empresa à esquerda e quem conduz a palestra à direita. */
@Component({
  selector: 'app-cabecalho-palco',
  imports: [MarcaEmpresaCabecalho],
  host: { class: 'flex items-center justify-between gap-4 px-5 pt-5 sm:px-8 sm:pt-8' },
  template: `
    <app-marca-empresa class="min-w-0" [empresa]="empresa()" />
    @if (apresentador(); as a) {
      @if (a.logo; as logo) {
        <img
          class="block h-8 w-auto max-w-[132px] shrink-0 object-contain"
          [src]="logo.url"
          [attr.width]="logo.largura"
          [attr.height]="logo.altura"
          [alt]="a.nome ?? 'Quem conduz a palestra'"
        />
      } @else if (a.nome) {
        <span class="shrink-0 text-[13px] font-semibold text-abeto-2">{{ a.nome }}</span>
      }
    }
  `,
})
export class CabecalhoPalco {
  readonly empresa = input.required<MarcaEmpresa>();
  readonly apresentador = input<MarcaApresentador | null>(null);
}
