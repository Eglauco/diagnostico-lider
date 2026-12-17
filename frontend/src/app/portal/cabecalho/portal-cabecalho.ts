import { DOCUMENT, NgOptimizedImage } from '@angular/common';
import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { AvisosDoPortal } from '../avisos/avisos-do-portal';
import { PainelDeAvisos } from '../avisos/painel-de-avisos';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';

interface ItemDoMenu {
  rotulo: string;
  link: string;
  exato: boolean;
}

/**
 * O menu do alto, nesta ordem. Comunidade, Ranking e Store são dos líderes (quem fez o diagnóstico) e da equipe do
 * painel, que vê os da empresa escolhida. As categorias (Trilhas, Palestras…) ficam no rodapé e nas fileiras do Início.
 */
const INICIO: ItemDoMenu = { rotulo: 'Início', link: '/portal-lider', exato: true };
const ANTES: ItemDoMenu[] = [
  { rotulo: 'Em alta', link: '/portal-lider/em-alta', exato: false },
  { rotulo: 'Temas', link: '/portal-lider/temas', exato: false },
  { rotulo: 'Mentores', link: '/portal-lider/mentores', exato: false },
];
const DOS_LIDERES: ItemDoMenu[] = [
  { rotulo: 'Comunidade', link: '/portal-lider/comunidade', exato: false },
  { rotulo: 'Ranking', link: '/portal-lider/ranking', exato: false },
  { rotulo: 'Store', link: '/portal-lider/store', exato: false },
];
const JORNADA: ItemDoMenu = {
  rotulo: 'Minha jornada',
  link: '/portal-lider/minha-jornada',
  exato: false,
};

type Menu = 'navegar' | 'avisos' | 'perfil';

/**
 * O cabeçalho fixo: transparente sobre o destaque e escuro depois de rolar. A busca abre no próprio
 * cabeçalho e mostra os resultados enquanto a pessoa digita (/portal-lider/busca?q=).
 */
@Component({
  selector: 'app-portal-cabecalho',
  imports: [NgOptimizedImage, RouterLink, RouterLinkActive, Icone, PainelDeAvisos],
  templateUrl: './portal-cabecalho.html',
  styleUrl: './portal-cabecalho.css',
  host: {
    '[class.rolou]': 'rolou()',
    '(window:scroll)': 'aoRolar()',
    '(document:click)': 'cliqueFora($event)',
    '(document:keydown.escape)': 'fecharComEsc()',
  },
})
export class PortalCabecalho {
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  protected readonly conta = inject(ContaPortal);
  private readonly dosLideres = computed(
    () => this.conta.pessoa()?.papeis.some((p) => p === 'LIDER' || p === 'EQUIPE') ?? false,
  );
  protected readonly menu = computed<ItemDoMenu[]>(() => [
    INICIO,
    ...ANTES,
    ...(this.dosLideres() ? DOS_LIDERES : []),
    JORNADA,
  ]);
  /** O sino, lido do servidor: o número conta só os avisos para você que chegaram desde a última vez. */
  protected readonly avisos = inject(AvisosDoPortal);
  protected readonly contador = computed(() => {
    const n = this.avisos.contagem().novos;
    return n > 99 ? '99+' : n ? String(n) : '';
  });
  /** O número entra no nome do botão (o selo fica escondido do leitor de tela): "Avisos, 3 novos". */
  protected readonly rotuloDoSino = computed(() => {
    const n = this.avisos.contagem().novos;
    if (!n) return 'Avisos';
    return `Avisos, ${n > 99 ? 'mais de 99' : n} ${n === 1 ? 'novo' : 'novos'}`;
  });

  protected readonly rolou = signal(false);
  protected readonly aberto = signal<Menu | null>(null);
  protected readonly buscando = signal(false);
  protected readonly termo = signal('');
  /** A página de onde a busca saiu, para voltar a ela quando o campo ficar vazio. */
  private origem: string | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(this.avisos.ligar());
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
  }

  /** Esc fecha o menu aberto; se o foco estava dentro dele, volta para o botão que o abriu. */
  protected fecharComEsc(): void {
    if (!this.aberto()) return;
    const menu = this.documento.activeElement?.closest('[data-menu]');
    this.aberto.set(null);
    menu?.querySelector<HTMLElement>('button[aria-expanded]')?.focus();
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
