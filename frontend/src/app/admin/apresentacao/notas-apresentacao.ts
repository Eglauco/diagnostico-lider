import { afterNextRender, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked, ViewEncapsulation } from '@angular/core';

import { variaveisDoTema } from '../../compartilhado/tema-marca';
import { abrirCanal, comandoDaTecla, manterTelaAcesa, MensagemApresentacao } from './canal';
import { Roteiro } from './roteiro';
import { TelaApresentacao } from './tela-apresentacao';

const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

/**
 * As notas do apresentador, na outra janela (o notebook, enquanto a apresentação vai na TV): a
 * tela de agora, a próxima, o que dizer e o tempo desde o começo. As duas janelas andam juntas: o
 * passador e as setas funcionam em qualquer uma.
 */
@Component({
  selector: 'app-notas-apresentacao',
  imports: [TelaApresentacao],
  encapsulation: ViewEncapsulation.None,
  styleUrl: './notas-apresentacao.css',
  host: {
    class: 'ap-notas',
    '[style]': 'tema()',
    '(document:keydown)': 'tecla($event)',
  },
  template: `
    <header class="ap-notas-topo">
      <p><b>Notas do apresentador</b> · {{ roteiro().empresa.nome }}</p>
      <div class="ap-notas-relogio">
        <span>{{ hora() }}</span>
        <span aria-label="Tempo de apresentação"><strong>{{ decorrido() }}</strong></span>
        <button type="button" class="ap-botao" (click)="zerar()">Zerar</button>
      </div>
    </header>

    @if (!conectada()) {
      <p class="ap-notas-aviso" role="status">
        A apresentação não está aberta em outra janela. No painel, na aba Resultado da empresa, clique em “Começar a apresentação”: as duas janelas andam juntas.
      </p>
    } @else if (escuro()) {
      <p class="ap-notas-aviso" role="status">A tela da TV está escura. Aperte B para voltar.</p>
    }

    <main class="ap-notas-corpo">
      <section class="ap-notas-agora" aria-labelledby="ap-notas-agora">
        <p class="ap-notas-rotulo" id="ap-notas-agora">Agora · {{ indice() + 1 }} de {{ telas().length }}</p>
        <span class="ap-notas-quadro">
          <span class="ap-palco ap-miniatura">
            <app-tela-apresentacao [tela]="atual()" [roteiro]="roteiro()" [numero]="indice() + 1" [total]="telas().length" pos="agora" [estatico]="true" />
          </span>
        </span>
      </section>

      <section class="ap-notas-texto" aria-labelledby="ap-notas-titulo">
        <p class="ap-notas-rotulo">O que dizer</p>
        <h1 id="ap-notas-titulo">{{ atual().titulo }}</h1>
        <ul>
          @for (n of atual().notas; track $index) {
            <li>{{ n }}</li>
          }
        </ul>
      </section>

      <section class="ap-notas-proxima" aria-labelledby="ap-notas-proxima">
        @if (proxima(); as p) {
          <span class="ap-notas-quadro">
            <span class="ap-palco ap-miniatura">
              <app-tela-apresentacao [tela]="p" [roteiro]="roteiro()" [numero]="indice() + 2" [total]="telas().length" pos="agora" [estatico]="true" />
            </span>
          </span>
          <div>
            <p class="ap-notas-rotulo" id="ap-notas-proxima">A seguir</p>
            <p class="ap-notas-titulo-proxima">{{ p.titulo }}</p>
          </div>
        } @else {
          <span class="ap-notas-fim">Fim</span>
          <div>
            <p class="ap-notas-rotulo" id="ap-notas-proxima">A seguir</p>
            <p class="ap-notas-titulo-proxima">Esta é a última tela.</p>
          </div>
        }
      </section>
    </main>

    <nav class="ap-notas-comandos" aria-label="Comandos da apresentação">
      <button type="button" class="ap-botao" [disabled]="indice() === 0" (click)="ir(indice() - 1)">
        <span class="ap-botao-texto">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          Anterior
        </span>
      </button>
      <button type="button" class="ap-botao" [attr.aria-pressed]="escuro()" (click)="alternarEscuro()">{{ escuro() ? 'Voltar a tela' : 'Escurecer a tela' }}</button>
      <button type="button" class="ap-botao ap-botao-principal" [disabled]="!proxima()" (click)="ir(indice() + 1)">
        <span class="ap-botao-texto">
          Próxima
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </span>
      </button>
    </nav>
  `,
})
export class NotasApresentacao {
  readonly roteiro = input.required<Roteiro>();
  /** A tela do endereço, contando de 1. */
  readonly inicio = input(1);
  readonly empresaId = input.required<number>();
  readonly mudou = output<number>();

