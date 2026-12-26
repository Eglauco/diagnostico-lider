import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AceiteDasRegras } from './aceite-das-regras';
import type { Falha } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';

/**
 * No lugar do campo, por que não dá para escrever agora (a frase vem do servidor) e, quando depende da pessoa, o botão que
 * resolve: ligar as mensagens, desbloquear, aceitar as regras ou ver o motivo da pausa.
 */
@Component({
  selector: 'app-impedimento',
  imports: [RouterLink, AceiteDasRegras],
  template: `
    @if (mesa.conversa(); as c) {
      <p>{{ frase() }}</p>
      @switch (c.impedimento) {
        @case ('desligadas') {
          <button
            type="button"
            class="m-botao m-suave"
            [attr.aria-disabled]="tentando() || null"
            (click)="ligar()"
          >
            Ligar
          </button>
          <app-aceite-das-regras ao="ligar" />
        }
        @case ('ativar') {
          <button
            type="button"
            class="m-botao m-suave"
            [attr.aria-disabled]="tentando() || null"
            (click)="ligar()"
          >
            Ativar mensagens
          </button>
          <app-aceite-das-regras ao="ativar" />
        }
        @case ('regras') {
          <button
            type="button"
            class="m-botao m-suave"
            [attr.aria-disabled]="tentando() || null"
            (click)="ligar()"
          >
            Aceitar e conversar
          </button>
          <app-aceite-das-regras />
        }
        @case ('suspensa') {
          @if (mesa.mensagens.ajustes()?.decisao; as d) {
            <a class="m-botao m-cinza" [routerLink]="['/portal-lider/comunidade/moderacao', d]"
              >Ver o motivo</a
            >
          }
        }
        @case ('bloqueada') {
          <button
            type="button"
            class="m-botao m-cinza"
            [attr.aria-disabled]="tentando() || null"
            (click)="desbloquear()"
          >
            Desbloquear
          </button>
        }
      }
    }
  `,
  styleUrls: ['./mensagens-base.css'],
  styles: `
    :host {
      display: flex;
      flex: none;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 10px 18px;
      padding: 16px 22px calc(18px + env(safe-area-inset-bottom));
    }
    p {
      max-width: 44em;
      margin: 0;
      color: rgba(255, 255, 255, 0.78);
      font-size: 15px;
      line-height: 1.45;
      text-align: center;
      text-wrap: balance;
    }
    .m-botao {
      padding: 0 20px;
      font-size: 15px;
    }
    app-aceite-das-regras {
      flex-basis: 100%;
      max-width: 44em;
      text-align: center;
    }
  `,
})
export class Impedimento {
  protected readonly mesa = inject(MesaDaConversa);
  protected readonly tentando = signal(false);
  /** A do servidor; logo depois de mandar o pedido, enquanto ela não vem, a mesma escrita aqui. */
  protected readonly frase = computed(() => {
    const c = this.mesa.conversa();
    if (c?.frase || c?.situacao !== 'pedido-enviado') return c?.frase ?? '';
    return `Pedido enviado. Se ${this.mesa.nome()} aceitar, vocês continuam por aqui.`;
  });

  protected async ligar(): Promise<void> {
    await this.resolver(async () => {
      const falha = await this.mesa.mensagens.salvarAjustes({
        ligadas: true,
        aceitoAsRegras: true,
      });
      // O botão continua ocupado até o campo tomar o lugar dele.
      if (!falha) await this.mesa.mensagens.abrirConversa(this.mesa.codigo());
      return falha;
    });
  }

  protected async desbloquear(): Promise<void> {
    await this.resolver(() => this.mesa.mensagens.bloquear(this.mesa.codigo(), false));
  }

  private async resolver(f: () => Promise<Falha>): Promise<void> {
    if (this.tentando()) return;
    this.tentando.set(true);
    const falha = await f();
    this.tentando.set(false);
    if (falha) this.mesa.mensagens.dizer(falha);
    // Este botão some: o foco passa para o que apareceu no lugar (o campo ou o "Aceitar e responder").
    else this.mesa.escrever();
  }
}
