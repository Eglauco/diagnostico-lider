import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { faixa } from '../../portal/loja/encontros';
import { DataDialogo } from './data-dialogo';
import { EncontroDetalhe } from './encontro-detalhe';
import {
  EstadoDoEncontro,
  salaDoEncontro,
  situacaoDoEncontro,
  terminou,
  vagasDoEncontro,
} from './encontros-api';
import { DURACAO_DO_ENCONTRO, ItemNoPainel, ItensApi, OpcaoNoPainel } from './itens-api';

interface DataNaTela {
  opcao: OpcaoNoPainel;
  /** "terça, 5 de janeiro, às 19h" e "das 19h às 20h". */
  titulo: string;
  hora: string;
  vagas: string;
  situacao: { texto: string; classe: string };
  sala: { texto: string; classe: string } | null;
  passou: boolean;
}

/**
 * As datas de um encontro ao vivo, no editor do item: marcar, mudar, fechar os pedidos, ver quem vai e remover. Uma data
 * com gente inscrita não se remove: ela se cancela, em "Ver quem vai", e os créditos voltam.
 */
@Component({
  selector: 'app-opcoes-secao',
  host: { class: 'block' },
  imports: [DataDialogo, EncontroDetalhe],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css'],
  template: `
    <section class="bloco" aria-labelledby="titulo-opcoes">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-opcoes" class="bloco-titulo" tabindex="-1">Datas do encontro</h2>
        <button type="button" class="botao-pequeno" (click)="data.abrir({ item: item() })">
          <svg
            width="18"
            height="18"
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
      <p class="ajuda mt-1">
        O líder escolhe entre as datas com vaga. Os pedidos fecham uma hora antes do início (um dia
        antes, quando há uma vaga só), e quem tem vaga recebe o link da sala um dia antes.
      </p>

      <ul class="mt-4 grid gap-3">
        @for (v of proximas(); track v.opcao.id) {
          <li class="data" [class.parada]="!v.opcao.ativa || v.opcao.canceladaEm">
            <div class="min-w-0 flex-1">
              <p class="text-[16px] leading-snug font-semibold first-letter:uppercase">
                {{ v.titulo }}
              </p>
              <p class="mt-0.5 text-[14px] text-abeto-2">{{ v.hora }} · {{ v.vagas }}</p>
              @if (v.opcao.motivo; as m) {
                <p class="mt-0.5 text-[14px] break-words text-abeto-2">Motivo: {{ m }}</p>
              }
              <p class="mt-2 flex flex-wrap gap-1.5">
                <span class="marca" [class]="v.situacao.classe">{{ v.situacao.texto }}</span>
                @if (v.sala; as s) {
                  <span class="marca" [class]="s.classe">{{ s.texto }}</span>
                }
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              @if (!v.opcao.canceladaEm) {
                <button
                  type="button"
                  class="botao-pequeno"
                  [attr.data-opcao]="v.opcao.id"
                  (click)="data.abrir({ item: item(), opcao: v.opcao })"
                  [attr.aria-label]="'Mudar: ' + v.titulo"
                >
                  Mudar
                </button>
              }
              <button
                type="button"
                class="botao-pequeno"
                (click)="aberto.set(v.opcao.id)"
                [attr.aria-label]="'Ver quem vai: ' + v.titulo"
              >
                Ver quem vai
              </button>
              @if (!v.opcao.canceladaEm && v.opcao.ocupadas === 0) {
                <button
                  type="button"
                  class="botao-pequeno perigo"
                  (click)="pedirRemocao(v.opcao)"
                  [attr.aria-label]="'Remover: ' + v.titulo"
                >
                  Remover
                </button>
              }
            </div>
          </li>
        } @empty {
          <li class="rounded-2xl bg-[#FBF0DC] px-4 py-3 text-[14.5px] leading-snug text-[#6b4300]">
            Nenhuma data marcada: na Loja, este encontro aparece em “Próximos temas”, com o botão
            “Avise-me”.
          </li>
        }
      </ul>
      @if (anteriores().length) {
        <details class="anteriores">
          <summary>Já aconteceram ({{ anteriores().length }})</summary>
          <ul class="grid gap-1.5 pb-2">
            @for (v of anteriores(); track v.opcao.id) {
              <li>
                <button
                  type="button"
                  class="passado"
                  (click)="aberto.set(v.opcao.id)"
                  [attr.aria-label]="'Ver quem foi: ' + v.titulo"
                >
                  <span class="first-letter:uppercase">{{ v.titulo }}</span>
                  <span class="text-abeto-2">{{
                    v.opcao.canceladaEm ? 'Cancelado' : v.vagas
                  }}</span>
                </button>
              </li>
            }
          </ul>
        </details>
      }
      @if (erro(); as e) {
        <p class="erro-campo" role="alert">{{ e }}</p>
      }
      <p class="text-[14px] font-medium text-[#17714A]" role="status">{{ aviso() }}</p>
    </section>

    <app-data-dialogo #data (salvou)="salvou($event)" />
    @if (aberto(); as id) {
      <app-encontro-detalhe [opcao]="id" (fechou)="aberto.set(null)" (mudou)="reler()" />
    }

    <dialog
      #dialogoRemover
      class="dialogo"
      aria-labelledby="titulo-remover-opcao"
      aria-describedby="texto-remover-opcao"
      (close)="aRemover.set(null)"
    >
      <div class="dialogo-corpo">
        <h2 id="titulo-remover-opcao" class="display text-[24px] leading-tight font-bold">
          Remover esta data?
        </h2>
        @if (aRemover(); as o) {
          <p class="mt-3 text-[16px] font-semibold first-letter:uppercase">{{ o.descricao }}</p>
          <p id="texto-remover-opcao" class="ajuda mt-2">
            Ninguém tem vaga nela. A data sai da Loja, e ninguém recebe aviso.
          </p>
        }
        @if (erroDaRemocao(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogoRemover.close()">
            Voltar
          </button>
          <button
            type="button"
            class="botao-retirar"
            [disabled]="removendo()"
            [attr.aria-busy]="removendo()"
            (click)="remover()"
          >
            {{ removendo() ? 'Removendo…' : 'Remover a data' }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    .data {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 18px;
      box-shadow: inset 0 0 0 1px var(--color-linha);
    }
    @media (min-width: 640px) {
      .data {
        flex-direction: row;
        align-items: center;
      }
    }
    .data.parada {
      background: var(--color-nevoa-2);
    }
    .marca {
      display: inline-flex;
      min-height: 26px;
      align-items: center;
      padding: 0 10px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 600;
    }
    .anteriores {
      margin-top: 8px;
    }
    .anteriores summary {
      display: flex;
      min-height: 48px;
      align-items: center;
      font-size: 14.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .anteriores summary:focus-visible,
    .passado:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
      border-radius: 12px;
    }
    .passado {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 2px 16px;
      width: 100%;
      min-height: 48px;
      align-items: center;
      padding: 8px 14px;
      border-radius: 12px;
      background: var(--color-nevoa-2);
      font-size: 14.5px;
      text-align: left;
    }
  `,
})
export class OpcoesSecao {
  readonly item = input.required<ItemNoPainel>();
  readonly mudou = output<ItemNoPainel>();

