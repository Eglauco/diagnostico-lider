import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { diaPorExtenso, faixa, maiuscula, quantoFalta } from '../../portal/loja/encontros';
import { FolhaDaData } from '../../portal/loja/folha-da-data';
import { DataDialogo } from './data-dialogo';
import { EncontroDetalhe } from './encontro-detalhe';
import {
  EncontroNoPainel,
  EncontrosApi,
  salaDoEncontro,
  semASala,
  situacaoDoEncontro,
  terminou,
  vagasDoEncontro,
} from './encontros-api';
import { ItemNaLista, ItensApi } from './itens-api';
import { ItemSituacao } from './item-situacao';
import { LojaAbas } from './loja-abas';
import { PedidosDaLojaApi } from './pedidos-api';

interface Linha {
  e: EncontroNoPainel;
  inicio: Date;
  /** "das 19h às 20h · É amanhã". */
  hora: string;
  vagas: string;
  /** Quanto da turma já está ocupado, em % (nulo: sem limite). */
  ocupacao: number | null;
  situacao: { texto: string; classe: string };
  sala: { texto: string; classe: string } | null;
  /** "terça, 5 de janeiro": a folha do calendário é desenho, e o leitor de tela lê este texto. */
  dia: string;
}

interface Pendencia {
  opcao: number;
  texto: string;
  quando: string;
  botao: string;
}

const MES = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

/**
 * Loja › Encontros: a agenda dos encontros ao vivo. No alto, o que espera a equipe (o link da sala que falta, os pedidos
 * a confirmar); depois, os próximos por mês, os temas sem data com quantas pessoas pediram "Avise-me", e os que já
 * passaram. Cada encontro abre com quem vai (?encontro=). O aviso a quem tem vaga é sempre do servidor.
 */
