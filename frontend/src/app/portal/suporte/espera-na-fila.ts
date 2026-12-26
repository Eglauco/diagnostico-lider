import { Component, computed, inject, input } from '@angular/core';

import { Icone } from '../icone';
import { FilaNaCurva } from './fila-na-curva';
import { SuaAula } from './sua-aula';
import { SuporteDoPortal } from './suporte-do-portal';
import type { DaEquipe, Estado } from './tipos-do-suporte';

/**
 * A espera: o lugar na fila desenhado na curva, quanto costuma levar e o que dá para fazer enquanto isso. Sem promessa: as frases
 * vêm do servidor. Quando alguém assume, o ponto encosta na equipe e o cartão dá lugar à conversa.
 */
@Component({
  selector: 'app-espera-na-fila',
  imports: [FilaNaCurva, Icone, SuaAula],
  template: `
    <section class="cartao" aria-label="O seu lugar na fila">
      <app-fila-na-curva [posicao]="posicao()" [chegou]="chegou()" [rosto]="rosto()" />
      <div role="status">
        @if (chegou()) {
          <h3>Chegou a sua vez</h3>
          <p>{{ rosto()?.nome ?? 'A equipe' }} já está lendo o que você escreveu.</p>
        } @else if (estado().fila; as f) {
          <h3>{{ f.titulo }}</h3>
          <p>{{ f.espera }}</p>
        }
      </div>
      @if (!chegou()) {
        <p class="pode">
          {{
            posicao()
              ? 'Pode fazer outra coisa: o seu lugar fica guardado, e avisamos quando chegar a sua vez.'
              : 'Não precisa ficar aqui: avisamos quando a equipe responder.'
          }}
          Se lembrar de algo, escreva aqui embaixo.
        </p>
        @if (suporte.inicio()?.aviso; as aviso) {
          <p class="recado" role="status">
            <app-icone nome="info" [tamanho]="20" [espessura]="1.8" />
            <span>{{ aviso }}</span>
          </p>
        }
        @if (podeAvisar()) {
          <button
            type="button"
            class="m-botao m-cinza avisar"
            (click)="suporte.toques.pedirAvisos()"
          >
            <app-icone nome="sino" [tamanho]="19" [espessura]="1.9" />
            Avisar neste computador
          </button>
        }
        <app-sua-aula class="aula" rotulo="Enquanto espera" />
      }
    </section>
  `,
  styleUrls: ['../mensagens/mensagens-base.css', './cartoes-do-fio.css'],
  styles: `
    app-fila-na-curva {
      margin-bottom: 14px;
    }
    .cartao .pode {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.09);
      color: rgba(255, 255, 255, 0.66);
      font-size: 14.5px;
    }
    /* O recado da equipe para todos, como no início (inicio-do-suporte.css). */
    .cartao .recado {
      display: flex;
      gap: 12px;
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 14px;
      background: rgba(241, 207, 143, 0.12);
      color: #f1cf8f;
      font-size: 14.5px;
    }
    .recado app-icone {
      flex: none;
      margin-top: 1px;
    }
    .avisar {
      width: 100%;
      margin-top: 14px;
    }
    .aula {
      display: block;
      margin-top: 14px;
    }
    .aula:empty {
      display: none;
    }
    /* Celular deitado: a curva e o lugar na fila lado a lado, sem precisar rolar. */
    @media (max-height: 480px) and (min-width: 560px) {
      .cartao {
        display: grid;
        grid-template-columns: minmax(0, 0.86fr) minmax(0, 1fr);
        column-gap: 22px;
        align-items: center;
        max-width: 620px;
      }
      .cartao > :not(app-fila-na-curva, div) {
        grid-column: 1 / -1;
      }
      app-fila-na-curva {
        margin-bottom: 0;
      }
    }
  `,
})
export class EsperaNaFila {
  protected readonly suporte = inject(SuporteDoPortal);

  readonly estado = input.required<Estado>();
  readonly chegou = input(false);

  protected readonly posicao = computed(() => this.estado().fila?.posicao ?? 0);
  protected readonly rosto = computed<DaEquipe | null>(
    () => this.estado().atendente ?? this.suporte.inicio()?.equipe[0] ?? null,
  );
  /** No celular o navegador não mostra avisos sem um app instalado: ali quem avisa é o app. */
  protected readonly podeAvisar = computed(
    () => this.suporte.toques.avisos() === 'default' && matchMedia('(pointer: fine)').matches,
  );
}
