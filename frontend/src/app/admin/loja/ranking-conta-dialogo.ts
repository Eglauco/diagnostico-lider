import { httpResource } from '@angular/common/http';
import { afterNextRender, Component, computed, ElementRef, input, linkedSignal, output, viewChild } from '@angular/core';

import { RankingDoLider } from '../../acompanhar/desenvolvimento/ranking-e-store';
import { RankingDoLiderDetalhe } from '../../acompanhar/desenvolvimento/ranking-do-lider';
import { API_ADMIN } from '../admin-modelos';

/**
 * Uma pessoa do ranking, pela conta do portal: o mesmo conteúdo da aba Conquistas do Portal do Gestor
 * (a posição e os pontos do mês, a curva dia a dia, as conquistas, o mês a mês, os créditos e os pedidos,
 * com a escolha de cada pedido). No celular, a folha sobe do rodapé; no computador, abre no meio. As setas
 * passam para a pessoa de cima ou de baixo no ranking.
 */
@Component({
  selector: 'app-ranking-conta-dialogo',
  imports: [RankingDoLiderDetalhe],
  styleUrl: '../admin.css',
  styles: `
    .botao-redondo {
      display: grid;
      width: 48px;
      height: 48px;
      flex: none;
      place-items: center;
      border-radius: 999px;
      color: var(--color-abeto-2);
      transition: background-color 160ms, color 160ms;
    }
    .botao-redondo:hover:not(:disabled) {
      background: var(--color-nevoa);
      color: var(--color-abeto);
    }
    .botao-redondo:disabled {
      opacity: 0.3;
    }
    .botao-redondo:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: -2px;
    }
    .esqueleto {
      border-radius: 20px;
      background: linear-gradient(90deg, #fff 0%, var(--color-nevoa) 50%, #fff 100%);
      background-size: 200% 100%;
      animation: brilho 1.4s ease-in-out infinite;
    }
    @keyframes brilho {
      from {
        background-position: 100% 0;
      }
      to {
        background-position: -100% 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .esqueleto {
        animation: none;
      }
    }
  `,
  template: `
    <dialog #dialogo class="dialogo dialogo-largo dialogo-medio" aria-labelledby="conta-ranking-titulo" (close)="fechou.emit()">
      <div class="flex flex-col">
        <header class="flex items-start justify-between gap-2 border-b border-linha py-3 pr-2 pl-5 sm:py-4 sm:pr-4 sm:pl-7">
          <div class="min-w-0 pt-1">
            <p class="text-[13px] font-semibold text-abeto-2">{{ detalhe()?.grupo ?? 'Ranking' }}</p>
            <h2 id="conta-ranking-titulo" class="display mt-0.5 text-[24px] leading-tight font-bold break-words">{{ nome() }}</h2>
            @if (detalhe()?.email; as email) {
              <p class="mt-0.5 text-[14px] break-all text-abeto-2">{{ email }}</p>
            }
          </div>
          <div class="flex shrink-0 items-center">
            @if (anterior() !== null || proxima() !== null) {
              <button type="button" class="botao-redondo" [disabled]="anterior() === null" aria-label="Quem está acima no ranking" (click)="trocar.emit(anterior()!)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
              </button>
              <button type="button" class="botao-redondo" [disabled]="proxima() === null" aria-label="Quem está abaixo no ranking" (click)="trocar.emit(proxima()!)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg>
              </button>
            }
            <button type="button" class="botao-redondo" aria-label="Fechar" (click)="dialogo.close()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg>
            </button>
          </div>
        </header>

        <div class="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-nevoa-2 px-5 pt-2 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-7">
          @if (leitura.error() && !detalhe()) {
            <div class="mt-6 rounded-[20px] bg-white px-5 py-8 text-center ring-1 ring-linha/70" role="alert">
              <p class="text-[16px] font-semibold">Não deu para carregar esta pessoa.</p>
              <p class="mt-1 text-[14.5px] text-abeto-2">Confira a sua conexão e tente de novo.</p>
              <button type="button" class="botao-secundario mt-4" (click)="leitura.reload()">Tentar de novo</button>
            </div>
          } @else if (detalhe(); as d) {
            @if (leitura.error()) {
              <p class="mt-3 rounded-[16px] bg-[#FDEDEF] px-4 py-3 text-[14.5px] text-travada" role="alert">Não deu para trocar de mês agora. Tente de novo.</p>
            }
            <app-ranking-do-lider
              class="mt-3 block transition-opacity"
              [class.opacity-60]="leitura.isLoading()"
              [attr.aria-busy]="leitura.isLoading()"
              [detalhe]="d"
              (mudarMes)="mes.set($event)"
            />
          } @else {
            <div class="mt-4 space-y-3" aria-busy="true" aria-label="Carregando">
              <div class="esqueleto h-12 w-56"></div>
              <div class="esqueleto h-[140px]"></div>
              <div class="esqueleto h-[200px]"></div>
              <div class="esqueleto h-[240px]"></div>
            </div>
          }
        </div>
      </div>
    </dialog>
  `,
})
export class RankingContaDialogo {
  readonly conta = input.required<number>();
  /** O mês em que abre (o da página); dentro do diálogo dá para escolher outro. */
  readonly mesInicial = input<string | null>(null);
  /** O nome que a lista já sabe, para o título aparecer antes da leitura chegar. */
  readonly nomeInicial = input<string | null>(null);
  /** A conta de cima e a de baixo no ranking (null: não há). */
  readonly anterior = input<number | null>(null);
  readonly proxima = input<number | null>(null);
  readonly trocar = output<number>();
  readonly fechou = output<void>();

  protected readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly mes = linkedSignal(() => this.mesInicial());
  protected readonly leitura = httpResource<RankingDoLider>(() => {
    const mes = this.mes();
    return `${API_ADMIN}/loja/ranking/contas/${this.conta()}${mes ? `?mes=${encodeURIComponent(mes)}` : ''}`;
  });
  /** O último que chegou da mesma conta: trocar de mês deixa o anterior na tela (apagado) até o novo chegar. */
  protected readonly detalhe = linkedSignal<{ conta: number; valor: RankingDoLider | undefined }, RankingDoLider | undefined>({
    source: () => ({ conta: this.conta(), valor: this.leitura.hasValue() ? this.leitura.value() : undefined }),
    computation: (novo, anterior) => novo.valor ?? (anterior && anterior.source.conta === novo.conta ? anterior.value : undefined),
  });
  protected readonly nome = computed(() => this.detalhe()?.nome ?? this.nomeInicial() ?? 'Líder');

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }
}
