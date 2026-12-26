import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { aulasDe, formatarMinutos, fotoDaAula, qualAula, umVideoSo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { deOndeEATrecho, tempoDoVideo } from './regras-das-mensagens';
import type { Trecho } from './tipos-das-mensagens';

/**
 * Uma aula (ou um conteúdo) mandada na conversa: a imagem, o nome e o minuto. Tocar abre o player já no trecho. Deitada
 * quando há largura; em pé no celular.
 */
@Component({
  selector: 'app-cartao-do-trecho',
  imports: [RouterLink, NgOptimizedImage, FocoDaFoto, Icone],
  template: `
    @if (trecho().conteudoNome === null) {
      <p class="fora">
        <app-icone nome="info" [tamanho]="18" [espessura]="1.8" /> Este conteúdo saiu do portal.
      </p>
    } @else {
      <a
        [routerLink]="para().rota"
        [queryParams]="para().query"
        [queryParamsHandling]="trecho().aula ? null : 'merge'"
        [attr.aria-label]="rotulo()"
        draggable="false"
      >
        <span class="foto">
          @if (foto(); as f) {
            <img
              [ngSrc]="f"
              [focoDe]="f"
              fill
              ngSrcset="480w, 960w"
              sizes="300px"
              alt=""
              draggable="false"
            />
          }
          <span class="play"><app-icone nome="play" [tamanho]="20" /></span>
        </span>
        <span class="texto">
          <b>{{ trecho().nome ?? trecho().conteudoNome }}</b>
          <span>{{ deOnde() }}</span>
          @if (tempo(); as t) {
            <span class="minuto">a partir de {{ t }}</span>
          }
        </span>
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    a {
      display: grid;
      color: #fff;
      text-decoration: none;
    }
    a:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -3px;
      border-radius: inherit;
    }
    .foto {
      position: relative;
      display: block;
      aspect-ratio: 16 / 9;
      overflow: hidden;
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
      width: 48px;
      height: 48px;
      margin: auto;
      padding-left: 2px;
      border-radius: 50%;
      background: #fff;
      color: #0b0b0c;
      transition: transform 160ms;
    }
    a:hover .play {
      transform: scale(1.08);
    }
    .texto {
      display: block;
      padding: 13px 16px 14px;
    }
    .texto > * {
      display: block;
    }
    b {
      font: 700 17px/1.25 var(--pl-fonte-titulo);
      letter-spacing: -0.005em;
      text-wrap: balance;
    }
    .texto span {
      margin-top: 3px;
      color: rgba(255, 255, 255, 0.76);
      font-size: 14px;
      line-height: 1.4;
    }
    .texto .minuto {
      color: #fff;
      font-weight: 700;
    }
    @container (min-width: 380px) {
      a {
        grid-template-columns: 168px minmax(0, 1fr);
      }
      .foto {
        min-height: 104px;
        aspect-ratio: auto;
      }
      .play {
        width: 42px;
        height: 42px;
      }
      .texto {
        align-self: center;
      }
    }
    .fora {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0;
      padding: 14px 16px;
      color: rgba(255, 255, 255, 0.7);
      font-size: 15px;
    }
  `,
})
export class CartaoDoTrecho {
  readonly trecho = input.required<Trecho>();

  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly titulo = computed(() => this.catalogo.titulo(this.trecho().conteudo));

  private readonly aula = computed(() => {
    const t = this.titulo();
    return t ? (aulasDe(t).find((a) => a.id === this.trecho().aula) ?? null) : null;
  });

  protected readonly foto = computed(() => {
    const [t, aula] = [this.titulo(), this.aula()];
    if (!t) return null;
    return aula ? fotoDaAula(t, aula) : `${t.foto}?ar=16:9`;
  });
  protected readonly deOnde = computed(() => {
    const [t, aula] = [this.titulo(), this.aula()];
    if (!t || !aula) return deOndeEATrecho(this.trecho());
    // O conteúdo de um vídeo só tem o nome da aula: em vez de repetir, quanto ele dura.
    if (umVideoSo(t)) return aula.minutos ? formatarMinutos(aula.minutos) : '';
    return deOndeEATrecho(this.trecho(), qualAula(t, aula));
  });
  protected readonly tempo = computed(() => {
    const s = this.trecho().segundos;
    return s ? tempoDoVideo(s) : null;
  });
  /** A aula abre no player; o conteúdo, na janela de detalhes (?t=), por cima da conversa. */
  protected readonly para = computed(() => {
    const t = this.trecho();
    return t.aula
      ? {
          rota: ['/portal-lider/assistir', t.conteudo],
          query: { aula: t.aula, ...(t.segundos ? { em: t.segundos } : {}) },
        }
      : { rota: [], query: { t: t.conteudo } };
  });
  protected readonly rotulo = computed(() =>
    [
      `Abrir ${this.trecho().aula ? 'a aula' : 'o conteúdo'} ${this.trecho().nome ?? this.trecho().conteudoNome}`,
      this.trecho().aula ? this.deOnde() : null,
      this.tempo() ? `a partir de ${this.tempo()}` : null,
    ]
      .filter(Boolean)
      .join(', '),
  );
}
