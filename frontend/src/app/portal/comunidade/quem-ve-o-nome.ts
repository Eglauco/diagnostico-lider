import { Component, input, model } from '@angular/core';

import type { QuemVeONome } from './perguntas-do-portal';

export const QUEM_VE_O_NOME: readonly { id: QuemVeONome; nome: string; explica: string }[] = [
  {
    id: 'NINGUEM',
    nome: 'Ninguém',
    explica: 'Seu nome não aparece para ninguém, nem para o mentor.',
  },
  {
    id: 'MENTOR',
    nome: 'Só o mentor',
    explica: 'O mentor vê o seu nome. Na aula, a pergunta aparece sem ele.',
  },
  {
    id: 'TODOS',
    nome: 'Todos na aula',
    explica: 'Seu nome aparece na pergunta para todos que assistem a esta aula.',
  },
];

/** O que cada escolha quer dizer, para a linha embaixo das opções. */
export function explicacaoDoNome(quem: QuemVeONome): string {
  return QUEM_VE_O_NOME.find((q) => q.id === quem)!.explica;
}

/**
 * "Quem vê o seu nome?": ninguém (o padrão), só o mentor ou todos na aula, em três pílulas (rádios de verdade). A
 * explicação da escolha fica embaixo e muda junto.
 */
@Component({
  selector: 'app-quem-ve-o-nome',
  template: `
    <fieldset>
      <legend>Quem vê o seu nome?</legend>
      <div class="opcoes">
        @for (q of opcoes; track q.id) {
          <label>
            <input
              type="radio"
              [name]="grupo()"
              [value]="q.id"
              [checked]="escolha() === q.id"
              [disabled]="parado()"
              (change)="escolha.set(q.id)"
            />
            <span>{{ q.nome }}</span>
          </label>
        }
      </div>
      <p class="explica" aria-live="polite">{{ explica(escolha()) }}</p>
    </fieldset>
  `,
  styles: `
    :host {
      display: block;
    }
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      font-size: 15px;
      font-weight: 600;
    }
    .opcoes {
      display: flex;
      flex-wrap: wrap;
      gap: 0 8px;
      margin-top: 2px;
    }
    /* Alvo de 48 px, com a pílula de 38 px por dentro. */
    label {
      position: relative;
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      cursor: pointer;
    }
    input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    span {
      display: inline-flex;
      align-items: center;
      height: 38px;
      padding: 0 13px;
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 999px;
      color: #fff;
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      transition: background-color 150ms;
    }
    input:hover + span {
      background: rgba(255, 255, 255, 0.1);
    }
    input:checked + span {
      border-color: #fff;
      background: #fff;
      color: #0b0b0c;
    }
    input:focus-visible + span {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .explica {
      margin: 2px 0 0;
      color: var(--pl-texto-2, rgba(255, 255, 255, 0.74));
      font-size: 13px;
      line-height: 1.45;
    }
  `,
})
export class EscolhaDoNome {
  /** O nome do grupo de rádios (um por formulário na tela). */
  readonly grupo = input.required<string>();
  readonly parado = input(false);
  readonly escolha = model.required<QuemVeONome>();

  protected readonly opcoes = QUEM_VE_O_NOME;
  protected readonly explica = explicacaoDoNome;
}
