import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { iniciais, rotaDoMentor } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { FocoDaFoto } from '../imagens';

/** Quantos mentores cabem no fim da página (os outros ficam na tela Mentores). */
const NO_FIM = 8;

/** Os outros mentores, no fim da página de um: a foto redonda, o nome e a especialidade, na ordem do painel. */
@Component({
  selector: 'app-mentor-outros',
  imports: [FocoDaFoto, NgOptimizedImage, RouterLink],
  template: `
    @if (outros().length) {
      <section class="mp-parte" aria-labelledby="mp-outros">
        <div class="mp-topo"><h2 id="mp-outros">Outros mentores</h2></div>
        <ul role="list">
          @for (m of outros(); track m.id) {
            <li>
              <a [routerLink]="rota(m)">
                <span class="foto" aria-hidden="true">
                  @if (m.foto) {
                    <img
                      [ngSrc]="m.foto"
                      [focoDe]="m.foto"
                      fill
                      ngSrcset="240w"
                      sizes="112px"
                      alt=""
                    />
                  } @else {
                    {{ iniciais(m.nome) }}
                  }
                </span>
                <b>{{ m.nome }}</b>
                @if (m.especialidade) {
                  <span class="especialidade">{{ m.especialidade }}</span>
                }
              </a>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styleUrl: './mentor-partes.css',
  styles: `
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 24px 22px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      width: 150px;
    }
    a {
      display: grid;
      justify-items: center;
      gap: 4px;
      padding: 4px;
      border-radius: 14px;
      color: #fff;
      text-align: center;
      text-decoration: none;
    }
    .foto {
      position: relative;
      display: grid;
      place-items: center;
      width: 112px;
      height: 112px;
      margin-bottom: 6px;
      overflow: hidden;
      border-radius: 50%;
      background: linear-gradient(155deg, #2fcb6b -12%, #0b2a55 58%, #07101f 100%);
      box-shadow: 0 0 0 0 #fff;
      font: 800 38px/1 var(--pl-fonte-titulo);
      transition: box-shadow 180ms;
    }
    a:hover .foto {
      box-shadow: 0 0 0 3px #fff;
    }
    img {
      object-fit: cover;
    }
    b {
      font-size: 15.5px;
      font-weight: 700;
      line-height: 1.25;
      text-wrap: balance;
    }
    .especialidade {
      color: var(--pl-texto-2);
      font-size: 13.5px;
      line-height: 1.35;
      text-wrap: balance;
    }
    @media (max-width: 799px) {
      ul {
        flex-wrap: nowrap;
        gap: 8px;
        margin: 0 calc(var(--pl-margem) * -1);
        padding: 0 var(--pl-margem);
        overflow-x: auto;
        overscroll-behavior-x: contain;
        scrollbar-width: none;
      }
      li {
        flex: none;
        width: 108px;
      }
      .foto {
        width: 88px;
        height: 88px;
        font-size: 30px;
      }
      b {
        font-size: 14px;
      }
      .especialidade {
        display: none;
      }
    }
  `,
})
export class MentorOutros {
  /** O id do mentor da página (fica de fora). */
  readonly mentor = input.required<string>();

  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly iniciais = iniciais;
  protected readonly rota = rotaDoMentor;
  protected readonly outros = computed(() =>
    this.catalogo
      .mentores()
      .filter((m) => m.id !== this.mentor())
      .slice(0, NO_FIM),
  );
}
