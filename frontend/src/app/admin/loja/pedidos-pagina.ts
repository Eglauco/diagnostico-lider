import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { Icone, NomeDoIcone } from '../../portal/icone';
import { COR_DA_STORE } from '../../portal/loja/dados-da-loja';
import { LojaAbas } from './loja-abas';
import { PedidoDetalhe } from './pedido-detalhe';
import { diaEHora, FiltroDaFila, PedidoNaFila, PedidosDaLojaApi, ResumoDaLoja, situacaoDoPedido } from './pedidos-api';

const FILTROS: { id: FiltroDaFila; nome: string }[] = [
  { id: 'aguardando', nome: 'Aguardando confirmação' },
  { id: 'andamento', nome: 'Em andamento' },
  { id: 'concluidos', nome: 'Concluídos' },
  { id: 'desfeitos', nome: 'Cancelados e recusados' },
  { id: 'todos', nome: 'Todos' },
];

/**
 * Loja › Pedidos: o resumo (o que espera a equipe, o que está em andamento, os créditos em aberto), a chave
 * geral dos pedidos, e a fila com filtro por situação, busca (número, líder, e-mail, item ou empresa) e item.
 * Cada pedido abre o detalhe com as ações (?pedido=). A planilha da fila filtrada leva o endereço completo
 * para quem entrega.
 */
