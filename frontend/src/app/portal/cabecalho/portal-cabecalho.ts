import { NgOptimizedImage } from '@angular/common';
import { afterNextRender, Component, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { AVISOS, titulo } from '../catalogo';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';

const MENU = [
  { rotulo: 'Início', link: '/portal-lider', exato: true },
  { rotulo: 'Trilhas', link: '/portal-lider/trilhas', exato: false },
  { rotulo: 'Palestras', link: '/portal-lider/palestras', exato: false },
  { rotulo: 'Em alta', link: '/portal-lider/em-alta', exato: false },
  { rotulo: 'Minha jornada', link: '/portal-lider/minha-jornada', exato: false },
  { rotulo: 'Navegar por tema', link: '/portal-lider/temas', exato: false },
];

type Menu = 'navegar' | 'avisos' | 'perfil';

/**
 * O cabeçalho fixo: transparente sobre o destaque e escuro depois de rolar. A busca abre no próprio
 * cabeçalho e mostra os resultados enquanto a pessoa digita (/portal-lider/busca?q=).
 */
@Component({
  selector: 'app-portal-cabecalho',
  imports: [NgOptimizedImage, RouterLink, RouterLinkActive, Icone],
  templateUrl: './portal-cabecalho.html',
  styleUrl: './portal-cabecalho.css',
  host: {
    '[class.rolou]': 'rolou()',
    '(window:scroll)': 'aoRolar()',
    '(document:click)': 'cliqueFora($event)',
    '(document:keydown.escape)': 'aberto.set(null)',
  },
})
export class PortalCabecalho {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  protected readonly menu = MENU;
  protected readonly conta = inject(ContaPortal);
  protected readonly avisos = AVISOS.map((a) => ({ ...a, foto: titulo(a.titulo)?.foto ?? '' }));
  protected readonly manter = MANTER_ROLAGEM;

  protected readonly rolou = signal(false);
  protected readonly aberto = signal<Menu | null>(null);
  protected readonly avisosVistos = signal(false);
  protected readonly buscando = signal(false);
  protected readonly termo = signal('');
  /** A página de onde a busca saiu, para voltar a ela quando o campo ficar vazio. */
  private origem: string | null = null;

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.aberto.set(null);
        // Chegou à busca por um link ou pelo voltar: o campo acompanha a URL.
        if (this.naBusca()) {
          this.termo.set(this.router.parseUrl(this.router.url).queryParams['q'] ?? '');
          this.buscando.set(true);
        } else if (!this.termo()) {
          this.buscando.set(false);
        }
      });
  }

  protected aoRolar(): void {
    this.rolou.set(window.scrollY > 4);
  }

  protected alternar(qual: Menu): void {
    this.aberto.update((atual) => (atual === qual ? null : qual));
    if (qual === 'avisos') this.avisosVistos.set(true);
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (this.aberto() && !(evento.target as Element).closest('[data-menu]')) this.aberto.set(null);
  }

  protected abrirBusca(): void {
    this.buscando.set(true);
    afterNextRender(() => this.campo().nativeElement.focus(), { injector: this.injector });
  }

  protected digitou(valor: string): void {
    this.termo.set(valor);
    const naBusca = this.naBusca();
    if (!valor.trim()) {
      if (naBusca) this.sairDaBusca();
      return;
    }
    if (!naBusca) this.origem = this.router.url;
    void this.router.navigate(['/portal-lider/busca'], {
      queryParams: { q: valor },
      replaceUrl: naBusca,
      state: naBusca ? MANTER_ROLAGEM : undefined,
    });
  }

  protected limpar(): void {
    this.termo.set('');
    this.campo().nativeElement.focus();
    if (this.naBusca()) this.sairDaBusca();
  }

  protected saiuDoCampo(): void {
    if (!this.termo()) this.buscando.set(false);
  }

  /** Sai do portal (e da página do RH: a conta é a mesma) e volta para a entrada. */
  protected async sair(): Promise<void> {
    this.aberto.set(null);
    await this.conta.sair();
    void this.router.navigateByUrl('/portal-lider/entrar');
  }

  private naBusca(): boolean {
    return this.router.url.startsWith('/portal-lider/busca');
  }

  private sairDaBusca(): void {
    void this.router.navigateByUrl(this.origem ?? '/portal-lider');
    this.origem = null;
  }
}
