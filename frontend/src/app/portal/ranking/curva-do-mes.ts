import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';

const ALTURA = 156;
const TOPO = 30;
const BASE = 26;
const LADO = 6;
/** A distância da borda em que "hoje" encosta na data da ponta ("1 dez", "31 dez"). */
const PERTO = 64;
/** O espaço que "16 dias pela frente" pede. */
const DO_FUTURO = 112;

/**
 * Curva monótona (sem passar do ponto entre dois dias, como a curveMonotoneX do d3): os pontos
 * acumulados nunca descem, e a linha também não.
 */
function caminho(p: [number, number][]): string {
  const n = p.length;
  if (n < 2) return '';
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(p[i + 1][0] - p[i][0]);
    m.push((p[i + 1][1] - p[i][1]) / dx[i]);
  }
  const t = new Array<number>(n);
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d +=
      ` C${(p[i][0] + h).toFixed(1)},${(p[i][1] + t[i] * h).toFixed(1)}` +
      ` ${(p[i + 1][0] - h).toFixed(1)},${(p[i + 1][1] - t[i + 1] * h).toFixed(1)}` +
      ` ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/**
 * A sua curva do mês: os pontos acumulados dia a dia (a curva verde que sobe até o ponto, como o
 * símbolo do Alê Prates), a linha tracejada de quem está em 10º hoje e o resto do mês pela frente.
 * Passar o dedo ou o mouse mostra os pontos de cada dia.
 */
@Component({
  selector: 'app-curva-do-mes',
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + largura() + ' ' + altura"
      [attr.width]="largura()"
      [attr.height]="altura"
      role="img"
      [attr.aria-label]="resumo()"
      (pointermove)="mover($event)"
      (pointerdown)="mover($event)"
      (pointerleave)="dia.set(null)"
    >
      <defs>
        <linearGradient [attr.id]="id + '-area'" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2fcb6b" stop-opacity="0.32" />
          <stop offset="1" stop-color="#2fcb6b" stop-opacity="0" />
        </linearGradient>
      </defs>

      <!-- O resto do mês, ainda por fazer. -->
      <rect
        class="futuro"
        [attr.x]="x(hoje())"
        [attr.y]="topo"
        [attr.width]="x(diasNoMes()) - x(hoje())"
        [attr.height]="altura - topo - base"
        rx="10"
      />
      @if (cabeOFuturo()) {
        <text class="rotulo-futuro" [attr.x]="(x(hoje()) + x(diasNoMes())) / 2" [attr.y]="altura - base - 12">
          {{ diasNoMes() - hoje() }} dias pela frente
        </text>
      }

      <line class="eixo" [attr.x1]="lado" [attr.x2]="largura() - lado" [attr.y1]="altura - base" [attr.y2]="altura - base" />

      <!-- A linha de quem está em 10º hoje. -->
      @if (corte() !== null) {
        <line
          class="corte"
          [attr.x1]="lado"
          [attr.x2]="largura() - lado"
          [attr.y1]="y(corte()!)"
          [attr.y2]="y(corte()!)"
        />
        <text class="rotulo-corte" [attr.x]="largura() - lado" [attr.y]="y(corte()!) - 7" text-anchor="end">
          {{ rotuloDoCorte() }} · {{ fmt(corte()!) }}
        </text>
      }

      <path class="area" [attr.d]="area()" [attr.fill]="'url(#' + id + '-area)'" />
      <path class="linha" [attr.d]="linha()" pathLength="1" />

      <!-- Hoje: o ponto no fim da curva, com o anel da cor do cartão (separa da linha do corte). -->
      <circle class="ponto" [attr.cx]="x(hoje())" [attr.cy]="y(ultimo())" r="6" />
      @if (dia() === null) {
        <text
          class="rotulo-voce"
          [attr.x]="x(hoje())"
          [attr.y]="y(ultimo()) - 13"
          text-anchor="middle"
        >
          {{ fmt(ultimo()) }}
        </text>
      }

      @if (dia(); as d) {
        <line class="guia" [attr.x1]="x(d)" [attr.x2]="x(d)" [attr.y1]="topo - 6" [attr.y2]="altura - base" />
        <circle class="ponto-guia" [attr.cx]="x(d)" [attr.cy]="y(valor(d))" r="5" />
        <text
          class="rotulo-guia"
          [attr.x]="posicaoDoRotulo(d)"
          [attr.y]="topo - 12"
          [attr.text-anchor]="ancora(d)"
        >
          {{ d }} {{ mesCurto() }} · {{ fmt(valor(d)) }} pontos
        </text>
      }

      <!-- Nos primeiros e nos últimos dias do mês, "hoje" fica no lugar da data da ponta: as duas não cabem ali. -->
      @if (x(hoje()) >= perto) {
        <text class="rotulo-x" [attr.x]="lado" [attr.y]="altura - 6">1 {{ mesCurto() }}</text>
      }
      <text
        class="rotulo-x hoje"
        [attr.x]="x(hoje())"
        [attr.y]="altura - 6"
        [attr.text-anchor]="hoje() === diasNoMes() ? 'end' : 'middle'"
      >
        hoje
      </text>
      @if (x(hoje()) <= largura() - perto) {
        <text class="rotulo-x" [attr.x]="largura() - lado" [attr.y]="altura - 6" text-anchor="end">
          {{ diasNoMes() }} {{ mesCurto() }}
        </text>
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      touch-action: pan-y;
    }
    svg {
      display: block;
      overflow: visible;
      font-family: var(--pl-fonte);
    }
    .futuro {
      fill: rgba(255, 255, 255, 0.035);
    }
    .rotulo-futuro {
      fill: rgba(255, 255, 255, 0.52);
      font-size: 12px;
      text-anchor: middle;
    }
    .eixo {
      stroke: rgba(255, 255, 255, 0.16);
      stroke-width: 1;
    }
    .corte {
      stroke: rgba(255, 255, 255, 0.55);
      stroke-width: 1.5;
      stroke-dasharray: 5 5;
    }
    .rotulo-corte {
      fill: rgba(255, 255, 255, 0.78);
      font-size: 12px;
      font-weight: 600;
    }
    .linha {
      fill: none;
      stroke: #2fcb6b;
      stroke-width: 3;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 1;
      stroke-dashoffset: 0;
      animation: desenhar 1100ms cubic-bezier(0.25, 0.8, 0.25, 1) both;
    }
    .area {
      animation: aparecer 900ms 500ms both;
    }
    .ponto {
      fill: #2fcb6b;
      stroke: #1b1c1f;
      stroke-width: 3;
      animation: aparecer 300ms 1000ms both;
    }
    .rotulo-voce {
      fill: #fff;
      font-size: 14px;
      font-weight: 700;
      paint-order: stroke;
      stroke: #1b1c1f;
      stroke-width: 5px;
      stroke-linejoin: round;
      animation: aparecer 300ms 1050ms both;
    }
    .guia {
      stroke: rgba(255, 255, 255, 0.4);
      stroke-width: 1;
    }
    .ponto-guia {
      fill: #fff;
      stroke: #1b1c1f;
      stroke-width: 2;
    }
    .rotulo-guia {
      fill: #fff;
      font-size: 13px;
      font-weight: 600;
      paint-order: stroke;
      stroke: #1b1c1f;
      stroke-width: 5px;
      stroke-linejoin: round;
    }
    .rotulo-x {
      fill: rgba(255, 255, 255, 0.52);
      font-size: 12px;
    }
    .rotulo-x.hoje {
      fill: #fff;
      font-weight: 600;
    }
    @keyframes desenhar {
      from {
        stroke-dashoffset: 1;
      }
    }
    @keyframes aparecer {
      from {
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .linha,
      .area,
      .ponto,
      .rotulo-voce {
        animation: none;
      }
    }
  `,
})
export class CurvaDoMes {
  /** Os pontos acumulados no fim de cada dia, do dia 1 até hoje. */
  readonly acumulado = input.required<number[]>();
  readonly diasNoMes = input.required<number>();
  readonly corte = input<number | null>(null);
  readonly rotuloDoCorte = input('Top 10 hoje');
  readonly mesCurto = input('dez');

