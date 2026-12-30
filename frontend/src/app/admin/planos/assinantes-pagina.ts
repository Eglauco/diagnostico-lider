import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { CortesiaDialogo } from './cortesia-dialogo';
import { FichaDoPlanoPainel } from './ficha-do-plano';
import { PlanosAbas } from './planos-abas';
import {
  dia,
  ESTADOS_DA_ASSINATURA,
  FiltroDePessoas,
  LIMITES_DOS_PLANOS,
  NumerosDosPlanos,
  PessoaNaLista,
  PlanosApi,
} from './planos-api';

const FILTROS: { id: FiltroDePessoas; nome: string; vazio: string }[] = [
  { id: 'assinando', nome: 'Assinando', vazio: 'Ninguém assina ainda.' },
  { id: 'em-atraso', nome: 'Em atraso', vazio: 'Nenhum pagamento em atraso.' },
  { id: 'cancelando', nome: 'Não renovam mais', vazio: 'Ninguém cancelou a renovação.' },
  { id: 'cortesias', nome: 'Cortesias', vazio: 'Ninguém ganhou o acesso ainda.' },
  {
    id: 'interessados',
    nome: 'Querem ser avisados',
    vazio: 'Ninguém está esperando as vendas abrirem.',
  },
  { id: 'encerradas', nome: 'Encerradas', vazio: 'Nenhuma assinatura terminou ainda.' },
  {
    id: 'nao-pagaram',
    nome: 'Não pagaram',
    vazio: 'Ninguém abriu o pagamento e saiu nos últimos 90 dias.',
  },
];

/**
 * Planos › Assinantes: quem assina, quem está em atraso, quem cancelou, as cortesias e quem pediu um aviso, com busca por nome ou
 * e-mail. Aberta uma pessoa (?conta=), o plano dela, as cobranças e o que dá para fazer.
 */
