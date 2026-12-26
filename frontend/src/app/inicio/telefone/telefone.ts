import { Component } from '@angular/core';

/** Quantas lâminas formam a espessura do aparelho: visto de lado, ele é um corpo, não um cartão. */
const LAMINAS = 9;

/** Um telefone em CSS 3D. A tela é o que for posto dentro dele; quem usa gira o elemento. */
@Component({
  selector: 'app-telefone',
  styleUrl: './telefone.css',
  template: `
    <div class="corpo">
      @for (z of laminas; track z) {
        <span class="lamina" [style.--z]="z"></span>
      }
      <div class="frente">
        <div class="visor"><ng-content /></div>
        <span class="camera"></span>
        <span class="reflexo"></span>
      </div>
    </div>
  `,
})
export class Telefone {
  protected readonly laminas = Array.from({ length: LAMINAS }, (_, i) => i / (LAMINAS - 1));
}
