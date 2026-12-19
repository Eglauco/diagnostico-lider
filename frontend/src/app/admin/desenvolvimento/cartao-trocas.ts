import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { API_ADMIN, EmpresaDetalhe } from '../admin-modelos';
import { EmpresaAtual } from '../empresa/empresa-atual';

/**
 * A chave dos pedidos da Loja para os líderes da empresa. Começa desligada: os líderes juntam créditos e veem
 * o catálogo, mas ainda não fazem pedidos. Os pedidos abrem quando esta chave e a chave geral da Loja (no painel,
 * Loja › Pedidos) estão ligadas.
 */
@Component({
  selector: 'app-cartao-trocas',
  host: { class: 'block' },
  styleUrl: '../admin.css',
  template: `
    @if (atual.empresa.hasValue()) {
      @let e = atual.empresa.value();
      <section class="cartao mt-4 p-5 sm:p-6 lg:max-w-4xl" aria-labelledby="titulo-trocas">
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
              <path
                d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z"
                stroke-linejoin="round"
              />
              <path d="M9 8V6.5a3 3 0 0 1 6 0V8" stroke-linecap="round" />
            </svg>
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h2 id="titulo-trocas" class="text-[17px] leading-snug font-semibold">
                Pedidos na Loja
              </h2>
              <span
                class="inline-flex min-h-7 items-center rounded-full px-2.5 text-[13px] font-semibold"
                [class]="
                  ligado()
                    ? 'bg-ascensao-suave text-[#17714A]'
                    : 'bg-nevoa-2 text-abeto-2 ring-1 ring-linha'
                "
              >
                {{ ligado() ? 'Ligados' : 'Desligados' }}
              </span>
            </div>
            <p class="mt-1 max-w-3xl text-[14px] text-abeto-2">
              @if (ligado()) {
                Os líderes da {{ e.nome }} usam os créditos para pedir itens da Loja quando a chave geral
                também está ligada. A empresa acompanha os pedidos de cada líder no Portal do Gestor,
                sem ver endereço, pergunta ou dedicatória.
              } @else {
                Os líderes da {{ e.nome }} juntam créditos e veem o catálogo, mas ainda não fazem pedidos.
                Ligue quando a empresa autorizar os pedidos.
              }
            </p>
          </div>
          <button
            type="button"
            role="switch"
            class="chave-trocas relative inline-flex min-h-12 min-w-16 shrink-0 cursor-pointer items-center justify-center"
            [attr.aria-checked]="ligado()"
            aria-labelledby="titulo-trocas"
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
    .chave-trocas:focus-visible {
      outline: 3px solid var(--color-brasa);
      outline-offset: 2px;
      border-radius: 999px;
    }
    .chave-trocas:disabled {
      cursor: progress;
      opacity: 0.7;
    }
  `,
})
export class CartaoTrocas {
  private readonly http = inject(HttpClient);
  protected readonly atual = inject(EmpresaAtual);

  /** A escolha enquanto o servidor guarda (nula: vale a da empresa). */
  private readonly escolhido = signal<boolean | null>(null);
  protected readonly ligado = computed(
    () =>
      this.escolhido() ??
      (this.atual.empresa.hasValue() ? this.atual.empresa.value().trocasLigadas : false),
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
        this.http.put<EmpresaDetalhe>(`${API_ADMIN}/empresas/${id}/trocas`, { ligadas: ligado }),
      );
      this.atual.empresa.set(empresa);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para mudar a chave agora. Tente de novo.');
    } finally {
      this.escolhido.set(null);
      this.salvando.set(false);
    }
  }
}
