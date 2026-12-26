import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';

import { contagem } from '../../compartilhado/contagem';
import { Icone } from '../icone';
import { asHoras } from '../mensagens/regras-das-mensagens';
import type { AtendimentoNaTela } from './atendimento-na-tela';
import { SuporteDoPortal } from './suporte-do-portal';

/** A frase que sai quando a pessoa toca em "Ainda estou aqui": escrever é o que segura a conversa aberta. */
const AINDA_AQUI = 'Ainda estou aqui.';

/** A vez é da pessoa: "Resolveu?" e, quando a equipe avisou, quanto falta para a conversa encerrar sozinha. */
@Component({
  selector: 'app-falta-responder',
  imports: [Icone],
  template: `
    <section class="cartao" aria-label="A equipe espera a sua resposta">
      <h3>{{ perguntou() ? 'Seu problema foi resolvido?' : 'Você ainda está aí?' }}</h3>
      @if (estado()?.encerraEm; as ate) {
        <!-- O leitor de tela lê a hora, e não cada segundo. -->
        <p class="sr-only">Sem a sua resposta, a conversa encerra {{ asHoras(ate) }}.</p>
        <p aria-hidden="true">
          @if (falta(); as f) {
            Sem a sua resposta, a conversa encerra em <b>{{ f }}</b>.
          } @else {
            Encerrando…
          }
        </p>
      } @else {
        <p>Se ainda falta alguma coisa, a conversa continua.</p>
      }
      @if (falha(); as f) {
        <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
      }
      <div class="botoes">
        @if (perguntou()) {
          <button
            type="button"
            class="m-botao m-verde"
            [disabled]="!!a().fazendo()"
            (click)="responder(true)"
          >
            @if (a().fazendo() === 'resolveu') {
              <span class="m-girando" aria-hidden="true"></span>
            }
            Sim, resolveu
          </button>
          <button
            type="button"
            class="m-botao m-cinza"
            [disabled]="!!a().fazendo()"
            (click)="responder(false)"
          >
            Ainda preciso de ajuda
          </button>
        } @else {
          <button type="button" class="m-botao m-claro" [disabled]="saindo()" (click)="aindaAqui()">
            @if (saindo()) {
              <span class="m-girando" aria-hidden="true"></span>
            }
            Ainda estou aqui
          </button>
        }
      </div>
    </section>
  `,
  styleUrls: ['../mensagens/mensagens-base.css', './cartoes-do-fio.css'],
  styles: `
    b {
      color: #fff;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class FaltaResponder {
  private readonly suporte = inject(SuporteDoPortal);

  readonly a = input.required<AtendimentoNaTela>();
  protected readonly asHoras = asHoras;

  protected readonly estado = computed(() => this.a().estado());
  protected readonly perguntou = computed(() => this.estado()?.perguntou ?? false);
  protected readonly falha = signal<string | null>(null);
  /** O que a pessoa escreveu ainda está saindo (ou espera a internet): uma vez basta. */
  protected readonly saindo = computed(() =>
    this.a()
      .saindo()
      .some((m) => m.estado !== 'falhou'),
  );
  private readonly agora = signal(this.suporte.agoraNoServidor());
  protected readonly falta = computed(() => {
    const ate = this.estado()?.encerraEm;
    return ate ? contagem(ate, this.agora()) : null;
  });

  constructor() {
    const relogio = setInterval(() => this.agora.set(this.suporte.agoraNoServidor()), 1_000);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));
  }

  protected async responder(sim: boolean): Promise<void> {
    this.falha.set(null);
    this.falha.set(await this.suporte.resolveu(this.a(), sim));
  }

  protected aindaAqui(): void {
    // Dois cliques seguidos chegam antes de o botão desligar.
    if (this.saindo()) return;
    this.suporte.enviar(this.a(), { texto: AINDA_AQUI, imagem: null });
  }
}