@Component({
  selector: 'app-assinantes-pagina',
  imports: [CortesiaDialogo, FichaDoPlanoPainel, PlanosAbas],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', '../loja/loja.css', './planos.css'],
  styles: `
    .pessoa {
      grid-template-columns: 44px minmax(0, 1fr);
    }
    @media (min-width: 640px) {
      .pessoa {
        grid-template-columns: 44px minmax(0, 1fr) auto;
      }
    }
    .avatar-letra {
      display: grid;
      width: 44px;
      height: 44px;
      place-items: center;
      border-radius: 999px;
      background: var(--color-nevoa);
      color: var(--color-abeto);
      font-size: 17px;
      font-weight: 700;
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:px-8">
      <app-planos-abas atual="assinantes" />

      @if (contaAberta(); as id) {
        <app-ficha-do-plano [conta]="id" (voltou)="fechar()" />
      } @else {
        <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div class="max-w-2xl">
            <p class="rotulo-secao">Planos</p>
            <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">
              Assinantes
            </h1>
            <p class="mt-3 text-[16px] leading-snug text-abeto-2">
              Abra uma pessoa para ver o plano dela, as cobranças e o histórico, cancelar a
              renovação ou devolver um pagamento.
            </p>
          </div>
          <button type="button" class="botao-primario w-full sm:w-auto" (click)="dando.set(true)">
            Dar uma cortesia
          </button>
        </div>

        <div
          class="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
          role="group"
          aria-label="Mostrar"
        >
          @for (f of filtros; track f.id) {
            <button
              type="button"
              class="chip"
              [attr.aria-pressed]="filtroAberto() === f.id"
              (click)="escolher(f.id)"
            >
              {{ f.nome }}
              @if (contagem(f.id); as n) {
                <span class="contagem">{{ numero(n) }}</span>
              }
            </button>
          }
        </div>

        <div class="mt-3 max-w-xl">
          <label for="busca-assinantes" class="sr-only">Buscar por nome ou e-mail</label>
          <input
            id="busca-assinantes"
            class="campo min-h-12!"
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            placeholder="Buscar por nome ou e-mail"
            [value]="busca()"
            (input)="buscar($any($event.target).value)"
          />
        </div>

        @if (carregando() && !pessoas().length) {
          <div class="grid place-items-center py-16" aria-busy="true">
            <span
              class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
              aria-hidden="true"
            ></span>
            <span class="sr-only">Carregando as pessoas…</span>
          </div>
        } @else if (erro() && !pessoas().length) {
          <div class="bloco mt-4" role="alert">
            <p class="text-[16px] font-semibold">{{ erro() }}</p>
            <button type="button" class="botao-pequeno mt-3" (click)="carregar()">
              Tentar de novo
            </button>
          </div>
        } @else if (!pessoas().length) {
          <div class="bloco mt-4 text-center">
            <p class="text-[16px] font-semibold">
              {{ busca().trim() ? 'Ninguém com esta busca neste filtro.' : vazio() }}
            </p>
          </div>
        } @else {
          <p class="ajuda mt-4" aria-live="polite">
            {{ total() === 1 ? '1 pessoa' : numero(total()) + ' pessoas' }}
          </p>
          <ul class="mt-2 grid gap-2">
            @for (p of pessoas(); track $index) {
              <li>
                <button
                  type="button"
                  class="pedido-linha pessoa"
                  [disabled]="p.conta === null"
                  (click)="abrir(p.conta)"
                >
                  <span class="avatar-letra" aria-hidden="true">{{
                    (p.nome ?? '?').trim().charAt(0).toUpperCase()
                  }}</span>
                  <span class="min-w-0">
                    <span class="block truncate text-[15.5px] font-semibold">{{
                      p.nome ?? 'Conta excluída'
                    }}</span>
                    @if (p.email) {
                      <span class="block truncate text-[13.5px] text-abeto-2">{{ p.email }}</span>
                    }
                    <span class="mt-0.5 block text-[14px] leading-snug text-abeto-2">{{
                      detalhe(p)
                    }}</span>
                  </span>
                  @if (p.estado; as e) {
                    <span
                      class="situacao col-start-2 mt-1.5 justify-self-start sm:col-start-3 sm:mt-0"
                      [class]="estados[e].classe"
                      >{{ estados[e].texto }}</span
                    >
                  }
                </button>
              </li>
            }
          </ul>
          @if (erro(); as e) {
            <p class="erro-campo" role="alert">{{ e }}</p>
          }
          @if (pessoas().length < total()) {
            <button
              type="button"
              class="botao-pequeno mt-4"
              [disabled]="carregando()"
              (click)="mais()"
            >
              {{ carregando() ? 'Carregando…' : 'Mostrar mais' }}
            </button>
          }
        }
      }
    </main>

    @if (dando()) {
      <app-cortesia-dialogo (fechou)="dando.set(false)" (deu)="abrir($event.conta)" />
    }
  `,
})
export class AssinantesPagina {
  private readonly api = inject(PlanosApi);
  private readonly router = inject(Router);

  /** ?conta=: a pessoa aberta. ?filtro=: a lista. */
  readonly conta = input<string | undefined>();
  readonly filtro = input<string | undefined>();

  protected readonly numero = numero;
  protected readonly filtros = FILTROS;
  protected readonly estados = ESTADOS_DA_ASSINATURA;

  protected readonly contaAberta = computed(() => Number(this.conta()) || null);
  protected readonly filtroAberto = computed<FiltroDePessoas>(
    () => FILTROS.find((f) => f.id === this.filtro())?.id ?? 'assinando',
  );
  protected readonly vazio = computed(
    () => FILTROS.find((f) => f.id === this.filtroAberto())!.vazio,
  );

  protected readonly busca = signal('');
  protected readonly pessoas = signal<PessoaNaLista[]>([]);
  protected readonly total = signal(0);
  protected readonly carregando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly dando = signal(false);
  private readonly numeros = signal<NumerosDosPlanos | null>(null);
  private esperaDaBusca: ReturnType<typeof setTimeout> | undefined;
  private leitura = 0;

