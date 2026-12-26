import { Component, input } from '@angular/core';

/** A marca Liderança Adulta: as duas curvas do ícone do app (a carreira e a próxima subida) e o nome. */
@Component({
  selector: 'app-marca-da-lideranca',
  host: { class: 'inline-flex items-center gap-2.5' },
  template: `
    <svg
      class="shrink-0"
      [attr.width]="tamanho()"
      [attr.height]="tamanho() * 0.8"
      viewBox="10 18 80 64"
      aria-hidden="true"
      focusable="false"
    >
      <path
        [attr.d]="primeira"
        fill="none"
        stroke="currentColor"
        stroke-opacity="0.4"
        stroke-width="8"
        stroke-linecap="round"
      />
      <path
        [attr.d]="proxima"
        fill="none"
        style="stroke: var(--color-brasa)"
        stroke-width="9.5"
        stroke-linecap="round"
      />
    </svg>
    <span class="display text-[19px] leading-none font-bold whitespace-nowrap" [class]="nome()"
      >Liderança Adulta</span
    >
  `,
})
export class MarcaDaLideranca {
  readonly tamanho = input(34);
  /** Classes do nome, para escondê-lo (só para os olhos) quando falta espaço. */
  readonly nome = input('');

  // As mesmas contas de compartilhado/curva-carreira.ts, já desenhadas (é o caminho do ícone do app).
  protected readonly primeira = PRIMEIRA;
  protected readonly proxima = PROXIMA;
}

const PRIMEIRA =
  'M15.0 74.6L17.5 73.9L20.0 73.0L22.5 71.7L25.0 70.0L27.5 67.7L30.0 64.8L32.5 61.4L35.0 57.6L37.5 53.7L40.0 49.9L42.5 46.6L45.0 43.8L47.5 41.6L50.0 40.0L52.5 38.8L55.0 37.9L57.5 37.3L60.0 36.9L62.5 36.7L65.0 36.8L67.5 37.5L70.0 38.5L72.5 39.9L75.0 41.7L77.5 43.9L80.0 46.5L82.5 49.5L85.0 52.8';
const PROXIMA =
  'M53.5 53.0L55.5 52.6L57.4 52.0L59.4 51.2L61.4 50.1L63.3 48.7L65.3 47.0L67.3 44.9L69.3 42.6L71.2 40.1L73.2 37.7L75.2 35.4L77.1 33.4L79.1 31.7L81.1 30.4L83.0 29.4L85.0 28.7';
