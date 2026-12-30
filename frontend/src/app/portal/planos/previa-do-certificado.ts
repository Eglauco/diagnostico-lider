import { Component, inject, input } from '@angular/core';

import { CAMINHO_DA_CURVA, PONTO_DA_CURVA } from '../../certificado/certificado-publico';
import { MarcaDaLideranca } from '../../compartilhado/marca-da-lideranca';
import { ContaPortal } from '../conta/conta-portal';

/**
 * Os certificados que esperam a pessoa, já com o nome dela: o mesmo papel da folha de verdade (certificado/folha-do-certificado.ts), só o
 * alto, com os outros atrás. É um desenho: não tem código, nem data, nem o "certificamos".
 */
@Component({
  selector: 'app-previa-do-certificado',
  imports: [MarcaDaLideranca],
  template: `
    <span class="papel atras b"></span>
    <span class="papel atras a"></span>
    <div class="papel">
      <span class="topo"
        ><app-marca-da-lideranca [altura]="24" [nome]="null" /><span>Certificado</span></span
      >
      <b>{{ conta.pessoa()?.nome }}</b>
      <span class="curva"
        ><svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
          <path [attr.d]="caminho" /></svg
        ><i [style.left.%]="ponto.x" [style.top.%]="ponto.y"></i
      ></span>
      <span class="conteudo">{{ conteudo() }}</span>
    </div>
  `,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      position: relative;
      display: block;
    }
    .papel {
      position: absolute;
      top: 34px;
      right: 8%;
      left: 8%;
      height: 220px;
      box-sizing: border-box;
      padding: 16px 20px 0 26px;
      border-radius: 10px;
      background: #fff;
      box-shadow:
        inset 6px 0 0 var(--color-abeto),
        0 18px 40px rgba(0, 0, 0, 0.5);
      color: var(--color-abeto);
      --marca-luz: #c37022;
      transform: rotate(-1.6deg);
    }
    .atras {
      background: #dfe6e2;
    }
    .a {
      top: 22px;
      transform: rotate(3deg);
    }
    .b {
      top: 16px;
      background: #c3cec8;
      transform: rotate(7deg);
    }
    .topo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.26em;
      text-transform: uppercase;
    }
    b {
      display: block;
      margin-top: 12px;
      overflow: hidden;
      font-family: var(--pl-fonte-titulo);
      font-size: clamp(26px, 7.4vw, 34px);
      font-stretch: 76%;
      font-weight: 800;
      line-height: 1.12;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .curva {
      position: relative;
      display: block;
      height: 26px;
      margin: 2px 0 6px -20px;
    }
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    path {
      fill: none;
      stroke: var(--color-ascensao);
      stroke-width: 3.5px;
      stroke-linecap: round;
      vector-effect: non-scaling-stroke;
    }
    i {
      position: absolute;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--color-ascensao);
      transform: translate(-50%, -50%);
    }
    .conteudo {
      display: block;
      overflow: hidden;
      font-family: var(--pl-fonte-titulo);
      font-size: 20px;
      font-stretch: 76%;
      font-weight: 300;
      line-height: 1.2;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class PreviaDoCertificado {
  /** O nome do conteúdo da folha da frente. */
  readonly conteudo = input.required<string>();
  protected readonly conta = inject(ContaPortal);
  protected readonly caminho = CAMINHO_DA_CURVA;
  protected readonly ponto = PONTO_DA_CURVA;
}
