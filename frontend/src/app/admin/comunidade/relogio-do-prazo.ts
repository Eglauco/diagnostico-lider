import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';

import { tempo } from './dados-do-painel-da-comunidade';

/** De quanto em quanto tempo o relógio anda (ms). */
const PASSO = 30_000;

/**
 * O relógio do prazo de uma denúncia ou contestação: o anel mostra quanto do prazo ainda resta e o texto diz quanto falta
 * ("faltam 1 h 20 min"). Com menos de 2 horas (ou menos de um quarto do prazo), fica em âmbar; vencido, em vermelho, com
 * há quanto tempo ("prazo vencido há 15 min"). Anda sozinho, de 30 em 30 segundos.
 */
@Component({
  selector: 'app-relogio-do-prazo',
  host: {
    class: 'flex items-center gap-3',
    '[class.apertado]': 'apertado()',
    '[class.vencido]': 'vencido()',
  },
  styles: `
    svg {
      flex: none;
    }
    .trilha {
      fill: none;
      stroke: var(--color-linha);
      stroke-width: 5;
    }
    .resta {
      fill: none;
      stroke: var(--color-abeto);
      stroke-width: 5;
      stroke-linecap: round;
    }
    :host(.apertado) .resta {
      stroke: var(--color-plato);
    }
    :host(.vencido) .trilha {
      stroke: var(--color-travada);
    }
    .faltam {
      font-size: 16px;
      font-weight: 700;
      line-height: 1.2;
    }
    :host(.apertado) .faltam {
      color: #7a4d00;
    }
    :host(.vencido) .faltam {
      color: #a52b40;
    }
    .prazo {
      color: var(--color-abeto-2);
      font-size: 13.5px;
      line-height: 1.3;
    }
  `,
  template: `
    <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
      <circle class="trilha" cx="22" cy="22" r="18" />
      @if (!vencido()) {
        <circle
          class="resta"
          cx="22"
          cy="22"
          r="18"
          pathLength="100"
          [attr.stroke-dasharray]="resta() + ' 100'"
          transform="rotate(-90 22 22)"
        />
      }
    </svg>
    <span class="min-w-0">
      <span class="faltam block">{{ texto() }}</span>
      <span class="prazo block"
        >prazo de {{ prazoEmHoras() }} h{{ detalhe() ? ' · ' + detalhe() : '' }}</span
      >
    </span>
  `,
})
export class RelogioDoPrazo {
  /** O fim do prazo (ISO). */
  readonly prazo = input.required<string>();
  /** Quando o prazo começou a contar (ISO): a denúncia ou a contestação chegou. */
  readonly inicio = input.required<string>();
  /** O que vem depois do prazo ("recebida hoje, 13:12"). */
  readonly detalhe = input<string>('');

  private readonly agora = signal(Date.now());

  /** O prazo inteiro, em horas (2, 6 ou 24). */
  protected readonly prazoEmHoras = computed(() => {
    const ms = Date.parse(this.prazo()) - Date.parse(this.inicio());
    return Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / 3_600_000)) : 24;
  });
  /** Quanto falta, em minutos (negativo: vencido). */
  private readonly faltam = computed(() => {
    const ms = Date.parse(this.prazo()) - this.agora();
    return Number.isFinite(ms) ? Math.floor(ms / 60_000) : 0;
  });
  protected readonly vencido = computed(() => this.faltam() < 0);
  protected readonly texto = computed(() =>
    this.vencido() ? `prazo vencido há ${tempo(-this.faltam())}` : `faltam ${tempo(this.faltam())}`,
  );
  /** A parte do anel ainda cheia (de 0 a 100). */
  protected readonly resta = computed(() =>
    Math.max(2, Math.min(100, (this.faltam() / (this.prazoEmHoras() * 60)) * 100)),
  );
  protected readonly apertado = computed(
    () =>
      !this.vencido() &&
      (this.faltam() <= 120 || this.faltam() / (this.prazoEmHoras() * 60) <= 0.25),
  );

  constructor() {
    const relogio = setInterval(() => this.agora.set(Date.now()), PASSO);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));
  }
}
