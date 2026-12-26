import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { AceiteDasRegras } from './aceite-das-regras';
import { MensagensDoPortal } from './mensagens-do-portal';
import { fimDaPausa } from './regras-das-mensagens';

/**
 * O que impede a pessoa de usar as mensagens agora, no alto da lista: desligadas por ela mesma (com o "Ligar") ou
 * pausadas pela equipe. Diz o que continua valendo e o caminho para pedir a revisão.
 */
@Component({
  selector: 'app-avisos-do-estado',
  imports: [RouterLink, Icone, AceiteDasRegras],
  template: `
    @if (estado(); as e) {
      <div class="aviso">
        <app-icone [nome]="e.icone" [tamanho]="22" [espessura]="1.8" />
        <div>
          <b>{{ e.titulo }}</b>
          <p>{{ e.texto }}</p>
          @if (e.ligar) {
            <app-aceite-das-regras ao="ligar" />
          }
          @if (falha(); as f) {
            <p class="falha" role="alert">{{ f }}</p>
          }
        </div>
        @if (e.ligar) {
          <button
            type="button"
            class="m-botao m-claro"
            [attr.aria-disabled]="ligando()"
            (click)="ligar()"
          >
            Ligar
          </button>
        } @else if (decisao(); as d) {
          <a class="m-botao m-cinza" [routerLink]="['/portal-lider/comunidade/moderacao', d]"
            >Ver o motivo</a
          >
        }
      </div>
    }
  `,
  styleUrls: ['./mensagens-base.css'],
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .aviso {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: start;
      gap: 12px;
      margin-bottom: 8px;
      padding: 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.07);
    }
    .aviso > app-icone {
      margin-top: 1px;
      color: rgba(255, 255, 255, 0.8);
    }
    b {
      display: block;
      font-size: 15px;
      font-weight: 600;
      line-height: 1.35;
    }
    p {
      margin: 2px 0 0;
      color: rgba(255, 255, 255, 0.7);
      font-size: 14px;
      line-height: 1.4;
      text-wrap: pretty;
    }
    .falha {
      color: #ffb3ab;
    }
    .m-botao {
      min-height: 48px;
      padding: 0 20px;
      font-size: 15px;
    }
    /* Na coluna da lista, o botão vai embaixo do texto. */
    @container (max-width: 460px) {
      .aviso {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .m-botao {
        grid-column: 2;
        justify-self: start;
      }
    }
  `,
})
export class AvisosDoEstado {
  /** Em cima da lista de conversas: "aqui" é onde as conversas estão. */
  readonly naLista = input(false);

  private readonly mensagens = inject(MensagensDoPortal);
  protected readonly ligando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly decisao = computed(() => this.mensagens.ajustes()?.decisao ?? null);

  protected readonly estado = computed(() => {
    const a = this.mensagens.ajustes();
    if (!a) return null;
    if (a.suspensaAte)
      return {
        icone: 'alerta' as const,
        titulo: 'As suas mensagens estão pausadas.',
        texto: `A equipe pausou ${fimDaPausa(a.suspensaAte, this.mensagens.agora())}. Você continua lendo o que já foi conversado.`,
        ligar: false,
      };
    if (a.ligadas === false)
      return {
        icone: 'chave' as const,
        titulo: 'As suas mensagens estão desligadas.',
        texto: `Ninguém manda mensagem para você, e você também não manda.${
          this.naLista() && this.mensagens.conversas().length
            ? ' O que já foi conversado continua aqui.'
            : ''
        }`,
        ligar: true,
      };
    return null;
  });

  protected async ligar(): Promise<void> {
    if (this.ligando()) return;
    this.ligando.set(true);
    this.falha.set(await this.mensagens.salvarAjustes({ ligadas: true, aceitoAsRegras: true }));
    this.ligando.set(false);
    if (!this.falha()) this.mensagens.dizer('Mensagens ligadas.');
  }
}