  private static contador = 0;
  protected readonly id = `curva-do-mes-${++CurvaDoMes.contador}`;
  protected readonly altura = ALTURA;
  protected readonly topo = TOPO;
  protected readonly base = BASE;
  protected readonly lado = LADO;
  protected readonly perto = PERTO;
  protected readonly fmt = numero;
  protected readonly largura = signal(320);
  /** O dia sob o dedo ou o mouse (null: nenhum). */
  protected readonly dia = signal<number | null>(null);

  protected readonly hoje = computed(() => this.acumulado().length);
  protected readonly ultimo = computed(() => this.acumulado().at(-1) ?? 0);
  private readonly maximo = computed(() => Math.max(this.ultimo(), this.corte() ?? 0, 100) * 1.12);

  protected readonly x = (dia: number): number =>
    LADO + (dia / this.diasNoMes()) * (this.largura() - 2 * LADO);
  protected readonly y = (pontos: number): number =>
    ALTURA - BASE - (pontos / this.maximo()) * (ALTURA - BASE - TOPO);

  protected readonly cabeOFuturo = computed(() => this.x(this.diasNoMes()) - this.x(this.hoje()) >= DO_FUTURO);

  private readonly pontos = computed<[number, number][]>(() => [
    [this.x(0), this.y(0)],
    ...this.acumulado().map((p, i): [number, number] => [this.x(i + 1), this.y(p)]),
  ]);
  protected readonly linha = computed(() => caminho(this.pontos()));
  protected readonly area = computed(() => {
    const p = this.pontos();
    return `${caminho(p)} L${p.at(-1)![0].toFixed(1)},${ALTURA - BASE} L${p[0][0].toFixed(1)},${ALTURA - BASE} Z`;
  });