  constructor() {
    // A lista abre com a página, muda com o filtro da URL e se relê ao voltar de uma pessoa.
    effect(() => {
      this.filtroAberto();
      if (this.contaAberta()) return;
      untracked(() => {
        this.pessoas.set([]);
        void this.carregar();
        void this.contar();
      });
    });
  }

  protected async carregar(pagina = 0): Promise<void> {
    const minha = ++this.leitura;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const r = await this.api.pessoas(this.filtroAberto(), this.busca(), pagina);
      if (minha !== this.leitura) return;
      this.pessoas.update((antes) => (pagina ? [...antes, ...r.pessoas] : r.pessoas));
      this.total.set(pagina && !r.pessoas.length ? this.pessoas().length : r.total);
    } catch (e) {
      if (minha === this.leitura)
        this.erro.set(problemaDe(e).detail ?? 'Não deu para carregar as pessoas.');
    } finally {
      if (minha === this.leitura) this.carregando.set(false);
    }
  }

  protected mais(): void {
    void this.carregar(Math.ceil(this.pessoas().length / LIMITES_DOS_PLANOS.porPagina));
  }

  /** Quantos há em cada filtro. Sem eles, a lista funciona igual. */
  private async contar(): Promise<void> {
    try {
      this.numeros.set((await this.api.painel()).numeros);
    } catch {
      this.numeros.set(null);
    }
  }

  protected contagem(f: FiltroDePessoas): number {
    const n = this.numeros();
    if (!n) return 0;
    switch (f) {
      case 'assinando':
        return n.assinando;
      case 'em-atraso':
        return n.emAtraso;
      case 'cancelando':
        return n.cancelando;
      case 'cortesias':
        return n.cortesias;
      case 'interessados':
        return n.interessados;
      case 'encerradas':
        return n.encerradas;
      case 'nao-pagaram':
        return n.naoPagaram;
    }
  }

  /** O que importa em cada filtro, numa linha. */
  protected detalhe(p: PessoaNaLista): string {
    const ate = dia(p.ate);
    switch (this.filtroAberto()) {
      case 'assinando':
        return `${p.preco} · desde ${dia(p.desde)}${ate ? ` · renova em ${ate}` : ''}`;
      case 'em-atraso':
        return `${p.preco} · venceu em ${ate}`;
      case 'cancelando':
        return `${p.preco} · assiste até ${ate}${p.detalhe ? ` · ${p.detalhe}` : ''}`;
      case 'encerradas':
        return `${p.preco} · terminou em ${ate}${p.detalhe ? ` · ${p.detalhe}` : ''}`;
      case 'nao-pagaram':
        return `${p.preco} · abriu o pagamento em ${dia(p.desde)}`;
      case 'cortesias':
        return `${ate ? `Até ${ate}` : 'Sem prazo'} · ${p.detalhe ?? ''}`;
      case 'interessados':
        return `Pediu em ${dia(p.desde)}${p.detalhe ? ` · queria ver ${p.detalhe}` : ''}`;
    }
  }

  protected escolher(filtro: FiltroDePessoas): void {
    void this.router.navigate([], { queryParams: { filtro }, replaceUrl: true });
  }

  protected buscar(texto: string): void {
    this.busca.set(texto);
    clearTimeout(this.esperaDaBusca);
    this.esperaDaBusca = setTimeout(() => void this.carregar(), 300);
  }

  protected abrir(conta: number | null): void {
    this.dando.set(false);
    if (conta)
      void this.router.navigate([], { queryParams: { conta }, queryParamsHandling: 'merge' });
  }

  protected fechar(): void {
    void this.router.navigate([], {
      queryParams: { conta: null },
      queryParamsHandling: 'merge',
    });
  }
}
