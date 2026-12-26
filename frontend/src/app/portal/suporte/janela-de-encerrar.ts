import {
  Component,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Icone } from '../icone';
import { Janela } from '../mensagens/janela';
import type { AtendimentoNaTela } from './atendimento-na-tela';
import { SuporteDoPortal } from './suporte-do-portal';
import type { Estado } from './tipos-do-suporte';

/** A pessoa encerra: antes de alguém entrar, ela sai da fila; depois, conta se resolveu. */
@Component({
  selector: 'app-janela-de-encerrar',
  imports: [Janela, Icone],
  template: `
    <app-janela
      folha
      [titulo]="naFila() ? 'Sair da fila?' : 'Seu problema foi resolvido?'"
      [ocupada]="!!a().fazendo()"
      (fechou)="fechou.emit()"
    >
      <p class="explica">
        {{
          naFila()
            ? 'Você perde o seu lugar. O que escreveu fica guardado em Meus atendimentos.'
            : 'O atendimento encerra aqui. Se precisar, dá para continuar a mesma conversa por 7 dias.'
        }}
      </p>
      <div pe>
        @if (falha(); as f) {
          <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
        }
        <div class="botoes">
          @if (naFila()) {
            <button type="button" class="m-botao m-claro" (click)="janela().fechar()">
              Continuar na fila
            </button>
            <button
              type="button"
              class="m-botao m-cinza"
              [disabled]="!!a().fazendo()"
              (click)="encerrar(null)"
            >
              Sair da fila
            </button>
          } @else {
            <button
              type="button"
              class="m-botao m-verde"
              [disabled]="!!a().fazendo()"
              (click)="encerrar(true)"
            >
              Sim, resolveu
            </button>
            <button
              type="button"
              class="m-botao m-cinza"
              [disabled]="!!a().fazendo()"
              (click)="encerrar(false)"
            >
              Não, mas quero encerrar
            </button>
            <button type="button" class="m-botao so-texto" (click)="janela().fechar()">
              Continuar conversando
            </button>
          }
        </div>
      </div>
    </app-janela>
  `,
  styleUrls: ['../mensagens/mensagens-base.css'],
  styles: `
    .explica {
      margin: 0;
      color: rgba(255, 255, 255, 0.78);
      font-size: 16px;
      line-height: 1.5;
      text-wrap: pretty;
    }
    .botoes {
      display: grid;
      gap: 10px;
    }
    .so-texto {
      background: none;
      color: rgba(255, 255, 255, 0.86);
    }
    .so-texto:hover {
      background: rgba(255, 255, 255, 0.08);
    }
  `,
})
export class JanelaDeEncerrar {
  private readonly suporte = inject(SuporteDoPortal);
  protected readonly janela = viewChild.required(Janela);

  readonly a = input.required<AtendimentoNaTela>();
  readonly fechou = output();

  /** Se alguém entra com a janela aberta, a pergunta muda. Depois de encerrar, fica a que foi respondida até a janela fechar. */
  protected readonly naFila = linkedSignal<Estado | null, boolean>({
    source: () => this.a().estado(),
    computation: (e, antes) =>
      e?.situacao === 'encerrado' && antes ? antes.value : e?.situacao === 'fila' && !e.atendente,
  });
  protected readonly falha = signal<string | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(this.suporte.cobrir());
  }

  protected async encerrar(resolveu: boolean | null): Promise<void> {
    this.falha.set(null);
    const falha = await this.suporte.encerrar(this.a(), resolveu);
    if (falha) this.falha.set(falha);
    else this.janela().fechar();
  }
}