  protected readonly telas = computed(() => this.roteiro().telas);
  protected readonly tema = computed(() => variaveisDoTema(this.roteiro().empresa.tema));
  protected readonly indice = signal(0);
  protected readonly atual = computed(() => this.telas()[this.indice()] ?? this.telas()[0]);
  protected readonly proxima = computed(() => this.telas()[this.indice() + 1] ?? null);
  protected readonly escuro = signal(false);
  protected readonly conectada = signal(true);

  private readonly comeco = signal(Date.now());
  private readonly agora = signal(Date.now());
  protected readonly hora = computed(() => HORA.format(this.agora()));
  protected readonly decorrido = computed(() => {
    const s = Math.max(0, Math.floor((this.agora() - this.comeco()) / 1000));
    const h = Math.floor(s / 3600);
    const m = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
    const seg = String(s % 60).padStart(2, '0');
    return h ? `${h}:${m}:${seg}` : `${m}:${seg}`;
  });

  private iniciado = false;
  private canal = { enviar: (_m: MensagemApresentacao) => undefined as void, fechar: () => undefined as void };

  constructor() {
    const destroy = inject(DestroyRef);

    effect(() => {
      const n = this.inicio();
      untracked(() => {
        if (this.iniciado) return;
        this.iniciado = true;
        this.indice.set(this.limitar(n - 1));
      });
    });
    effect(() => {
      const i = this.indice();
      untracked(() => this.mudou.emit(i + 1));
    });

    const relogio = setInterval(() => this.agora.set(Date.now()), 1000);
    let telaAcesa: { soltar: () => void } | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;

    afterNextRender(() => {
      this.canal = abrirCanal(this.empresaId(), (m) => this.recebeu(m));
      // Pergunta à apresentação onde ela está; sem resposta, avisa que ela não está aberta.
      this.canal.enviar({ tipo: 'oi' });
      espera = setTimeout(() => {
        if (!this.respondeu) this.conectada.set(false);
      }, 1500);
      void manterTelaAcesa().then((t) => (telaAcesa = t));
    });

    destroy.onDestroy(() => {
      clearInterval(relogio);
      clearTimeout(espera);
      telaAcesa?.soltar();
      this.canal.fechar();
    });
  }

  private respondeu = false;

  private recebeu(m: MensagemApresentacao) {
    switch (m.tipo) {
      case 'estado':
        this.respondeu = true;
        this.conectada.set(true);
        this.indice.set(this.limitar(m.indice));
        this.escuro.set(m.escuro);
        this.comeco.set(m.inicio);
        break;
      case 'ir':
        this.respondeu = true;
        this.conectada.set(true);
        this.indice.set(this.limitar(m.indice));
        break;
      case 'escuro':
        this.escuro.set(m.ativo);
        break;
      case 'fim':
        this.conectada.set(false);
        this.escuro.set(false);
        break;
      default:
        break;
    }
  }

  protected ir(i: number) {
    const alvo = this.limitar(i);
    if (alvo === this.indice()) return;
    this.indice.set(alvo);
    this.canal.enviar({ tipo: 'ir', indice: alvo });
  }

  protected alternarEscuro() {
    this.escuro.update((v) => !v);
    this.canal.enviar({ tipo: 'escuro', ativo: this.escuro() });
  }

  protected zerar() {
    this.comeco.set(Date.now());
  }

  protected tecla(e: KeyboardEvent) {
    const comando = comandoDaTecla(e);
    if (!comando) return;
    e.preventDefault();
    switch (comando) {
      case 'proxima':
        this.ir(this.indice() + 1);
        break;
      case 'anterior':
        this.ir(this.indice() - 1);
        break;
      case 'primeira':
        this.ir(0);
        break;
      case 'ultima':
        this.ir(this.telas().length - 1);
        break;
      case 'escuro':
        this.alternarEscuro();
        break;
      default:
        break;
    }
  }

  private limitar(i: number): number {
    return Math.max(0, Math.min(this.telas().length - 1, Number.isFinite(i) ? Math.trunc(i) : 0));
  }
}
