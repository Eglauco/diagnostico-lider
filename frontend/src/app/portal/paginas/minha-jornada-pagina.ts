import { Component, inject } from '@angular/core';

import { PortalFileira } from '../fileira/portal-fileira';
import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';

/** Minha jornada: o que a pessoa começou, guardou, gostou e já terminou. */
@Component({
  selector: 'app-minha-jornada-pagina',
  imports: [PortalFileira, Icone],
  template: `
    <div class="pl-fileiras">
      @if (estado.continuar().length) {
        <app-portal-fileira nome="Continuar assistindo" [itens]="estado.continuar()" variante="continuar" />
      } @else {
        <h2 class="pl-secao-titulo">Continuar assistindo</h2>
        <div class="pl-vazio">
          <span class="pl-vazio-icone"><app-icone nome="play" [tamanho]="28" /></span>
          Volte a assistir de onde você parou. As aulas que você começar aparecem aqui.
        </div>
      }

      <div id="minha-lista">
        @if (estado.minhaLista().length) {
          <app-portal-fileira nome="Minha lista" [itens]="estado.minhaLista()" />
        } @else {
          <h2 class="pl-secao-titulo">Minha lista</h2>
          <div class="pl-vazio">
            <span class="pl-vazio-icone"><app-icone nome="mais" [tamanho]="28" /></span>
            Guarde trilhas e palestras para ver depois: é só tocar no + de qualquer título.
          </div>
        }
      </div>

      @if (estado.gostei().length) {
        <app-portal-fileira nome="Títulos que você avaliou bem" [itens]="estado.gostei()" />
      }
      @if (estado.concluidos().length) {
        <app-portal-fileira nome="Assistir novamente" [itens]="estado.concluidos()" />
      }
    </div>
  `,
  styleUrl: './paginas.css',
})
export class MinhaJornadaPagina {
  protected readonly estado = inject(PortalEstado);
}
