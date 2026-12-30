import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { aulasDe, fotoDaAula, qualAula, Titulo, umVideoSo } from '../catalogo';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PortalEstado } from '../portal-estado';

const continuarNa = (qual: string) =>
  `Continuar ${qual.startsWith('módulo') ? 'no' : 'na'} ${qual}`;

/** A aula em que a pessoa parou, a um toque: na espera ela vira tempo de estudo, e no fim, a volta para o que importa. */
@Component({
  selector: 'app-sua-aula',
  imports: [Icone, NgOptimizedImage, FocoDaFoto, RouterLink],
  template: `
    @if (aula(); as a) {
      <a [routerLink]="['/portal-lider/assistir', a.id]">
        <span class="foto">
          @if (a.foto) {
            <img
              [ngSrc]="a.foto"
              [focoDe]="a.foto"
              fill
              ngSrcset="240w, 480w"
              sizes="112px"
              alt=""
            />
          }
          <span class="play"><app-icone nome="play" [tamanho]="15" /></span>
        </span>
        <span class="nomes">
          <span>{{ rotulo() }}</span>
          <b>{{ a.nome }}</b>
          @if (a.onde) {
            <span>{{ a.onde }}</span>
          }
        </span>
      </a>
    }
  `,
  styles: `
    a {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 8px;
      border-radius: 16px;
      background: rgba(255, 255, 255, 0.05);
      color: #fff;
      text-decoration: none;
      transition: background-color 150ms;
    }
    a:hover {
      background: rgba(255, 255, 255, 0.09);
    }
    a:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .foto {
      position: relative;
      flex: none;
      width: 112px;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 10px;
      background: #0c2b26;
    }
    img {
      object-fit: cover;
    }
    .play {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      margin: auto;
      padding-left: 1px;
      border-radius: 50%;
      background: #fff;
      color: #0b0b0c;
    }
    .nomes {
      display: grid;
      gap: 1px;
      min-width: 0;
      color: rgba(255, 255, 255, 0.66);
      font-size: 13px;
      line-height: 1.35;
    }
    b {
      display: -webkit-box;
      overflow: hidden;
      color: #fff;
      font-size: 15px;
      font-weight: 600;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
  `,
})
export class SuaAula {
  private readonly portal = inject(PortalEstado);

  readonly rotulo = input.required<string>();

  private readonly ondeParou = (t: Titulo) => {
    const p = this.portal.progressoDe(t.id);
    return aulasDe(t).find((a) => a.id === p?.aula) ?? aulasDe(t)[0];
  };

  /** O primeiro que ela pode continuar agora: um do plano pago, para quem deixou de assinar, está fechado. */
  protected readonly aula = computed(() => {
    const t = this.portal.continuar().find((c) => !c.bloqueado);
    if (!t) return null;
    const aula = this.ondeParou(t);
    return {
      id: t.id,
      nome: t.nome,
      foto: aula ? fotoDaAula(t, aula) : t.foto,
      onde: aula && !umVideoSo(t) ? continuarNa(qualAula(t, aula)) : null,
    };
  });
}
