import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SITE } from '../../compartilhado/enderecos';
import { CatalogoDoPortal } from '../catalogo-do-portal';

/** Os atalhos depois das categorias (que vêm do painel, logo depois do Início). */
const LINKS_FIXOS = [
  { rotulo: 'Em alta', link: '/portal-lider/em-alta' },
  { rotulo: 'Minha jornada', link: '/portal-lider/minha-jornada' },
  { rotulo: 'Temas', link: '/portal-lider/temas' },
  { rotulo: 'Mentores', link: '/portal-lider/mentores' },
  { rotulo: 'Suporte', link: '/portal-lider/suporte' },
  { rotulo: 'Diagnóstico do Líder', link: '/diagnostico' },
];

/** O rodapé: os atalhos do portal, o código do serviço (para o suporte) e a assinatura da marca. */
@Component({
  selector: 'app-portal-rodape',
  imports: [RouterLink],
  template: `
    <footer class="pl-rodape">
      <p class="pl-rodape-marca"><b>ALÊ</b> PRATES <span>Liderança &amp; Gestão</span></p>
      <ul class="pl-rodape-links">
        @for (item of links(); track item.link) {
          <li><a [routerLink]="item.link">{{ item.rotulo }}</a></li>
        }
        <li><a [href]="privacidade">Privacidade e cookies</a></li>
      </ul>
      <button type="button" class="pl-codigo" (click)="mostrarCodigo.set(true)">
        {{ mostrarCodigo() ? 'Código do serviço: ' + codigo : 'Código do serviço' }}
      </button>
      <p class="pl-copia">© 2026 Alê Prates Liderança &amp; Gestão. Portal do Líder, versão de demonstração.</p>
    </footer>
  `,
  styles: `
    .pl-rodape {
      max-width: 1000px;
      margin: 24px auto 0;
      padding: 40px var(--pl-margem) calc(48px + var(--pl-embaixo, 0px));
      color: var(--pl-texto-3);
      font-size: 13px;
    }
    .pl-rodape-marca {
      margin: 0 0 22px;
      color: #fff;
      font-family: var(--pl-fonte-titulo);
      font-size: 22px;
      font-weight: 300;
      font-stretch: 76%;
    }
    .pl-rodape-marca b {
      font-weight: 800;
    }
    .pl-rodape-marca span {
      margin-left: 10px;
      color: var(--pl-texto-3);
      font-family: var(--pl-fonte);
      font-size: 11px;
      font-weight: 600;
      font-stretch: 100%;
      letter-spacing: 0.3em;
      text-transform: uppercase;
    }
    .pl-rodape-links {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 14px 16px;
      margin: 0 0 26px;
      padding: 0;
      list-style: none;
    }
    .pl-rodape-links a {
      color: var(--pl-texto-3);
      text-decoration: none;
    }
    .pl-rodape-links a:hover {
      color: #fff;
      text-decoration: underline;
    }
    .pl-codigo {
      margin-bottom: 18px;
      padding: 8px 12px;
      border: 1px solid var(--pl-texto-3);
      background: none;
      color: var(--pl-texto-3);
      font: 13px var(--pl-fonte);
      cursor: pointer;
    }
    .pl-codigo:hover {
      color: #fff;
    }
    .pl-copia {
      margin: 0;
      font-size: 12px;
    }
    /* No toque (celular e tablet), cada atalho e o botão do código com alvo de 48 px. */
    @media (max-width: 1023px) {
      .pl-rodape-links {
        row-gap: 0;
      }
      .pl-rodape-links a,
      .pl-codigo {
        display: inline-flex;
        align-items: center;
        min-height: 48px;
      }
    }
    a:focus-visible,
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class PortalRodape {
  private readonly catalogo = inject(CatalogoDoPortal);
  /** Início, as categorias do menu (na ordem do painel) e os atalhos fixos. */
  protected readonly links = computed(() => [
    { rotulo: 'Início', link: '/portal-lider' },
    ...this.catalogo.categoriasDoMenu().map((c) => ({ rotulo: c.plural, link: '/portal-lider/' + c.id })),
    ...LINKS_FIXOS,
  ]);
  /** A política é do site, em outro endereço (compartilhado/enderecos.ts). */
  protected readonly privacidade = SITE + '/privacidade';
  protected readonly mostrarCodigo = signal(false);
  protected readonly codigo = `AP-${String(Math.floor(100_000 + Math.random() * 900_000))}`;
}