  private readonly api = inject(ItensApi);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogoRemover =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRemover');

  private readonly datas = computed<DataNaTela[]>(() => {
    const agora = Date.now();
    const minutos = this.item().duracao ?? DURACAO_DO_ENCONTRO.padrao;
    return this.item()
      .opcoes.filter((o) => o.inicio)
      .map((o) => {
        const inicio = new Date(o.inicio!);
        const fim = new Date(inicio.getTime() + minutos * 60_000);
        const estado: EstadoDoEncontro = { ...o, inicio: o.inicio!, fim: fim.toISOString() };
        return {
          opcao: o,
          titulo: o.descricao,
          hora: faixa(inicio, fim),
          vagas: o.canceladaEm ? 'os créditos voltaram' : vagasDoEncontro(estado),
          situacao: situacaoDoEncontro(estado, agora),
          sala: salaDoEncontro(estado, agora),
          passou: terminou(estado, agora),
        };
      })
      .sort((a, b) => a.opcao.inicio!.localeCompare(b.opcao.inicio!));
  });
  protected readonly proximas = computed(() => this.datas().filter((d) => !d.passou));
  protected readonly anteriores = computed(() =>
    this.datas()
      .filter((d) => d.passou)
      .reverse(),
  );

  protected readonly aberto = signal<number | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal('');
  protected readonly aRemover = signal<OpcaoNoPainel | null>(null);
  protected readonly removendo = signal(false);
  protected readonly erroDaRemocao = signal<string | null>(null);

  protected salvou(r: { item: ItemNoPainel; recado: string }): void {
    this.aviso.set(r.recado);
    this.mudou.emit(r.item);
  }

  /** A janela do encontro mudou algo: o editor relê o item. */
  protected async reler(): Promise<void> {
    this.erro.set(null);
    this.aviso.set('');
    try {
      this.mudou.emit(await this.api.item(this.item().id));
    } catch (e) {
      this.erro.set(
        problemaDe(e).detail ?? 'Mudou, mas a lista não atualizou. Recarregue a página.',
      );
    }
  }

  protected pedirRemocao(o: OpcaoNoPainel): void {
    this.aRemover.set(o);
    this.erroDaRemocao.set(null);
    this.dialogoRemover().nativeElement.showModal();
  }

  protected async remover(): Promise<void> {
    const o = this.aRemover();
    if (!o || this.removendo()) return;
    this.removendo.set(true);
    this.erroDaRemocao.set(null);
    try {
      const novo = await this.api.removerOpcao(this.item().id, o.id);
      this.dialogoRemover().nativeElement.close();
      this.aviso.set('Data removida.');
      this.mudou.emit(novo);
      afterNextRender(
        {
          write: () =>
            this.host.nativeElement.querySelector<HTMLElement>('#titulo-opcoes')?.focus(),
        },
        { injector: this.injector },
      );
    } catch (e) {
      this.erroDaRemocao.set(problemaDe(e).detail ?? 'Não deu para remover. Tente de novo.');
    } finally {
      this.removendo.set(false);
    }
  }
}
