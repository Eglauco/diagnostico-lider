import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { API_ADMIN, EmpresaDetalhe } from '../admin-modelos';
import { EmpresaAtual } from '../empresa/empresa-atual';

/**
 * A chave do ranking da empresa no Portal do Líder. Começa desligada: os líderes já juntam pontos e
 * créditos, mas só veem o Top 10 e a própria posição depois que a equipe do painel liga.
 */
@Component({
  selector: 'app-cartao-ranking',
  host: { class: 'block' },
  styleUrl: '../admin.css',
  template: `
    @if (atual.empresa.hasValue()) {
      @let e = atual.empresa.value();
      <section class="cartao mt-4 p-5 sm:p-6 lg:max-w-4xl" aria-labelledby="titulo-ranking">
        <div class="flex items-start gap-3.5">
          <span
            class="grid size-11 shrink-0 place-items-center rounded-2xl bg-nevoa text-abeto"
            aria-hidden="true"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
            >
              <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" stroke-linejoin="round" />
              <path
                d="M7 6H4.5v1.5A3.5 3.5 0 0 0 8 11M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11"
                stroke-linecap="round"
              />
            </svg>
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h2 id="titulo-ranking" class="text-[17px] leading-snug font-semibold">
                Ranking no Portal do Líder
              </h2>
              <span
                class="inline-flex min-h-7 items-center rounded-full px-2.5 text-[13px] font-semibold"
                [class]="
                  ligado()
                    ? 'bg-ascensao-suave text-[#17714A]'
                    : 'bg-nevoa-2 text-abeto-2 ring-1 ring-linha'
                "
              >
                {{ ligado() ? 'Ligado' : 'Desligado' }}
              </span>
            </div>
            <p class="mt-1 max-w-3xl text-[14px] text-abeto-2">
              @if (ligado()) {
                Os líderes da {{ e.nome }} veem o Top 10 do mês e a própria posição. No Top 10, o
                nome aparece só de quem escolheu mostrar; os outros aparecem como "Líder da
                {{ e.nome }}". No Portal do Gestor, a empresa vê o ranking completo, com todos os
                nomes.
              } @else {
                Os líderes da {{ e.nome }} já juntam pontos e créditos, mas não veem o Top 10 nem a
                própria posição. Ligue quando a empresa aprovar o ranking entre os líderes dela.
              }
            </p>
          </div>
          <button
            type="button"
            role="switch"
            class="chave-ranking relative inline-flex min-h-12 min-w-16 shrink-0 cursor-pointer items-center justify-center"
            [attr.aria-checked]="ligado()"
            aria-labelledby="titulo-ranking"
            [attr.aria-busy]="salvando()"
            [disabled]="salvando()"
            (click)="alternar(!ligado())"
          >
            <span
              class="relative block h-8 w-[52px] rounded-full transition-colors"
              [class]="ligado() ? 'bg-ascensao' : 'bg-abeto-3'"
              aria-hidden="true"
            >
              <span
                class="absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform"
                [class.translate-x-5]="ligado()"
              ></span>
            </span>
          </button>
        </div>
        @if (erro(); as mensagem) {
          <p
            class="aparecer mt-4 rounded-2xl bg-[#FDEDEF] px-4 py-3 text-[15px] text-travada"
            role="alert"
          >
            {{ mensagem }}
          </p>
        }
      </section>
    }
  `,
  styles: `
    .chave-ranking:focus-visible {
      outline: 3px solid var(--color-brasa);
      outline-offset: 2px;
      border-radius: 999px;
    }
    .chave-ranking:disabled {
      cursor: progress;
      opacity: 0.7;
    }
  `,
})
export class CartaoRanking {
  private readonly http = inject(HttpClient);
  protected readonly atual = inject(EmpresaAtual);

  /** A escolha enquanto o servidor guarda (nula: vale a da empresa). */
  private readonly escolhido = signal<boolean | null>(null);
  protected readonly ligado = computed(
    () =>
      this.escolhido() ??
      (this.atual.empresa.hasValue() ? this.atual.empresa.value().rankingLigado : false),
  );
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected async alternar(ligado: boolean): Promise<void> {
    const id = this.atual.id();
    if (!id) return;
    this.erro.set(null);
    this.escolhido.set(ligado);
    this.salvando.set(true);
    try {
      const empresa = await firstValueFrom(
        this.http.put<EmpresaDetalhe>(`${API_ADMIN}/empresas/${id}/ranking`, { ligado }),
      );
      this.atual.empresa.set(empresa);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para mudar o ranking agora. Tente de novo.');
    } finally {
      this.escolhido.set(null);
      this.salvando.set(false);
    }
  }
}
