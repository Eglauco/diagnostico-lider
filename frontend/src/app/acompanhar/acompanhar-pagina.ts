import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { problemaDe } from '../api/diagnostico-api';
import { numero } from '../compartilhado/formatos';
import { Marca } from '../compartilhado/marca';
import { EntrarRh } from './entrar-rh';
import { GestorRh, rotaDaEmpresa, SessaoRh } from './rh-api';

/** A partir de quantas empresas a lista ganha a busca (a equipe do painel vê todas). */
const BUSCA_A_PARTIR_DE = 8;

/** Tirar acentos e caixa para a busca ("sao" acha "São"). */
const simples = (texto: string) => texto.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

/**
 * /portal-gestor: quem não entrou vê a entrada; quem acompanha uma empresa vai direto para ela;
 * quem acompanha mais de uma escolhe. A equipe do painel vê todas, com busca quando a lista é longa.
 */
@Component({
  selector: 'app-acompanhar-pagina',
  imports: [EntrarRh, Marca, RouterLink],
  host: { class: 'block' },
  template: `
    @if (falha(); as f) {
      <div class="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 text-center">
        <p class="text-[17px] text-abeto-2" role="alert">{{ f }}</p>
        <button type="button" class="botao-secundario mt-6" (click)="conferir()">Tentar de novo</button>
      </div>
    } @else if (sessao.gestor() === null) {
      <app-entrar-rh (entrou)="seguir($event)" />
    } @else if (sessao.gestor(); as g) {
      @if (g.empresas.length > 1) {
        <div class="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-5 sm:px-8 sm:pt-8">
          <header class="flex min-h-12 items-center justify-between gap-3">
            <app-marca />
            <button type="button" class="inline-flex min-h-12 items-center px-2 text-[15px] font-semibold text-abeto-2 hover:text-abeto" (click)="sair()">Sair</button>
          </header>
          <p class="rotulo surgir mt-10 text-brasa-escura" style="--i: 0">Portal do Gestor</p>
          <h1 class="display surgir mt-2 text-[36px] leading-[1.04] font-bold" style="--i: 1">Qual avaliação você quer ver?</h1>
          <p class="surgir mt-3 text-[16px] text-abeto-2" style="--i: 2">
            @if (g.equipe) {
              Como equipe do painel, você vê as {{ numero(g.empresas.length) }} empresas, do jeito que o RH de cada uma vê.
            } @else {
              {{ g.email }} acompanha {{ numero(g.empresas.length) }} empresas.
            }
          </p>
          @if (g.empresas.length >= buscaAPartirDe) {
            <div class="surgir relative mt-6" style="--i: 3">
              <label for="busca-empresa" class="sr-only">Buscar empresa pelo nome</label>
              <svg class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-abeto-3" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" stroke-linecap="round" /></svg>
              <input
                id="busca-empresa"
                #campoBusca
                type="search"
                enterkeyhint="search"
                autocomplete="off"
                placeholder="Buscar empresa pelo nome"
                class="h-13 w-full rounded-full bg-white pr-4 pl-11 text-[16px] ring-1 ring-linha outline-none placeholder:text-abeto-3 focus:ring-2 focus:ring-abeto"
                [value]="busca()"
                (input)="busca.set(campoBusca.value)"
              />
            </div>
            <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>
          }
          <ul class="mt-7 space-y-3 pb-10">
            @for (e of filtradas(); track e.id; let i = $index) {
              <li class="surgir" [style.--i]="atraso(i)">
                <a
                  [routerLink]="rotaDaEmpresa(e)"
                  class="flex min-h-16 items-center justify-between gap-3 rounded-[20px] bg-white px-5 py-4 text-[17px] font-semibold ring-1 ring-linha transition hover:ring-abeto-3"
                >
                  {{ e.nome }}
                  <svg class="shrink-0 text-abeto-3" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </a>
              </li>
            } @empty {
              <li class="rounded-[20px] bg-white px-5 py-6 text-center text-[16px] text-abeto-2 ring-1 ring-linha">
                Nenhuma empresa com “{{ busca().trim() }}”. Confira o nome ou apague a busca.
              </li>
            }
          </ul>
        </div>
      }
    } @else {
      <div class="grid min-h-dvh place-items-center" aria-busy="true">
        <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
        <span class="sr-only">Carregando…</span>
      </div>
    }
  `,
})
export class AcompanharPagina {
  protected readonly sessao = inject(SessaoRh);
  private readonly router = inject(Router);

  /** Para onde voltar depois de entrar (ex.: /portal-gestor/3?aba=resultado). */
  readonly voltar = input<string>();

  protected readonly falha = signal<string | null>(null);
  protected readonly rotaDaEmpresa = rotaDaEmpresa;
  protected readonly numero = numero;
  protected readonly buscaAPartirDe = BUSCA_A_PARTIR_DE;
  protected readonly busca = signal('');
  protected readonly filtradas = computed(() => {
    const empresas = this.sessao.gestor()?.empresas ?? [];
    const termo = simples(this.busca().trim());
    return termo ? empresas.filter((e) => simples(e.nome).includes(termo)) : empresas;
  });

  /** Para o leitor de tela: quantas empresas a busca achou. */
  protected readonly anuncio = computed(() => {
    if (!this.busca().trim()) return '';
    const n = this.filtradas().length;
    return n === 0 ? 'Nenhuma empresa encontrada' : n === 1 ? '1 empresa encontrada' : `${numero(n)} empresas encontradas`;
  });

  /** A entrada em cascata para nas primeiras: com muitas empresas, a lista não demora a aparecer. */
  protected atraso(indice: number) {
    return Math.min(indice, 8) + 4;
  }

  constructor() {
    void this.conferir();
  }

  protected async conferir() {
    this.falha.set(null);
    try {
      const gestor = await this.sessao.conferir(true);
      if (gestor) this.seguir(gestor);
    } catch (e) {
      this.falha.set(problemaDe(e).detail ?? 'Algo deu errado. Tente de novo.');
    }
  }

  protected seguir(gestor: GestorRh) {
    const voltar = this.voltar();
    // /portal-gestor/demo (ou o número antigo, /portal-gestor/1), com ou sem ?aba=.
    const pedida = voltar?.match(/^\/portal-gestor\/([\w-]+)(?:[?#].*)?$/)?.[1];
    if (voltar && pedida && gestor.empresas.some((e) => e.codigo === pedida || String(e.id) === pedida)) {
      void this.router.navigateByUrl(voltar, { replaceUrl: true });
    } else if (gestor.empresas.length === 1) {
      void this.router.navigate(rotaDaEmpresa(gestor.empresas[0]), { replaceUrl: true });
    }
  }

  protected async sair() {
    await this.sessao.sair();
  }
}
