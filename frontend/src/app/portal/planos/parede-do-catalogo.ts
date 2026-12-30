import { NgOptimizedImage } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AoAparecer } from '../../compartilhado/ao-aparecer';
import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { semMovimento } from '../../compartilhado/util';
import { minutosTotais } from '../catalogo';
import { NomeDaCapa } from '../capa/nome-da-capa';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { FocoDaFoto } from '../imagens';
import { espalhados } from './o-que-abre';

/** Quanto a pessoa vê a parede como ela está hoje, antes de a luz passar (ms). */
const COMO_ESTA = 1100;

/**
 * O catálogo inteiro numa parede de capas. Em "Gratuito", só as que abrem estão acesas; em "Premium", a luz passa e todas se acendem. Na
 * primeira vez que a parede aparece, ela faz isso sozinha, uma vez; depois, quem manda é a pessoa. Cada capa abre os detalhes do conteúdo:
 * dá para conferir tudo antes de assinar.
 */
@Component({
  selector: 'app-parede-do-catalogo',
  imports: [AoAparecer, FocoDaFoto, NgOptimizedImage, NomeDaCapa, RouterLink],
  template: `
    <section aria-labelledby="parede-titulo">
      <div class="alto">
        <div>
          <h2 id="parede-titulo">Veja o catálogo se acender</h2>
          <p class="placar" role="status">
            <b>{{ numero(abertos()) }}</b>
            {{ abertos() === 1 ? 'conteúdo inteiro' : 'conteúdos inteiros'
            }}{{ horas() > 1 ? ', ' + numero(horas()) + ' horas de aulas' : '' }}
          </p>
        </div>
        <fieldset>
          <legend class="sr-only">Ver o catálogo em cada plano</legend>
          <label [class.escolhido]="!tudo()"
            ><input
              type="radio"
              name="parede-do-catalogo"
              [checked]="!tudo()"
              (change)="escolheu(false)"
            />{{ gratuito() }}</label
          >
          <label class="ouro" [class.escolhido]="tudo()"
            ><input
              type="radio"
              name="parede-do-catalogo"
              [checked]="tudo()"
              (change)="escolheu(true)"
            />{{ pago() }}</label
          >
        </fieldset>
      </div>
      <ul
        role="list"
        [class.poucos]="titulos().length < 5"
        appAoAparecer
        [margem]="-140"
        (apareceu)="apareceu()"
      >
        @for (t of titulos(); track t.id) {
          <li
            [class.acesa]="tudo() || !t.bloqueado"
            [class.luz]="tudo() && t.bloqueado"
            [style.--espera.ms]="tudo() ? $index * 45 : 0"
          >
            <a
              [routerLink]="[]"
              [queryParams]="{ t: t.id }"
              queryParamsHandling="merge"
              [state]="manter"
              aria-haspopup="dialog"
            >
              <img
                [ngSrc]="t.foto + '?ar=16:9'"
                [focoDe]="t.foto"
                fill
                sizes="(min-width: 1100px) 16vw, (min-width: 700px) 24vw, 32vw"
                alt=""
              />
              <span>{{ t.nome | nomeDaCapa }}</span>
            </a>
          </li>
        }
      </ul>
    </section>
  `,
  styleUrl: './parede-do-catalogo.css',
})
export class ParedeDoCatalogo {
  readonly gratuito = input.required<string>();
  readonly pago = input.required<string>();

  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly numero = numero;

  protected readonly titulos = computed(() => espalhados(this.catalogo.disponiveis()));
  protected readonly tudo = signal(semMovimento());
  protected readonly acesos = computed(() =>
    this.titulos().filter((t) => this.tudo() || !t.bloqueado),
  );
  protected readonly abertos = computed(() => this.acesos().length);
  protected readonly horas = computed(() =>
    Math.floor(this.acesos().reduce((soma, t) => soma + minutosTotais(t), 0) / 60),
  );
  private espera: ReturnType<typeof setTimeout> | undefined;
  private jaPassou = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.espera));
  }

  protected apareceu(): void {
    if (this.jaPassou) return;
    this.jaPassou = true;
    this.espera = setTimeout(() => this.tudo.set(true), COMO_ESTA);
  }

  protected escolheu(tudo: boolean): void {
    this.jaPassou = true;
    clearTimeout(this.espera);
    this.tudo.set(tudo);
  }
}
