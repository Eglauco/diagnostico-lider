import { Component, computed, DestroyRef, effect, inject, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { Marca } from '../compartilhado/marca';
import { DialogoMinhaSenha } from './acesso/dialogo-minha-senha';
import { MenuConta } from './acesso/menu-conta';
import { SessaoPainel } from './acesso/sessao';

type Secao =
  | 'empresas'
  | 'geral'
  | 'desenvolvimento'
  | 'marca'
  | 'usuarios'
  | null
  | 'conteudos'
  | 'loja'
  | 'comunidade';

@Component({
  selector: 'app-admin-layout',
  imports: [DialogoMinhaSenha, Marca, MenuConta, RouterLink, RouterOutlet],
  host: { class: 'block min-h-dvh' },
  styles: `
    .aba {
      position: relative;
      align-items: center;
      min-height: 36px;
      padding: 0 10px;
      border-radius: 999px;
      color: var(--color-abeto-2);
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      transition: background-color 180ms, color 180ms;
    }
    /* O desenho tem 36 px de altura; o toque pega 48 px (o respiro do menu em volta). */
    .aba::before {
      content: '';
      position: absolute;
      inset: -6px -1px;
    }
    .aba:hover { color: var(--color-abeto); }
    .aba[aria-current='page'] { background: var(--color-abeto); color: #fff; }
    /* Celular bem estreito (abaixo de 360 px): um pouco mais justo para as duas seções caberem. */
    @media (width < 22.5rem) {
      .aba { padding: 0 8px; font-size: 13px; }
    }
    @media (width >= 40rem) {
      .aba { padding: 0 14px; }
    }
  `,
  template: `
    <header class="sticky top-0 z-30 border-b border-linha/80 bg-nevoa/85 backdrop-blur-md">
      <!-- No computador, três colunas: o menu fica no centro da página, não só entre a marca e a conta. -->
      <div class="mx-auto flex h-16 max-w-pagina items-center justify-between gap-2 px-4 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-8">
        <a routerLink="/administrador/empresas" class="flex shrink-0 items-center gap-3 rounded-xl lg:justify-self-start" aria-label="Painel do administrador, início (empresas)">
          <app-marca [compacta]="true" />
          <span class="hidden rounded-full bg-abeto px-2.5 py-1 text-[11px] font-semibold tracking-[0.08em] text-white uppercase lg:inline">Admin</span>
        </a>

        <!--
          O menu cabe em qualquer largura: no celular, Empresas e Desenvolvimento; Geral e Conteúdos entram a partir
          de 640 px, Loja e Comunidade a partir de 1.024 px e Sua marca e Usuários a partir de 1.280 px (até lá, ficam
          no menu da conta, onde Sua marca e Usuários estão sempre); o nome da marca
          entra a partir de 768 px, o selo Admin no computador e o "Diagnóstico Geral" por extenso a partir de
          1.280 px. Se ainda faltar espaço (letra maior, por exemplo), o menu rola de lado em vez de empurrar a página.
        -->
        <nav class="flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full bg-white/70 p-1.5 ring-1 ring-linha [scrollbar-width:none]" aria-label="Seções do painel">
          <a routerLink="/administrador/empresas" class="aba inline-flex" [attr.aria-current]="secao() === 'empresas' ? 'page' : null">Empresas</a>
          <a routerLink="/administrador/geral" class="aba hidden sm:inline-flex" aria-label="Diagnóstico Geral" [attr.aria-current]="secao() === 'geral' ? 'page' : null">
            <span class="xl:hidden">Geral</span><span class="hidden xl:inline">Diagnóstico Geral</span>
          </a>
          <a routerLink="/administrador/desenvolvimento" class="aba inline-flex" [attr.aria-current]="secao() === 'desenvolvimento' ? 'page' : null">Desenvolvimento</a>
          <a routerLink="/administrador/conteudos" class="aba hidden sm:inline-flex" [attr.aria-current]="secao() === 'conteudos' ? 'page' : null">Conteúdos</a>
          <a routerLink="/administrador/loja" class="aba hidden lg:inline-flex" [attr.aria-current]="secao() === 'loja' ? 'page' : null">Loja</a>
          <a routerLink="/administrador/comunidade" class="aba hidden lg:inline-flex" [attr.aria-current]="secao() === 'comunidade' ? 'page' : null">Comunidade</a>
          <a routerLink="/administrador/sua-marca" class="aba hidden xl:inline-flex" [attr.aria-current]="secao() === 'marca' ? 'page' : null">Sua marca</a>
          <a routerLink="/administrador/usuarios" class="aba hidden xl:inline-flex" [attr.aria-current]="secao() === 'usuarios' ? 'page' : null">Usuários</a>
        </nav>

        <app-menu-conta class="shrink-0 lg:justify-self-end" (trocarSenha)="dialogoSenha().abrir()" />
      </div>
    </header>
    <router-outlet />
    <app-dialogo-minha-senha />
  `,
})
export class AdminLayout {
  private readonly router = inject(Router);
  private readonly sessao = inject(SessaoPainel);
  protected readonly dialogoSenha = viewChild.required(DialogoMinhaSenha);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly secao = computed<Secao>(() => {
    const url = this.url();
    if (url.startsWith('/administrador/geral')) return 'geral';
    if (url.startsWith('/administrador/desenvolvimento')) return 'desenvolvimento';
    if (url.startsWith('/administrador/usuarios')) return 'usuarios';
    if (url.startsWith('/administrador/sua-marca')) return 'marca';
    if (url.startsWith('/administrador/conteudos')) return 'conteudos';
    if (url.startsWith('/administrador/loja')) return 'loja';
    if (url.startsWith('/administrador/comunidade')) return 'comunidade';
    // O diagnóstico de um líder pode ser de uma empresa ou do link geral: nenhuma aba acesa.
    if (url.startsWith('/administrador/diagnosticos')) return null;
    return 'empresas';
  });

  constructor() {
    // Painel interno: fora dos buscadores.
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));

    // Outras telas (ex.: Usuários) pedem para abrir "Trocar minha senha".
    let inicial = true;
    effect(() => {
      this.sessao.pedidoTrocaDeSenha();
      if (inicial) {
        inicial = false;
        return;
      }
      untracked(() => this.dialogoSenha().abrir());
    });
  }
}
