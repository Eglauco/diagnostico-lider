import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MarcaDaLideranca } from '../marca-da-lideranca';

/** O alto das páginas de texto do site (a política, os Termos e o suporte): a marca, que leva ao início. No app, elas abrem sem ele. */
@Component({
  selector: 'app-topo-da-pagina',
  host: { class: 'block so-no-site' },
  imports: [MarcaDaLideranca, RouterLink],
  template: `
    <header class="border-b border-linha">
      <div class="mx-auto flex h-16 w-full max-w-[1240px] items-center px-5 sm:px-8 lg:h-19">
        <a
          class="inline-flex min-h-12 items-center rounded-lg"
          routerLink="/"
          aria-label="Liderança Adulta, início"
          ><app-marca-da-lideranca
        /></a>
      </div>
    </header>
  `,
})
export class TopoDaPagina {}
