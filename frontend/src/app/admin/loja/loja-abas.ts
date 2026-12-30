import { afterNextRender, Component, ElementRef, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** As telas da Loja no painel: os pedidos, os encontros ao vivo, os itens do catálogo, os créditos dos líderes e o ranking. */
@Component({
  selector: 'app-loja-abas',
  host: { class: 'block' },
  imports: [RouterLink],
  styles: `
    .abas {
      display: inline-flex;
      max-width: 100%;
      gap: 2px;
      overflow-x: auto;
      padding: 4px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.7);
      box-shadow: inset 0 0 0 1px var(--color-linha);
      scrollbar-width: none;
    }
    /* A aba tem 40 px; o toque pega 48 (a borda invisível do ::before, dentro do respiro da faixa). */
    a {
      position: relative;
      display: inline-flex;
      flex: none;
      min-height: 40px;
      align-items: center;
      padding: 0 16px;
      border-radius: 999px;
      color: var(--color-abeto-2);
      font-size: 14.5px;
      font-weight: 600;
      white-space: nowrap;
      transition: background-color 160ms, color 160ms;
    }
    a::before {
      content: '';
      position: absolute;
      inset: -4px -1px;
    }
    a:hover {
      color: var(--color-abeto);
    }
    a[aria-current='page'] {
      background: var(--color-abeto);
      color: #fff;
    }
    a:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
  `,
  template: `
    <nav class="abas" aria-label="Loja e ranking">
      <a routerLink="/administrador/loja" [attr.aria-current]="atual() === 'pedidos' ? 'page' : null">Pedidos</a>
      <a routerLink="/administrador/loja/encontros" [attr.aria-current]="atual() === 'encontros' ? 'page' : null">Encontros</a>
      <a routerLink="/administrador/loja/itens" [attr.aria-current]="atual() === 'itens' ? 'page' : null">Itens</a>
      <a routerLink="/administrador/loja/creditos" [attr.aria-current]="atual() === 'creditos' ? 'page' : null">Créditos</a>
      <a routerLink="/administrador/loja/ranking" [attr.aria-current]="atual() === 'ranking' ? 'page' : null">Ranking</a>
    </nav>
  `,
})
export class LojaAbas {
  readonly atual = input.required<'pedidos' | 'encontros' | 'itens' | 'creditos' | 'ranking'>();

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    // No celular as abas podem não caber e a barra rola de lado: a da tela aberta fica à vista.
    afterNextRender(() => {
      const barra = host.nativeElement.querySelector('nav');
      const aberta = barra?.querySelector('[aria-current="page"]');
      if (!barra || !aberta || barra.scrollWidth <= barra.clientWidth) return;
      const b = barra.getBoundingClientRect();
      const a = aberta.getBoundingClientRect();
      barra.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
    });
  }
}