  protected readonly resumo = computed(() => {
    const corte = this.corte();
    const linhaDoCorte =
      corte === null ? '' : ` A linha tracejada marca quem está em 10º hoje, com ${numero(corte)} pontos.`;
    const faltam = this.diasNoMes() - this.hoje();
    const fim = faltam > 1 ? `Faltam ${faltam} dias para o mês acabar.` : faltam ? 'Falta 1 dia para o mês acabar.' : 'O mês acaba hoje.';
    return (
      `Seus pontos neste mês, dia a dia: ${numero(this.ultimo())} até hoje, dia ${this.hoje()}. ` +
      `${fim}${linhaDoCorte}`
    );
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const observador = new ResizeObserver(([e]) =>
        this.largura.set(Math.max(240, Math.round(e.contentRect.width))),
      );
      observador.observe(host);
      destroy.onDestroy(() => observador.disconnect());
    });
  }

  protected valor(dia: number): number {
    return this.acumulado()[dia - 1] ?? 0;
  }

  protected mover(evento: PointerEvent): void {
    const svg = evento.currentTarget as SVGSVGElement;
    const caixa = svg.getBoundingClientRect();
    const relativo = (evento.clientX - caixa.left - LADO) / (caixa.width - 2 * LADO);
    const dia = Math.round(relativo * this.diasNoMes());
    this.dia.set(dia >= 1 && dia <= this.hoje() ? dia : null);
  }

  /** O rótulo do dia não sai pelas bordas do gráfico. */
  protected ancora(dia: number): string {
    const x = this.x(dia);
    if (x < 90) return 'start';
    if (x > this.largura() - 90) return 'end';
    return 'middle';
  }

  protected posicaoDoRotulo(dia: number): number {
    const ancora = this.ancora(dia);
    if (ancora === 'start') return LADO;
    if (ancora === 'end') return this.largura() - LADO;
    return this.x(dia);
  }
}
