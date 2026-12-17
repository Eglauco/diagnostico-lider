import { Component, DestroyRef, DOCUMENT, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { AvisoDoUso } from './aviso-do-uso/aviso-do-uso';
import { PortalCabecalho } from './cabecalho/portal-cabecalho';
import { CatalogoDoPortal } from './catalogo-do-portal';
import { ContaPortal } from './conta/conta-portal';
import { JanelaDetalhes } from './detalhes/janela-detalhes';
import { PortalPrevia } from './previa/portal-previa';
import { PortalRodape } from './rodape/portal-rodape';
import { Icone } from './icone';
import { TelaDoPortal } from './tela';
import { UsoDoPortal } from './uso-do-portal';

/**
 * O Portal do Líder: o cabeçalho fixo, a página da vez, o rodapé e as camadas de cima (a prévia do
 * cartão e a janela de detalhes). Se os conteúdos não vieram (sem internet, por exemplo), a página dá
 * lugar ao aviso com o "Tentar de novo", em vez de dizer que não há conteúdos. As cores ficam em
 * variáveis (--pl-…), para o white label trocar depois. Para a equipe do painel, no alto, a faixa com a empresa que ela
 * escolheu ver e o "Trocar" (rola com a página: o cabeçalho continua fixo).
 */
@Component({
  selector: 'app-portal-layout',
  imports: [RouterOutlet, RouterLink, Icone, PortalCabecalho, PortalRodape, PortalPrevia, JanelaDetalhes, AvisoDoUso],
  template: `
    <a class="pl-pular" href="#pl-conteudo">Pular para o conteúdo</a>
    @if (conta.nomeDaVisao(); as nome) {
      <div class="pl-visao">
        <p>
          <app-icone nome="olho" [tamanho]="18" />
          <span>Você está vendo <strong>{{ nome }}</strong></span>
        </p>
        <a routerLink="/portal-lider/ver-como" [queryParams]="{ volta: aqui() }" aria-label="Trocar a empresa que você está vendo"
          >Trocar</a
        >
      </div>
    }
    <app-portal-cabecalho />
    <main id="pl-conteudo" tabindex="-1">
      @if (catalogo.erro()) {
        <div class="pl-sem-catalogo" role="alert">
          <p>Não deu para carregar os conteúdos. Confira a sua conexão e tente de novo.</p>
          <button type="button" class="pl-botao pl-botao-claro" (click)="catalogo.ler()">Tentar de novo</button>
        </div>
      } @else {
        <router-outlet />
      }
    </main>
    <app-portal-rodape />
    <app-portal-previa />
    <app-janela-detalhes />
    <app-aviso-do-uso />
  `,
  styleUrls: ['./portal-layout.css', './portal-base.css'],
  host: {
    '[style.--pl-margem.px]': 'tela.margem()',
    '[style.--pl-por-pagina]': 'tela.porPagina()',
  },
})
export class PortalLayout {
  protected readonly tela = inject(TelaDoPortal);
  protected readonly catalogo = inject(CatalogoDoPortal);
  protected readonly conta = inject(ContaPortal);
  private readonly router = inject(Router);
  /** A página aberta: o "Trocar" volta para ela depois da escolha. */
  protected readonly aqui = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  constructor() {
    const documento = inject(DOCUMENT);
    // O fundo escuro vale para a página toda (inclusive além da rolagem) enquanto o portal está aberto.
    const raiz = documento.documentElement;
    raiz.classList.add('portal-escuro');
    inject(DestroyRef).onDestroy(() => raiz.classList.remove('portal-escuro', 'portal-janela'));
    // Cada página aberta mantém a visita ao portal (a empresa vê as visitas na aba Desenvolvimento).
    const uso = inject(UsoDoPortal);
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => uso.presente());
  }
}
