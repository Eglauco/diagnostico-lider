import { Component, computed, inject, input, output, signal, viewChild } from '@angular/core';

import { diaDoPlano } from '../../compartilhado/planos';
import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { Janela } from '../mensagens/janela';
import { MinhaAssinatura, PlanosDoPortal } from './planos-do-portal';

export type Como = 'cancelar' | 'desistir';

const MOTIVOS = [
  'O preço',
  'Falta de tempo',
  'Não achei o que eu queria',
  'Um problema técnico',
  'Outro motivo',
];

/**
 * Cancelar (para de renovar e vale até o fim do que foi pago) ou desistir (nos 7 dias: o dinheiro volta e o acesso acaba na hora). Uma
 * confirmação só, com os dois botões do mesmo tamanho; o motivo é opcional e não atrasa ninguém. Nada de oferta no meio do caminho.
 */
@Component({
  selector: 'app-encerrar-dialogo',
  imports: [Janela],
  template: `
    @let a = assinatura();
    <app-janela
      [titulo]="cancela() ? 'Cancelar a assinatura?' : 'Desistir da assinatura?'"
      folha
      [ocupada]="indo()"
      (fechou)="fechou.emit()"
    >
      @if (cancela()) {
        <p>
          Você assiste a tudo até <b>{{ dia(a.valeAte) }}</b>. Depois, sua conta continua no plano
          {{ gratuito().toLowerCase() }}, com a sua lista, o seu progresso e os seus certificados.
          Nenhuma cobrança nova é feita.
        </p>
        <fieldset>
          <legend>Quer contar o motivo? É opcional</legend>
          <div class="motivos">
            @for (m of motivos; track m) {
              <button
                type="button"
                [attr.aria-pressed]="motivo() === m"
                [disabled]="indo()"
                (click)="motivo.set(motivo() === m ? null : m)"
              >
                {{ m }}
              </button>
            }
          </div>
        </fieldset>
      } @else {
        <p>
          O valor de {{ a.devolucao }} volta inteiro, pela mesma forma de pagamento. Os conteúdos do
          {{ pago() }} se fecham agora, e o que você já assistiu continua marcado.
        </p>
      }
      <div pe>
        @if (falha()) {
          <p class="erro" role="alert">{{ falha() }}</p>
        }
        <div class="acoes">
          <button type="button" class="m-botao m-claro" [disabled]="indo()" (click)="confirmar()">
            {{
              indo()
                ? 'Registrando…'
                : cancela()
                  ? 'Confirmar cancelamento'
                  : 'Desistir e receber de volta'
            }}
          </button>
          <button
            type="button"
            class="m-botao m-cinza"
            [disabled]="indo()"
            (click)="janela().fechar()"
          >
            Manter a assinatura
          </button>
        </div>
      </div>
    </app-janela>
  `,
  styleUrl: '../mensagens/mensagens-base.css',
  styles: `
    p {
      margin: 0;
      color: rgba(255, 255, 255, 0.86);
      font-size: 17px;
      line-height: 1.5;
      text-wrap: pretty;
    }
    p b {
      color: #fff;
    }
    fieldset {
      margin: 20px 0 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      color: var(--pl-texto-2);
      font-size: 15px;
    }
    .motivos {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
    }
    .motivos button {
      min-height: 48px;
      padding: 0 16px;
      border: 1px solid rgba(255, 255, 255, 0.26);
      border-radius: 999px;
      background: none;
      color: #fff;
      font: 500 15px/1.2 var(--pl-fonte);
      cursor: pointer;
    }
    .motivos button:hover {
      background: rgba(255, 255, 255, 0.07);
    }
    .motivos button[aria-pressed='true'] {
      border-color: #fff;
      background: #fff;
      color: #0b0b0c;
      font-weight: 600;
    }
    .acoes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .acoes .m-botao {
      min-height: 56px;
      padding: 0 14px;
    }
    .erro {
      margin-bottom: 10px;
      color: #f7bf7a;
      font-size: 15px;
    }
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    @media (max-width: 479px) {
      .acoes {
        grid-template-columns: 1fr;
        gap: 8px;
      }
    }
  `,
})
export class EncerrarDialogo {
  readonly como = input.required<Como>();
  readonly assinatura = input.required<MinhaAssinatura>();
  /** O nome do plano para onde a conta volta. */
  readonly gratuito = input.required<string>();
  readonly pago = input.required<string>();
  /** O protocolo do pedido. */
  readonly feito = output<string>();
  readonly fechou = output<void>();

  private readonly planos = inject(PlanosDoPortal);
  protected readonly janela = viewChild.required(Janela);
  protected readonly motivos = MOTIVOS;
  protected readonly dia = diaDoPlano;
  protected readonly cancela = computed(() => this.como() === 'cancelar');
  protected readonly motivo = signal<string | null>(null);
  protected readonly indo = signal(false);
  protected readonly falha = signal('');

  protected async confirmar(): Promise<void> {
    if (this.indo()) return;
    this.indo.set(true);
    this.falha.set('');
    try {
      const { protocolo } = this.cancela()
        ? await this.planos.cancelar(this.motivo())
        : await this.planos.desistir();
      this.feito.emit(protocolo);
      this.janela().fechar();
    } catch (erro) {
      this.falha.set(falhaDe(erro, 'Não deu para registrar agora. Tente de novo.'));
    } finally {
      this.indo.set(false);
    }
  }
}