@Component({
  selector: 'app-encontros-pagina',
  imports: [DataDialogo, EncontroDetalhe, FolhaDaData, ItemSituacao, LojaAbas, RouterLink],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './loja.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-loja-abas atual="encontros" />

      <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div class="max-w-2xl">
          <p class="rotulo-secao">Loja do Portal do Líder</p>
          <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Encontros</h1>
          <p class="mt-3 text-[16px] leading-snug text-abeto-2">
            Os encontros ao vivo que os líderes pedem com os créditos. O convite da agenda, o link
            da sala um dia antes e qualquer mudança de data vão sozinhos para quem tem vaga.
          </p>
        </div>
        <div class="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
          <a
            class="botao-secundario"
            routerLink="/administrador/loja/itens"
            [queryParams]="{ novo: 'encontro' }"
            >Novo tema</a
          >
          <button
            type="button"
            class="botao-primario"
            [disabled]="!temas().length"
            (click)="marcar()"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" stroke-linecap="round" />
            </svg>
            Nova data
          </button>
        </div>
      </div>

      @if (fechada()) {
        <p class="mt-6 rounded-2xl bg-[#FBF0DC] px-4 py-3 text-[15px] leading-snug text-[#6b4300]">
          Os pedidos na Loja estão desligados: os líderes veem os encontros, mas ninguém consegue
          reservar uma vaga.
          <a
            class="inline-flex min-h-12 items-center font-semibold underline underline-offset-2 sm:min-h-0"
            routerLink="/administrador/loja"
            >Abrir a chave geral</a
          >
        </p>
      }
      @if (aviso(); as a) {
        <p
          class="mt-6 rounded-2xl bg-ascensao-suave px-4 py-3 text-[15px] text-[#17714A]"
          role="status"
        >
          {{ a }}
        </p>
      }

      @if (agenda.isLoading() && !agenda.hasValue()) {
        <div class="mt-10 grid place-items-center py-16" aria-busy="true">
          <span
            class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
            aria-hidden="true"
          ></span>
          <span class="sr-only">Carregando os encontros…</span>
        </div>
      } @else if (agenda.error()) {
        <div class="bloco mt-8" role="alert">
          <p class="text-[16px] font-semibold">Não deu para carregar os encontros.</p>
          <p class="ajuda mt-1">{{ erroAoCarregar() }}</p>
          <button type="button" class="botao-pequeno mt-3" (click)="agenda.reload()">
            Tentar de novo
          </button>
        </div>
      } @else {
        @if (pendencias().length) {
          <section class="pendencias mt-8" aria-labelledby="titulo-pendencias">
            <h2 id="titulo-pendencias" class="text-[18px] font-bold">Esperando você</h2>
            <ul class="mt-2 divide-y divide-[#6b4300]/15">
              @for (p of pendencias(); track p.texto + p.opcao) {
                <li
                  class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
                >
                  <p class="text-[15.5px] leading-snug">
                    <strong class="font-semibold">{{ p.texto }}</strong>
                    <span class="block text-[14px]">{{ p.quando }}</span>
                  </p>
                  <button
                    type="button"
                    class="botao-pequeno shrink-0"
                    [attr.aria-label]="p.botao + ': ' + p.quando"
                    (click)="abrir(p.opcao)"
                  >
                    {{ p.botao }}
                  </button>
                </li>
              }
            </ul>
          </section>
        }

        <section class="mt-10" aria-labelledby="titulo-proximos">
          <h2 id="titulo-proximos" class="bloco-titulo">Próximos encontros</h2>
          @for (m of meses(); track m.mes) {
            <h3 class="titulo-bloco mt-5">{{ m.mes }}</h3>
            <ul class="mt-2 grid gap-2">
              @for (l of m.linhas; track l.e.opcao) {
                <li>
                  <button type="button" class="encontro" (click)="abrir(l.e.opcao)">
                    <app-folha-da-data class="folha" [data]="l.inicio" />
                    <span class="foto" aria-hidden="true">
                      @if (l.e.miniatura; as src) {
                        <img
                          [src]="src"
                          alt=""
                          loading="lazy"
                          decoding="async"
                          width="96"
                          height="72"
                        />
                      }
                    </span>
                    <span class="texto">
                      <span class="nome">{{ l.e.item }}</span>
                      <span class="hora"
                        ><span class="sr-only">{{ l.dia }}, </span>{{ l.hora }}</span
                      >
                    </span>
                    <span class="vagas">
                      @if (l.ocupacao !== null) {
                        <span class="trilho"><span [style.width.%]="l.ocupacao"></span></span>
                      }
                      <span class="tabular-nums">{{ l.vagas }}</span>
                    </span>
                    <span class="marcas">
                      <span class="marca" [class]="l.situacao.classe">{{ l.situacao.texto }}</span>
                      @if (l.sala; as s) {
                        <span class="marca" [class]="s.classe">{{ s.texto }}</span>
                      }
                    </span>
                  </button>
                </li>
              }
            </ul>
          } @empty {
            <div class="bloco mt-4 text-center">
              <p class="text-[16px] font-semibold">Nenhum encontro marcado</p>
              <p class="ajuda mt-1">
                Marque a primeira data: quem pediu “Avise-me” fica sabendo na mesma hora.
              </p>
            </div>
          }
        </section>

        @if (semData().length) {
          <section class="mt-12" aria-labelledby="titulo-sem-data">
            <h2 id="titulo-sem-data" class="bloco-titulo">Temas sem data</h2>
            <p class="ajuda mt-1">
              Na Loja, eles aparecem em “Próximos temas”, com o botão “Avise-me”. Os mais pedidos
              vêm primeiro.
            </p>
            <ul class="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-3">
              @for (i of semData(); track i.id) {
                <li class="tema">
                  <span class="foto grande" aria-hidden="true">
                    @if (i.miniatura; as src) {
                      <img
                        [src]="src"
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width="96"
                        height="72"
                      />
                    }
                  </span>
                  <span class="min-w-0">
                    <a
                      class="nome hover:underline"
                      [routerLink]="['/administrador/loja/itens', i.id]"
                      >{{ i.nome }}</a
                    >
                    @if (i.situacao === 'publicado') {
                      <span class="hora" [class.pedido]="i.avisos > 0">{{ pediram(i) }}</span>
                    } @else {
                      <app-item-situacao class="mt-1.5 block" [situacao]="i.situacao" />
                    }
                  </span>
                  <button
                    type="button"
                    class="botao-pequeno"
                    [attr.aria-label]="'Marcar data para ' + i.nome"
                    (click)="marcar(i)"
                  >
                    Marcar data
                  </button>
                </li>
              }
            </ul>
          </section>
        }

        @if (passados().length) {
          <section class="mt-12" aria-labelledby="titulo-passados">
            <h2 id="titulo-passados" class="bloco-titulo">Passados e cancelados</h2>
            <p class="ajuda mt-1">Os dos últimos 30 dias.</p>
            <ul class="mt-4 grid gap-2">
              @for (l of passados(); track l.e.opcao) {
                <li>
                  <button type="button" class="encontro calmo" (click)="abrir(l.e.opcao)">
                    <app-folha-da-data class="folha" [data]="l.inicio" />
                    <span class="foto" aria-hidden="true">
                      @if (l.e.miniatura; as src) {
                        <img
                          [src]="src"
                          alt=""
                          loading="lazy"
                          decoding="async"
                          width="96"
                          height="72"
                        />
                      }
                    </span>
                    <span class="texto">
                      <span class="nome">{{ l.e.item }}</span>
                      <span class="hora"
                        ><span class="sr-only">{{ l.dia }}, </span>{{ l.hora }}</span
                      >
                    </span>
                    <span class="vagas"
                      ><span class="tabular-nums">{{ l.vagas }}</span></span
                    >
                    <span class="marcas"
                      ><span class="marca" [class]="l.situacao.classe">{{
                        l.situacao.texto
                      }}</span></span
                    >
                  </button>
                </li>
              }
            </ul>
          </section>
        }
      }
    </main>

    @if (aberto(); as opcao) {
      <app-encontro-detalhe [opcao]="opcao" (fechou)="fechar()" (mudou)="recarregar()" />
    }
    <app-data-dialogo (salvou)="marcou($event.recado)" />
  `,
  styles: `
    /* A folha da data vem do portal: aqui, com a letra dos títulos do painel. */
    :host {
      --pl-fonte-titulo: var(--font-display);
    }
    .pendencias {
      padding: 18px 18px 6px;
      border-radius: 22px;
      background: #fbf0dc;
      color: #4f3200;
    }
    .encontro {
      position: relative;
      display: grid;
      grid-template-columns: 54px minmax(0, 1fr);
      grid-template-areas:
        'folha texto'
        'folha vagas'
        'folha marcas';
      gap: 8px 14px;
      width: 100%;
      padding: 14px 16px;
      border-radius: 20px;
      background: #fff;
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.7);
      text-align: left;
      transition: box-shadow 160ms;
    }
    .encontro:hover {
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
    }
    .encontro:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .encontro.calmo {
      background: var(--color-nevoa-2);
    }
    .folha {
      grid-area: folha;
      align-self: start;
    }
    .foto {
      display: none;
      grid-area: foto;
      width: 96px;
      aspect-ratio: 4 / 3;
      overflow: hidden;
      border-radius: 12px;
      background: var(--color-nevoa);
    }
    .foto img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .texto {
      display: flex;
      flex-direction: column;
      grid-area: texto;
      gap: 2px;
      min-width: 0;
    }
    .nome {
      font-family: var(--font-display);
      font-size: 18px;
      font-weight: 700;
      line-height: 1.2;
    }
    .hora {
      display: block;
      color: var(--color-abeto-2);
      font-size: 14.5px;
      line-height: 1.35;
    }
    .hora.pedido {
      color: var(--color-abeto);
      font-weight: 600;
    }
    .vagas {
      display: flex;
      flex-direction: column;
      grid-area: vagas;
      gap: 6px;
      font-size: 14px;
    }
    .trilho {
      display: block;
      width: 100%;
      max-width: 220px;
      height: 6px;
      overflow: hidden;
      border-radius: 999px;
      background: var(--color-nevoa);
    }
    .trilho span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--color-ascensao);
    }
    .marcas {
      display: flex;
      flex-wrap: wrap;
      grid-area: marcas;
      gap: 6px;
    }
    .marca {
      display: inline-flex;
      min-height: 26px;
      align-items: center;
      padding: 0 10px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 600;
      white-space: nowrap;
    }
    .tema {
      display: grid;
      grid-template-columns: 72px minmax(0, 1fr);
      align-items: center;
      gap: 12px 14px;
      padding: 14px 16px;
      border-radius: 20px;
      background: #fff;
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.7);
    }
    .tema .botao-pequeno {
      grid-column: 1 / -1;
    }
    .foto.grande {
      display: block;
      grid-area: auto;
      width: 72px;
    }
    @media (min-width: 640px) {
      .encontro {
        grid-template-columns: 54px 96px minmax(0, 1fr) auto;
        grid-template-areas:
          'folha foto texto marcas'
          'folha foto vagas marcas';
        column-gap: 18px;
      }
      .foto {
        display: block;
      }
      .folha,
      .foto,
      .marcas {
        align-self: center;
      }
      .texto {
        align-self: end;
      }
      .marcas {
        flex-direction: column;
        align-items: flex-end;
      }
    }
    @media (min-width: 1024px) {
      .encontro {
        grid-template-columns: 54px 96px minmax(0, 1fr) 220px 190px;
        grid-template-areas: 'folha foto texto vagas marcas';
        align-items: center;
      }
      .texto {
        align-self: center;
      }
    }
  `,
})
export class EncontrosPagina {
  private readonly api = inject(EncontrosApi);
  private readonly itensApi = inject(ItensApi);
  private readonly loja = inject(PedidosDaLojaApi);
  private readonly router = inject(Router);
  private readonly data = viewChild.required(DataDialogo);

  /** ?encontro=: o encontro aberto (o "voltar" do navegador fecha). */
  readonly encontro = input<string | undefined>();
  protected readonly aberto = computed(() => Number(this.encontro()) || null);

  protected readonly numero = numero;
  protected readonly agenda = resource({ loader: () => this.api.agenda() });
  private readonly itens = resource({ loader: () => this.itensApi.lista() });
  private readonly resumo = resource({ loader: () => this.loja.resumo() });
  protected readonly aviso = signal<string | null>(null);
  private readonly agora = signal(Date.now());

  protected readonly fechada = computed(
    () => this.resumo.hasValue() && !this.resumo.value().trocasLigadas,
  );
  protected readonly erroAoCarregar = computed(() =>
    this.agenda.error() ? (problemaDe(this.agenda.error()).detail ?? '') : '',
  );

  private readonly linhas = computed(() =>
    (this.agenda.hasValue() ? this.agenda.value() : []).map((e) => this.linha(e)),
  );
  private readonly proximos = computed(() =>
    this.linhas().filter((l) => !terminou(l.e, this.agora()) && !l.e.canceladaEm),
  );
  protected readonly meses = computed(() => {
    const meses: { mes: string; linhas: Linha[] }[] = [];
    for (const l of this.proximos()) {
      const mes = maiuscula(MES.format(l.inicio));
      const ultimo = meses.at(-1);
      if (ultimo?.mes === mes) ultimo.linhas.push(l);
      else meses.push({ mes, linhas: [l] });
    }
    return meses;
  });
  /** Os que já aconteceram e os cancelados, do mais novo para o mais antigo. */
  protected readonly passados = computed(() =>
    this.linhas()
      .filter((l) => terminou(l.e, this.agora()) || l.e.canceladaEm)
      .reverse(),
  );

  protected readonly temas = computed<ItemNaLista[]>(() =>
    (this.itens.hasValue() ? this.itens.value() : [])
      .filter((i) => i.encontro && i.situacao !== 'arquivado')
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
  );
  protected readonly semData = computed(() =>
    this.temas()
      .filter((i) => !i.proximaData)
      .sort((a, b) => b.avisos - a.avisos || a.preco - b.preco),
  );

  protected readonly pendencias = computed<Pendencia[]>(() => {
    const agora = this.agora();
    return this.proximos().flatMap((l) => {
      const lista: Pendencia[] = [];
      const quando = `${l.e.item}, ${l.e.quando}`;
      if (semASala(l.e, agora)) {
        lista.push({
          opcao: l.e.opcao,
          texto: 'Falta o link da sala',
          quando,
          botao: 'Pôr o link',
        });
      }
      if (l.e.aguardando) {
        const n = l.e.aguardando;
        lista.push({
          opcao: l.e.opcao,
          texto: n === 1 ? '1 pedido para confirmar' : `${numero(n)} pedidos para confirmar`,
          quando,
          botao: 'Ver quem pediu',
        });
      }
      return lista;
    });
  });

  constructor() {
    const relogio = setInterval(() => this.agora.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));
  }

  private linha(e: EncontroNoPainel): Linha {
    const agora = this.agora();
    const [inicio, fim] = [new Date(e.inicio), new Date(e.fim)];
    const futuro = !e.canceladaEm && inicio.getTime() > agora;
    const hora = faixa(inicio, fim) + (futuro ? ` · ${quantoFalta({ inicio, fim }, agora)}` : '');
    return {
      e,
      inicio,
      dia: diaPorExtenso(inicio),
      hora,
      vagas: e.canceladaEm ? 'Os créditos voltaram' : vagasDoEncontro(e),
      ocupacao:
        e.vagas === null || e.canceladaEm ? null : Math.min(100, (e.ocupadas / e.vagas) * 100),
      situacao: situacaoDoEncontro(e, agora),
      sala: salaDoEncontro(e, agora),
    };
  }

  protected pediram(i: ItemNaLista): string {
    if (!i.avisos) return 'Ninguém pediu ainda';
    return i.avisos === 1
      ? '1 pessoa quer saber da data'
      : `${numero(i.avisos)} pessoas querem saber da data`;
  }

  /** Uma data nova: de um tema só ("Marcar data"), ou escolhendo o tema na janela. */
  protected async marcar(i?: ItemNaLista): Promise<void> {
    this.aviso.set(null);
    if (!i) {
      this.data().abrir({ temas: this.temas() });
      return;
    }
    try {
      this.data().abrir({ item: await this.itensApi.item(i.id) });
    } catch (e) {
      this.aviso.set(problemaDe(e).detail ?? 'Não deu para abrir este tema agora. Tente de novo.');
    }
  }

  protected marcou(recado: string): void {
    this.aviso.set(recado);
    this.recarregar();
  }

  protected recarregar(): void {
    this.agora.set(Date.now());
    this.agenda.reload();
    this.itens.reload();
  }

  protected abrir(opcao: number): void {
    this.aviso.set(null);
    void this.router.navigate([], {
      queryParams: { encontro: opcao },
      queryParamsHandling: 'merge',
    });
  }

  protected fechar(): void {
    void this.router.navigate([], {
      queryParams: { encontro: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
