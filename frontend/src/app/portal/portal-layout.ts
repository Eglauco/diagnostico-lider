import { Component, DestroyRef, DOCUMENT, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { PortalCabecalho } from './cabecalho/portal-cabecalho';
import { JanelaDetalhes } from './detalhes/janela-detalhes';
import { preconectar } from './imagens';
import { PortalPrevia } from './previa/portal-previa';
import { PortalRodape } from './rodape/portal-rodape';
import { TelaDoPortal } from './tela';

/**
 * O Portal do Líder (mockup, sem login): o cabeçalho fixo, a página da vez, o rodapé e as camadas
 * de cima (a prévia do cartão e a janela de detalhes). As cores ficam em variáveis (--pl-…), para
 * o white label trocar depois.
 */
@Component({
  selector: 'app-portal-layout',
  imports: [RouterOutlet, PortalCabecalho, PortalRodape, PortalPrevia, JanelaDetalhes],
  template: `
    <a class="pl-pular" href="#pl-conteudo">Pular para o conteúdo</a>
    <app-portal-cabecalho />
    <main id="pl-conteudo" tabindex="-1">
      <router-outlet />
    </main>
    <app-portal-rodape />
    <app-portal-previa />
    <app-janela-detalhes />
  `,
  styleUrl: './portal-layout.css',
  host: {
    '[style.--pl-margem.px]': 'tela.margem()',
    '[style.--pl-por-pagina]': 'tela.porPagina()',
  },
})
export class PortalLayout {
  protected readonly tela = inject(TelaDoPortal);

  constructor() {
    const documento = inject(DOCUMENT);
    preconectar(documento);
    // O fundo escuro vale para a página toda (inclusive além da rolagem) enquanto o portal está aberto.
    const raiz = documento.documentElement;
    raiz.classList.add('portal-escuro');
    inject(DestroyRef).onDestroy(() => raiz.classList.remove('portal-escuro', 'portal-janela'));
  }
}
