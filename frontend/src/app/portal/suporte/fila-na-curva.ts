import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import { alturaNaCurva } from '../../compartilhado/curva-carreira';
import { semMovimento } from '../../compartilhado/util';
import { NA_CURVA } from './regras-do-suporte';
import { RostoDaEquipe } from './rosto-da-equipe';
import type { DaEquipe } from './tipos-do-suporte';

const LARGURA = 320;
const ALTURA = 118;
const BASE = 100;
const TOPO = 34;
/** Só a subida da curva: ela termina onde está a equipe. */
const FIM = 0.62;
/** O primeiro da fila fica a esta distância da equipe, e cada um dos outros, a esta do anterior. */
const PRIMEIRO = 0.12;
const PASSO = 0.082;
const DURACAO = 900;

/** O lugar (0: com a equipe) na curva. Entre um e outro também vale: é por onde o ponto anda. */
const noLugar = (lugar: number): number =>
  lugar <= 1 ? FIM - PRIMEIRO * lugar : FIM - PRIMEIRO - PASSO * (lugar - 1);
const x = (t: number): number => 14 + (t / FIM) * (LARGURA - 48);
const y = (t: number): number => BASE - ((BASE - TOPO) * alturaNaCurva(t)) / alturaNaCurva(FIM);

const PONTOS = Array.from({ length: 49 }, (_, i) => (i * FIM) / 48);
const CURVA = PONTOS.map((t, i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(t).toFixed(1)}`).join(
  ' ',
);
const AREA = `${CURVA} L${x(FIM).toFixed(1)} ${ALTURA} L${x(0).toFixed(1)} ${ALTURA} Z`;

/**
 * A fila desenhada na curva da carreira: a equipe no alto, quem está na frente no caminho e você subindo. Quando a fila anda,
 * todos sobem juntos; quando chega a vez, o seu ponto encosta na equipe. O texto ao lado diz o mesmo.
 */
@Component({
  selector: 'app-fila-na-curva',
  imports: [RostoDaEquipe],
  host: {
    'aria-hidden': 'true',
    '[class.parada]': '!posicao() && !chegou()',
    '[class.chegou]': 'chegou()',
  },
  template: `
    <svg viewBox="0 0 320 118" focusable="false">
      <defs>
        <linearGradient id="fila-na-curva" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff5b37" stop-opacity="0.26" />
          <stop offset="1" stop-color="#ff5b37" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path class="area" [attr.d]="area" fill="url(#fila-na-curva)" />
      <path class="curva" [attr.d]="curva" />
      @for (p of naFrente(); track p.quem) {
        <circle class="pessoa" [attr.cx]="p.x" [attr.cy]="p.y" [style.opacity]="p.visivel" r="6" />
      }
      <g [attr.transform]="voce()">
        <circle class="halo" r="9" />
        <circle class="ponto" r="9" />
        @if (!chegou()) {
          <text y="-17">Você</text>
        }
      </g>
    </svg>
    <span class="equipe" [style.left.%]="naLargura" [style.top.%]="naAltura">
      <app-rosto-da-equipe
        [nome]="rosto()?.nome ?? null"
        [foto]="rosto()?.foto ?? null"
        [tamanho]="46"
        [selo]="true"
      />
    </span>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      aspect-ratio: 320 / 118;
      --em-volta: #1b1c1f;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .curva {
      fill: none;
      stroke: #ff5b37;
      stroke-width: 3;
      stroke-linecap: round;
    }
    .pessoa {
      fill: #b9bcc2;
      stroke: #1b1c1f;
      stroke-width: 3;
    }
    .ponto {
      fill: #fff;
      stroke: #1b1c1f;
      stroke-width: 3.5;
    }
    .halo {
      fill: #fff;
      opacity: 0;
    }
    text {
      fill: #fff;
      font: 700 13px/1 var(--pl-fonte, var(--font-sans));
      text-anchor: middle;
    }
    .equipe {
      position: absolute;
      border-radius: 50%;
      box-shadow: 0 0 0 4px #1b1c1f;
      transform: translate(-50%, -50%);
    }
    /* Com a equipe fechada, a curva espera. */
    .parada .curva,
    :host(.parada) .curva {
      stroke-dasharray: 2 8;
      opacity: 0.7;
    }
    :host(.parada) .area {
      opacity: 0.35;
    }
    :host(.parada) .equipe {
      filter: grayscale(1);
      opacity: 0.6;
    }
    @media (prefers-reduced-motion: no-preference) {
      :host(:not(.parada):not(.chegou)) .halo {
        animation: pulsar 2.4s ease-out infinite;
      }
      :host(.chegou) .equipe {
        animation: chegar 900ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
      }
    }
    @keyframes pulsar {
      from {
        opacity: 0.45;
        transform: scale(1);
      }
      70%,
      to {
        opacity: 0;
        transform: scale(2.5);
      }
    }
    @keyframes chegar {
      from {
        box-shadow:
          0 0 0 4px #1b1c1f,
          0 0 0 4px rgba(47, 203, 107, 0.9);
      }
      to {
        box-shadow:
          0 0 0 4px #1b1c1f,
          0 0 0 26px rgba(47, 203, 107, 0);
      }
    }
  `,
})
export class FilaNaCurva {
  /** 1: o próximo; 0: a equipe está fechada, e a fila não anda agora. */
  readonly posicao = input.required<number>();
  /** Alguém acabou de assumir a conversa. */
  readonly chegou = input(false);
  /** Quem aparece no alto. */
  readonly rosto = input<DaEquipe | null>(null);

  protected readonly curva = CURVA;
  protected readonly area = AREA;
  protected readonly naLargura = (x(FIM) / LARGURA) * 100;
  protected readonly naAltura = (y(FIM) / ALTURA) * 100;

  private readonly alvo = computed(() =>
    this.chegou() ? 0.25 : Math.min(NA_CURVA + 1, this.posicao() || 1),
  );
  /** Onde você está agora, no meio do caminho também. */
  private readonly lugar = signal<number | null>(null);
  private quadro = 0;
  private prazo: ReturnType<typeof setTimeout> | undefined;

  protected readonly voce = computed(() => {
    const t = noLugar(this.lugar() ?? this.alvo());
    return `translate(${x(t).toFixed(1)} ${y(t).toFixed(1)})`;
  });
  protected readonly naFrente = computed(() => {
    const lugar = this.lugar() ?? this.alvo();
    if (!this.posicao() && !this.chegou()) return [];
    // Quem está logo na frente é sempre o mesmo ponto: quando a fila anda, ele sobe junto com você.
    return Array.from({ length: Math.ceil(lugar) - 1 }, (_, i) => {
      const t = noLugar(Math.max(0, lugar - 1 - i));
      return { quem: i, x: x(t), y: y(t), visivel: Math.min(1, Math.max(0, lugar - 1 - i)) };
    });
  });

  constructor() {
    effect(() => {
      const alvo = this.alvo();
      untracked(() => this.andarAte(alvo));
    });
    inject(DestroyRef).onDestroy(() => this.parar());
  }

  private andarAte(alvo: number): void {
    this.parar();
    const de = this.lugar();
    if (de === null || de === alvo || semMovimento()) {
      this.lugar.set(alvo);
      return;
    }
    const comecou = performance.now();
    const passo = (agora: number) => {
      const p = Math.min(1, Math.max(0, (agora - comecou) / DURACAO));
      const suave = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
      this.lugar.set(de + (alvo - de) * suave);
      if (p < 1) this.quadro = requestAnimationFrame(passo);
    };
    this.quadro = requestAnimationFrame(passo);
    // Numa aba escondida o navegador não desenha: o ponto chega do mesmo jeito.
    this.prazo = setTimeout(() => this.lugar.set(alvo), DURACAO + 100);
  }

  private parar(): void {
    cancelAnimationFrame(this.quadro);
    clearTimeout(this.prazo);
  }
}
