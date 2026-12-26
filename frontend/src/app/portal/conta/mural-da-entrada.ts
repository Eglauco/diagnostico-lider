import { NgOptimizedImage } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, DOCUMENT, inject, signal } from '@angular/core';

import { telaQueCombina } from '../../compartilhado/util';
import { ImagemDoCatalogo, registrarImagens } from '../imagens';

/** As capas dos conteúdos publicados (na S3), que o portal entrega antes do login: só as imagens. */
interface CapasDaEntrada {
  capas: string[];
  imagens: ImagemDoCatalogo[];
}

/**
 * Cada fileira tem 11 capas (cobrem até uma tela de 3.400 px; com menos conteúdos, elas se repetem) e aparece duas
 * vezes: anda metade da largura e volta ao mesmo desenho, sem emenda. Sem conteúdo publicado, fica só o fundo escuro.
 */
function montarMural(capas: readonly string[]): { fotos: string[]; segundos: number }[] {
  if (!capas.length) return [];
  return Array.from({ length: 7 }, (_, f) => {
    const inicio = (f * 7) % capas.length;
    const roda = [...capas.slice(inicio), ...capas.slice(0, inicio)];
    const fileira = Array.from({ length: 11 }, (_, i) => roda[i % roda.length]);
    return { fotos: [...fileira, ...fileira], segundos: 120 + f * 17 };
  });
}

/**
 * O fundo das telas de entrada (entrar, criar o acesso, trocar a senha e o convite do mentor): as capas do portal
 * passando devagar, inclinadas, sob um véu escuro (no celular, uma faixa no alto). As duas primeiras capas das fileiras
 * do alto são as que aparecem primeiro: essas carregam antes.
 */
@Component({
  selector: 'app-mural-da-entrada',
  imports: [NgOptimizedImage],
  styleUrl: './acesso-mural.css',
  styles: `
    :host {
      display: contents;
    }
  `,
  template: `
    <div class="pa-mural" aria-hidden="true">
      <div class="pa-mural-giro">
        @for (fileira of mural(); track $index; let f = $index) {
          <div
            class="pa-mural-fileira"
            [class.pa-ao-contrario]="f % 2 === 1"
            [style.animation-duration.s]="fileira.segundos"
          >
            @for (foto of fileira.fotos; track $index) {
              <span class="pa-capa">
                <img
                  [ngSrc]="foto + '?ar=16:9'"
                  fill
                  sizes="(min-width: 740px) 19vw, 40vw"
                  alt=""
                  [priority]="f < 4 && $index < 2"
                />
              </span>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class MuralDaEntrada {
  /** No celular, a faixa do alto pede só cinco fileiras; no computador, o mural da tela toda, sete. */
  private readonly telaLarga = telaQueCombina('(min-width: 740px)');
  private readonly capas = signal<string[]>([]);
  private readonly inteiro = computed(() => montarMural(this.capas()));
  protected readonly mural = computed(() =>
    this.telaLarga() ? this.inteiro() : this.inteiro().slice(0, 5),
  );

  constructor() {
    const documento = inject(DOCUMENT);
    inject(HttpClient)
      .get<CapasDaEntrada>('/api/public/portal/capas')
      .subscribe({
        next: ({ capas, imagens }) => {
          registrarImagens(imagens, documento);
          this.capas.set(capas);
        },
        error: () => this.capas.set([]),
      });
    // O fundo escuro vale para a página toda (inclusive além da rolagem), como no portal.
    const raiz = documento.documentElement;
    raiz.classList.add('portal-escuro');
    inject(DestroyRef).onDestroy(() => raiz.classList.remove('portal-escuro'));
  }
}
