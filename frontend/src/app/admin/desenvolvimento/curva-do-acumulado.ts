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

const ALTURA = 172;
const TOPO = 30;
const BASE = 26;
const LADO = 8;

/** Curva monótona (como a curveMonotoneX do d3): os pontos somados nunca descem, e a linha também não. */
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
 * Os pontos do mês somados dia a dia, do dia 1 ao último dia do mês: a linha sobe a cada conquista e, no
 * mês atual, o resto do mês fica em branco, "pela frente". Passar o dedo ou o mouse mostra o total de cada
 * dia; uma tabela escondida repete os dias com pontos para o leitor de tela.
 */
@Component({
  selector: 'app-curva-do-acumulado',
  styles: `
    :host {
      display: block;
      width: 100%;
      touch-action: pan-y;
    }
    svg {
      display: block;
      overflow: visible;
    }
    .futuro {
      fill: var(--color-nevoa-2);
    }
    .rotulo-futuro,
    .rotulo-x {
      fill: var(--color-abeto-2);
      font-size: 12px;
    }
    .rotulo-futuro {
      text-anchor: middle;
    }
    .rotulo-x.hoje {
      fill: var(--color-abeto);
      font-weight: 700;
    }
    .eixo {
      stroke: var(--color-linha);
      stroke-width: 1;
    }
    .linha {
      fill: none;
      stroke: var(--color-ascensao);
      stroke-width: 2.5;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 1;
      animation: desenhar 1000ms var(--ease-mola) both;
    }
    .area {
      animation: aparecer 800ms 400ms both;
    }
    .ponto {
      fill: var(--color-ascensao);
      stroke: #fff;
      stroke-width: 2;
    }
    .valor,
    .rotulo-guia {
      fill: var(--color-abeto);
      font-size: 13.5px;
      font-weight: 700;
      paint-order: stroke;
      stroke: #fff;
      stroke-width: 5px;
      stroke-linejoin: round;
    }
    .guia {
      stroke: var(--color-abeto-3);
      stroke-width: 1;
    }
    .ponto-guia {
      fill: #fff;
      stroke: var(--color-abeto);
      stroke-width: 2;
    }
    .corte {
      stroke: var(--color-abeto-3);
      stroke-width: 1.5;
      stroke-dasharray: 4 4;
    }
    .rotulo-corte {
      fill: var(--color-abeto-2);
      font-size: 12px;
      font-weight: 600;
      paint-order: stroke;
      stroke: #fff;
      stroke-width: 4px;
      stroke-linejoin: round;
    }
    .vazio {
      fill: var(--color-abeto-2);
      font-size: 13px;
      text-anchor: middle;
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
      .area {
        animation: none;
      }
    }
  `,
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
        <linearGradient [attr.id]="id" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1f8a5b" stop-opacity="0.22" />
          <stop offset="1" stop-color="#1f8a5b" stop-opacity="0" />
        </linearGradient>
      </defs>

      @if (diasPelaFrente() > 0) {
        <rect
          class="futuro"
          [attr.x]="x(ultimoDia())"
          [attr.y]="topo"
          [attr.width]="x(diasNoMes()) - x(ultimoDia())"
          [attr.height]="altura - topo - base"
          rx="10"
        />
        @if (x(diasNoMes()) - x(ultimoDia()) > 96) {
          <text
            class="rotulo-futuro"
            [attr.x]="(x(ultimoDia()) + x(diasNoMes())) / 2"
            [attr.y]="altura - base - 12"
          >
            {{
              diasPelaFrente() === 1 ? '1 dia pela frente' : diasPelaFrente() + ' dias pela frente'
            }}
          </text>
        }
      }

      @if (corte(); as c) {
        <line
          class="corte"
          [attr.x1]="lado"
          [attr.x2]="largura() - lado"
          [attr.y1]="y(c)"
          [attr.y2]="y(c)"
        />
        <text class="rotulo-corte" [attr.x]="lado" [attr.y]="y(c) - 6">
          10º lugar · {{ fmt(c) }}
        </text>
      }

      <line
        class="eixo"
        [attr.x1]="lado"
        [attr.x2]="largura() - lado"
        [attr.y1]="altura - base"
        [attr.y2]="altura - base"
      />

      @if (ultimo() > 0) {
        <path class="area" [attr.d]="area()" [attr.fill]="'url(#' + id + ')'" />
      }
      <path class="linha" [attr.d]="linha()" pathLength="1" />
      <circle class="ponto" [attr.cx]="x(ultimoDia())" [attr.cy]="y(ultimo())" r="5" />

      @if (ultimo() === 0) {
        <text class="vazio" [attr.x]="largura() / 2" [attr.y]="(topo + altura - base) / 2">
          Nenhum ponto neste mês
        </text>
      } @else if (dia() === null) {
        <text
          class="valor"
          [attr.x]="posicaoDoRotulo(ultimoDia())"
          [attr.y]="y(ultimo()) - 12"
          [attr.text-anchor]="ancora(ultimoDia())"
        >
          {{ fmt(ultimo()) }}
        </text>
      }

      @if (dia(); as d) {
        <line
          class="guia"
          [attr.x1]="x(d)"
          [attr.x2]="x(d)"
          [attr.y1]="topo - 6"
          [attr.y2]="altura - base"
        />
        <circle class="ponto-guia" [attr.cx]="x(d)" [attr.cy]="y(valor(d))" r="5" />
        <text
          class="rotulo-guia"
          [attr.x]="posicaoDoRotulo(d)"
          [attr.y]="topo - 12"
          [attr.text-anchor]="ancora(d)"
        >
          {{ d }} {{ mesCurto() }} · {{ valor(d) === 1 ? '1 ponto' : fmt(valor(d)) + ' pontos' }}
        </text>
      }

      <text class="rotulo-x" [attr.x]="lado" [attr.y]="altura - 6">1 {{ mesCurto() }}</text>
      @if (diasPelaFrente() > 0 && x(ultimoDia()) > 70 && x(diasNoMes()) - x(ultimoDia()) > 50) {
        <text
          class="rotulo-x hoje"
          [attr.x]="x(ultimoDia())"
          [attr.y]="altura - 6"
          text-anchor="middle"
        >
          hoje
        </text>
      }
      <text class="rotulo-x" [attr.x]="largura() - lado" [attr.y]="altura - 6" text-anchor="end">
        {{ diasNoMes() }} {{ mesCurto() }}
      </text>
    </svg>

    <!-- A tabela fica dentro de uma div escondida: tabela não encolhe para 1 px e empurraria a página. -->
    <div class="sr-only">
      <table>
        <caption>
          Pontos de cada dia com conquista e o total do mês até ele
        </caption>
        <thead>
          <tr>
            <th scope="col">Dia</th>
            <th scope="col">Pontos no dia</th>
            <th scope="col">Total do mês</th>
          </tr>
        </thead>
        <tbody>
          @for (d of diasComPontos(); track d.dia) {
            <tr>
              <th scope="row">{{ d.dia }} {{ mesCurto() }}</th>
              <td>{{ fmt(d.noDia) }}</td>
              <td>{{ fmt(d.total) }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="3">Nenhum ponto neste mês.</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class CurvaDoAcumulado {
  /** Os pontos somados no fim de cada dia, do dia 1 até hoje (ou até o fim do mês, num mês que já passou). */
  readonly acumulado = input.required<number[]>();
  readonly diasNoMes = input.required<number>();
  /** "dez". */
  readonly mesCurto = input.required<string>();
  /** Os pontos do 10º lugar do ranking de todos no mês (nulo: menos de 10 pontuando), a linha tracejada. */
  readonly corte = input<number | null>(null);

  private static contador = 0;
  protected readonly id = `curva-do-acumulado-${++CurvaDoAcumulado.contador}`;
  protected readonly altura = ALTURA;
  protected readonly topo = TOPO;
  protected readonly base = BASE;
  protected readonly lado = LADO;
  protected readonly fmt = numero;
  protected readonly largura = signal(320);
  /** O dia sob o dedo ou o mouse (null: nenhum). */
  protected readonly dia = signal<number | null>(null);

  protected readonly ultimoDia = computed(() => Math.max(1, this.acumulado().length));
  protected readonly ultimo = computed(() => this.acumulado().at(-1) ?? 0);
  protected readonly diasPelaFrente = computed(() =>
    Math.max(0, this.diasNoMes() - this.acumulado().length),
  );
  private readonly maximo = computed(() => Math.max(this.ultimo(), this.corte() ?? 0, 50) * 1.15);

  protected readonly x = (dia: number): number =>
    LADO + (dia / this.diasNoMes()) * (this.largura() - 2 * LADO);
  protected readonly y = (pontos: number): number =>
    ALTURA - BASE - (pontos / this.maximo()) * (ALTURA - BASE - TOPO);

  private readonly pontos = computed<[number, number][]>(() => [
    [this.x(0), this.y(0)],
    ...this.acumulado().map((p, i): [number, number] => [this.x(i + 1), this.y(p)]),
  ]);
  protected readonly linha = computed(() => caminho(this.pontos()));
  protected readonly area = computed(() => {
    const p = this.pontos();
    return `${caminho(p)} L${p.at(-1)![0].toFixed(1)},${ALTURA - BASE} L${p[0][0].toFixed(1)},${ALTURA - BASE} Z`;
  });

  protected readonly diasComPontos = computed(() =>
    this.acumulado().flatMap((total, i, todos) => {
      const noDia = total - (i === 0 ? 0 : todos[i - 1]);
      return noDia > 0 ? [{ dia: i + 1, noDia, total }] : [];
    }),
  );

  protected readonly resumo = computed(() => {
    const total = this.ultimo();
    const dias = this.diasComPontos().length;
    const pontos = total === 1 ? '1 ponto' : `${numero(total)} pontos`;
    const frente = this.diasPelaFrente();
    return (
      `Pontos do mês somados dia a dia: ${pontos} até o dia ${this.acumulado().length}, ` +
      `com conquistas em ${dias === 1 ? '1 dia' : `${dias} dias`}.` +
      (frente ? ` Faltam ${frente === 1 ? '1 dia' : `${frente} dias`} para o mês acabar.` : '') +
      (this.corte() !== null
        ? ` O 10º lugar do ranking de todos tem ${numero(this.corte()!)} pontos.`
        : '')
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
    this.dia.set(dia >= 1 && dia <= this.acumulado().length ? dia : null);
  }

  /** O rótulo não sai pelas bordas do gráfico. */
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
