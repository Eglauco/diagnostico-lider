import { booleanAttribute, Component, computed, inject, input } from '@angular/core';

import { Titulo } from '../catalogo';
import { Icone } from '../icone';
import { PlanosDoPortal } from './planos-do-portal';

/**
 * O selo de um cartão para quem está no plano gratuito: o cadeado dourado com o nome do plano (ou só ele, quando são muitos) e, nesse caso,
 * "Grátis" nos que abrem, mais discreto: o olho vai ao dourado. Quem assina não vê nenhum. O fundo é do próprio selo: ele se lê em qualquer
 * foto, e a foto nunca escurece por causa dele.
 */
@Component({
  selector: 'app-sinal-do-plano',
  imports: [Icone],
  template: `
    @if (sinal(); as s) {
      <!-- O espaço no começo separa as palavras no texto da capa: assim ele bate com o nome do cartão (WCAG 2.5.3). -->
      @let escrita = s.escrita || comPalavra();
      <span class="selo" [class.gratis]="s.gratis" [class.so-cadeado]="!escrita">
        @if (!s.gratis) {
          <app-icone nome="cadeado-cheio" [tamanho]="escrita ? 11 : 14" [espessura]="2.6" />
        }
        @if (!escrita) {
          <span class="sr-only"> {{ s.falado }}</span>
        } @else {
          @if (s.falado !== s.palavra) {
            <span class="sr-only"> para </span>
          }
          <span> {{ s.palavra }}</span>
        }
      </span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    :host:empty {
      display: none;
    }
    .selo {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 22px;
      padding: 0 7px 0 6px;
      border-radius: 6px;
      background: linear-gradient(
        120deg,
        var(--pl-ouro-claro),
        var(--pl-ouro) 60%,
        var(--pl-ouro-2)
      );
      color: var(--pl-sobre-ouro);
      font: 700 11.5px/1 var(--pl-fonte);
      letter-spacing: 0.01em;
      white-space: nowrap;
    }
    .so-cadeado {
      justify-content: center;
      width: 26px;
      height: 26px;
      padding: 0;
      border-radius: 50%;
      box-shadow: 0 1px 6px rgba(0, 0, 0, 0.36);
    }
    /* Sobre uma foto, escuro. Quem o põe no fundo da página, que já é escuro, troca as cores por aqui. */
    .gratis {
      padding: 0 8px;
      background: var(--pl-gratis-fundo, rgba(8, 9, 10, 0.78));
      color: var(--pl-gratis-texto, #fff);
      font-weight: 600;
    }
  `,
})
export class SinalDoPlano {
  readonly titulo = input.required<Titulo>();
  /** Onde há espaço, a palavra aparece mesmo quando os cartões mostram só o cadeado: é ela que ensina o que ele quer dizer. */
  readonly comPalavra = input(false, { transform: booleanAttribute });
  private readonly planos = inject(PlanosDoPortal);
  protected readonly sinal = computed(() => this.planos.sinalDe(this.titulo()));
}