@Component({
  selector: 'app-pedidos-da-store-pagina',
  imports: [Icone, LojaAbas, PedidoDetalhe],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './loja.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-loja-abas atual="pedidos" />

      <div class="mt-6 max-w-2xl">
        <p class="rotulo-secao">Portal do Líder</p>
        <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Loja</h1>
        <p class="mt-3 text-[16px] leading-snug text-abeto-2">
          Os pedidos dos líderes, do começo à entrega. Os itens físicos, os de 1.200 créditos ou mais e o primeiro pedido de cada
          pessoa esperam a sua confirmação; o resto anda sozinho.
        </p>
      </div>

      @if (resumo(); as r) {
        <dl class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div class="cartao kpi">
            <dt>Aguardando confirmação</dt>
            <dd [class.kpi-alerta]="r.aguardando > 0">{{ numero(r.aguardando) }}</dd>
          </div>
          <div class="cartao kpi">
            <dt>Em andamento</dt>
            <dd>{{ numero(r.emAndamento) }}</dd>
          </div>
          <div class="cartao kpi">
            <dt>Concluídos no mês</dt>
            <dd>{{ numero(r.concluidosNoMes) }}</dd>
            <p>{{ numero(r.trocadosNoMes) }} créditos usados no mês</p>
          </div>
          <div class="cartao kpi">
            <dt>Créditos em aberto</dt>
            <dd>{{ numero(r.passivo) }}</dd>
            <p>{{ numero(r.itensPublicados) }} itens publicados{{ r.esgotados ? ', ' + numero(r.esgotados) + ' esgotados' : '' }}</p>
          </div>
        </dl>

        <!-- A chave geral: sem ela, ninguém faz pedidos. -->
        <section class="cartao mt-4 p-5 sm:p-6" aria-labelledby="titulo-chave">
          <div class="flex items-start gap-3.5">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h2 id="titulo-chave" class="text-[17px] leading-snug font-semibold">Pedidos na Loja (chave geral)</h2>
                <span
                  class="inline-flex min-h-7 items-center rounded-full px-2.5 text-[13px] font-semibold"
                  [class]="r.trocasLigadas ? 'bg-ascensao-suave text-[#17714A]' : 'bg-nevoa-2 text-abeto-2 ring-1 ring-linha'"
                >
                  {{ r.trocasLigadas ? 'Ligada' : 'Desligada' }}
                </span>
              </div>
              <p class="mt-1 max-w-3xl text-[14px] text-abeto-2">
                @if (r.trocasLigadas) {
                  Os líderes sem empresa fazem pedidos; nas empresas, só onde a chave da empresa também está ligada (na aba Desenvolvimento
                  de cada empresa). Nas outras, os líderes juntam créditos e veem o catálogo, mas ainda não fazem pedidos.
                } @else {
                  Ninguém faz pedidos. Os líderes continuam juntando créditos e veem o catálogo para consulta.
                }
                @if (r.alteradaPor && r.alteradaEm) {
                  <span class="block mt-1">Mudada por {{ r.alteradaPor }} em {{ diaEHora(r.alteradaEm) }}.</span>
                }
              </p>
            </div>
            <button
              type="button"
              role="switch"
              class="chave-geral relative inline-flex min-h-12 min-w-16 shrink-0 cursor-pointer items-center justify-center"
              [attr.aria-checked]="r.trocasLigadas"
              aria-labelledby="titulo-chave"
              (click)="pedirChave(!r.trocasLigadas)"
            >
              <span class="relative block h-8 w-[52px] rounded-full transition-colors" [class]="r.trocasLigadas ? 'bg-ascensao' : 'bg-abeto-3'" aria-hidden="true">
                <span class="absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform" [class.translate-x-5]="r.trocasLigadas"></span>
              </span>
            </button>
          </div>
        </section>
      } @else if (erroDoResumo()) {
        <div class="bloco mt-6" role="alert">
          <p class="text-[16px] font-semibold">Não deu para carregar o resumo da Loja.</p>
          <button type="button" class="botao-pequeno mt-3" (click)="carregarResumo()">Tentar de novo</button>
        </div>
      }

      <!-- A fila. -->
      <section class="mt-10" aria-labelledby="titulo-fila">
        <h2 id="titulo-fila" class="bloco-titulo">Pedidos</h2>
        <div class="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0" role="group" aria-label="Mostrar">
          @for (f of filtros; track f.id) {
            <button type="button" class="chip" [attr.aria-pressed]="filtro() === f.id" (click)="escolherFiltro(f.id)">
              {{ f.nome }}
              @if (contagem(f.id); as n) {
                <span class="contagem">{{ numero(n) }}</span>
              }
            </button>
          }
        </div>

        <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div class="sm:flex-1">
            <label for="busca-pedidos" class="sr-only">Buscar por número, líder, e-mail, item ou empresa</label>
            <input
              id="busca-pedidos"
              class="campo min-h-12!"
              type="search"
              enterkeyhint="search"
              autocomplete="off"
              placeholder="Buscar por número, líder ou item"
              [value]="busca()"
              (input)="buscar($any($event.target).value)"
            />
          </div>
          @if (itens().length) {
            <div class="sm:w-64">
              <label for="item-pedidos" class="sr-only">Mostrar o item</label>
              <select #campoItem id="item-pedidos" class="campo min-h-12!" (change)="escolherItem(campoItem.value)">
                <option value="" [selected]="!item()">Todos os itens</option>
                @for (i of itens(); track i.id) {
                  <option [value]="i.id" [selected]="item() === i.id">{{ i.nome }}</option>
                }
              </select>
            </div>
          }
          <a class="botao-pequeno shrink-0" [href]="planilha()" download>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" stroke-linecap="round" stroke-linejoin="round" /></svg>
            Baixar planilha (Excel)
          </a>
        </div>

        @if (carregando() && !lista().length) {
          <div class="grid place-items-center py-16" aria-busy="true">
            <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
            <span class="sr-only">Carregando os pedidos…</span>
          </div>
        } @else if (erroDaFila(); as e) {
          <div class="bloco mt-4" role="alert">
            <p class="text-[16px] font-semibold">{{ e }}</p>
            <button type="button" class="botao-pequeno mt-3" (click)="carregarFila()">Tentar de novo</button>
          </div>
        } @else if (!lista().length) {
          <div class="bloco mt-4 text-center">
            <p class="text-[16px] font-semibold">{{ vazio() }}</p>
            @if (busca() || item()) {
              <p class="ajuda mt-1">Nada com esta busca. Limpe a busca ou escolha outro item.</p>
            }
          </div>
        } @else {
          <p class="ajuda mt-4" aria-live="polite">{{ lista().length === 1 ? '1 pedido' : numero(lista().length) + ' pedidos' }}</p>
          <ul class="mt-2 grid gap-2">
            @for (p of lista(); track p.numero) {
              @let s = situacao(p);
              <li>
                <button type="button" class="pedido-linha" [attr.aria-label]="rotuloDaLinha(p)" (click)="abrir(p.numero)">
                  <span class="icone-item" [style.--cor]="corDaStore" aria-hidden="true">
                    <app-icone [nome]="iconeDe(p)" [tamanho]="22" />
                  </span>
                  <span class="min-w-0">
                    <span class="block truncate text-[15.5px] font-semibold">{{ p.item }}</span>
                    <span class="block truncate text-[13.5px] text-abeto-2">
                      {{ p.lider }}{{ p.empresa ? ' · ' + p.empresa : '' }} · nº {{ p.numero }} · {{ diaEHora(p.feitoEm) }}
                    </span>
                    @if (p.escolha || p.cidade) {
                      <span class="block truncate text-[13.5px] text-abeto-2">{{ detalheDaLinha(p) }}</span>
                    }
                    <span class="mt-1.5 inline-flex min-h-7 items-center rounded-full px-2.5 text-[12.5px] font-semibold whitespace-nowrap sm:hidden" [class]="s.classe">{{ s.texto }}</span>
                  </span>
                  <span class="flex flex-col items-end gap-1.5 self-start sm:self-center">
                    <span class="hidden min-h-7 items-center rounded-full px-2.5 text-[12.5px] font-semibold whitespace-nowrap sm:inline-flex" [class]="s.classe">{{ s.texto }}</span>
                    <span class="text-[14px] font-semibold tabular-nums">{{ numero(p.preco) }}</span>
                    <span class="-mt-1.5 text-[12px] text-abeto-2">créditos</span>
                  </span>
                </button>
              </li>
            }
          </ul>
        }
      </section>
    </main>

    @if (pedido(); as n) {
      <app-pedido-detalhe [numeroDoPedido]="n" (fechou)="fechar()" (mudou)="recarregar()" />
    }

    <!-- Confirmar a chave geral. -->
    <dialog #dialogoChave class="dialogo" aria-labelledby="chave-titulo">
      <div class="dialogo-corpo">
        <h2 id="chave-titulo" class="display text-[24px] leading-tight font-bold">
          {{ novaChave() ? 'Ligar os pedidos na Loja?' : 'Desligar os pedidos na Loja?' }}
        </h2>
        <p class="mt-2 text-[15px] text-abeto-2">
          @if (novaChave()) {
            Os líderes sem empresa passam a fazer pedidos na hora. Nas empresas, os pedidos abrem só onde a chave da empresa também estiver
            ligada; nas outras, os líderes continuam juntando créditos e veem o catálogo.
          } @else {
            Ninguém faz pedidos até você ligar de novo, mas os líderes continuam juntando créditos. Os pedidos já feitos seguem
            normalmente.
          }
        </p>
        @if (erroDaChave(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <button type="button" class="botao-primario" [attr.aria-busy]="mudandoChave()" [disabled]="mudandoChave()" (click)="mudarChave()">
            {{ novaChave() ? 'Ligar os pedidos' : 'Desligar os pedidos' }}
          </button>
          <button type="button" class="botao-secundario" (click)="dialogoChave.close()">Voltar</button>
        </div>
      </div>
    </dialog>
  `,
})
export class PedidosDaStorePagina {
  private readonly api = inject(PedidosDaLojaApi);
  private readonly router = inject(Router);
  protected readonly dialogoChave = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoChave');

  /** ?pedido=: o pedido aberto (o "voltar" do navegador fecha). */
  readonly pedido = input<string | undefined>();

  protected readonly numero = numero;
  protected readonly diaEHora = diaEHora;
  protected readonly situacao = situacaoDoPedido;
  protected readonly filtros = FILTROS;
  /** O tom do ícone de cada pedido: a Loja tem uma cor só. */
  protected readonly corDaStore = COR_DA_STORE;

  protected readonly resumo = signal<ResumoDaLoja | null>(null);
  protected readonly erroDoResumo = signal(false);
  protected readonly lista = signal<PedidoNaFila[]>([]);
  protected readonly carregando = signal(false);
  protected readonly erroDaFila = signal<string | null>(null);
  protected readonly filtro = signal<FiltroDaFila>('aguardando');
  protected readonly busca = signal('');
  protected readonly item = signal<number | null>(null);
  protected readonly itens = signal<{ id: number; nome: string }[]>([]);
  protected readonly novaChave = signal(false);
  protected readonly mudandoChave = signal(false);
  protected readonly erroDaChave = signal<string | null>(null);
  private esperaDaBusca: ReturnType<typeof setTimeout> | undefined;
  private leitura = 0;

  protected readonly planilha = computed(() => this.api.planilha(this.filtro(), this.busca(), this.item()));
  protected readonly vazio = computed(() => {
    switch (this.filtro()) {
      case 'aguardando':
        return 'Nenhum pedido esperando a sua confirmação.';
      case 'andamento':
        return 'Nenhum pedido em andamento.';
      case 'concluidos':
        return 'Nenhum pedido concluído ainda.';
      case 'desfeitos':
        return 'Nenhum pedido cancelado ou recusado.';
      default:
        return 'Nenhum pedido ainda.';
    }
  });

  constructor() {
    void this.carregarResumo();
    void this.carregarFila();
    void this.api.itens().then(
      (l) => this.itens.set(l.map((i) => ({ id: i.id, nome: i.nome }))),
      () => this.itens.set([]),
    );
  }

  protected contagem(f: FiltroDaFila): number | null {
    const r = this.resumo();
    if (!r) return null;
    if (f === 'aguardando') return r.aguardando || null;
    if (f === 'andamento') return r.emAndamento || null;
    return null;
  }

  protected async carregarResumo(): Promise<void> {
    try {
      this.resumo.set(await this.api.resumo());
      this.erroDoResumo.set(false);
    } catch {
      this.erroDoResumo.set(true);
    }
  }

  protected async carregarFila(): Promise<void> {
    const minha = ++this.leitura;
    this.carregando.set(true);
    this.erroDaFila.set(null);
    try {
      const lista = await this.api.fila(this.filtro(), this.busca(), this.item());
      if (minha === this.leitura) this.lista.set(lista);
    } catch (e) {
      if (minha === this.leitura) this.erroDaFila.set(problemaDe(e).detail ?? 'Não deu para carregar os pedidos.');
    } finally {
      if (minha === this.leitura) this.carregando.set(false);
    }
  }

  protected recarregar(): void {
    void this.carregarResumo();
    void this.carregarFila();
  }

  protected escolherFiltro(f: FiltroDaFila): void {
    this.filtro.set(f);
    this.lista.set([]);
    void this.carregarFila();
  }

  protected buscar(texto: string): void {
    this.busca.set(texto);
    clearTimeout(this.esperaDaBusca);
    this.esperaDaBusca = setTimeout(() => void this.carregarFila(), 300);
  }

  protected escolherItem(valor: string): void {
    this.item.set(valor ? Number(valor) : null);
    void this.carregarFila();
  }

  protected abrir(numero: string): void {
    void this.router.navigate([], { queryParams: { pedido: numero }, queryParamsHandling: 'merge' });
  }

  protected fechar(): void {
    void this.router.navigate([], { queryParams: { pedido: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected iconeDe(p: PedidoNaFila): NomeDoIcone {
    return p.icone as NomeDoIcone;
  }

  protected detalheDaLinha(p: PedidoNaFila): string {
    return [p.escolha, p.cidade].filter((t) => !!t).join(' · ');
  }

  protected rotuloDaLinha(p: PedidoNaFila): string {
    return `Pedido ${p.numero}: ${p.item}, de ${p.lider}. ${situacaoDoPedido(p).texto}. Abrir o pedido`;
  }

  protected pedirChave(ligar: boolean): void {
    this.novaChave.set(ligar);
    this.erroDaChave.set(null);
    this.dialogoChave().nativeElement.showModal();
  }

  protected async mudarChave(): Promise<void> {
    this.mudandoChave.set(true);
    this.erroDaChave.set(null);
    try {
      this.resumo.set(await this.api.ligarTrocas(this.novaChave()));
      this.dialogoChave().nativeElement.close();
    } catch (e) {
      this.erroDaChave.set(problemaDe(e).detail ?? 'Não deu para mudar a chave agora. Tente de novo.');
    } finally {
      this.mudandoChave.set(false);
    }
  }
}
