import { Component, computed, inject, input, model } from '@angular/core';

import { diaUtil } from '../../compartilhado/feriados';
import { Icone } from '../icone';
import { MensagensDoPortal } from './mensagens-do-portal';
import {
  dataDoDia,
  diaDaSemana,
  DIAS_DO_COMBINADO,
  diaEscolhido,
  diaLocal,
} from './regras-das-mensagens';

const SEXTA = 5;
const SEGUNDA = 1;

/**
 * Três dias, na ordem do calendário: amanhã, a próxima sexta e a próxima segunda. Quando uma delas é
 * feriado, vale o dia útil seguinte (ninguém combina uma coisa do trabalho para o Natal).
 */
export function diasParaCombinar(agora: number): { dia: string; nome: string }[] {
  const amanha = diaLocal(agora, 1);
  const dias = [amanha];
  for (const semana of [SEXTA, SEGUNDA]) {
    let n = 2;
    while (dataDoDia(diaLocal(agora, n)).getDay() !== semana) n++;
    while (dias.includes(diaLocal(agora, n)) || !diaUtil(diaLocal(agora, n))) n++;
    dias.push(diaLocal(agora, n));
  }
  return dias.sort().map((dia) => {
    const d = dataDoDia(dia);
    const nome = diaDaSemana(d);
    return {
      dia,
      nome:
        dia === amanha
          ? 'Amanhã'
          : `${nome.charAt(0).toLocaleUpperCase('pt-BR')}${nome.slice(1)}, ${d.getDate()}`,
    };
  });
}

/** O dia de um combinado: três sugestões e "Outro dia", com o calendário do aparelho (de hoje até 60 dias). */
@Component({
  selector: 'app-escolher-dia',
  imports: [Icone],
  template: `
    <fieldset>
      <legend>{{ pergunta() }}</legend>
      <div class="dias">
        @for (d of sugestoes(); track d.dia) {
          <label class="dia">
            <input
              type="radio"
              name="dia-do-combinado"
              [value]="d.dia"
              [checked]="dia() === d.dia"
              (change)="dia.set(d.dia)"
            />
            {{ d.nome }}
          </label>
        }
        <label class="dia" [class.marcado]="outro()">
          <app-icone nome="calendario" [tamanho]="18" [espessura]="1.8" />
          <span aria-hidden="true">{{ outro() ?? 'Outro dia' }}</span>
          <input
            #data
            type="date"
            aria-label="Outro dia"
            [min]="hoje()"
            [max]="limite()"
            [value]="outro() ? dia() : ''"
            (click)="abrir(data)"
            (change)="escolheu(data)"
          />
        </label>
      </div>
    </fieldset>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-bottom: 10px;
      padding: 0;
      font: 600 15.5px/1.35 var(--pl-fonte);
    }
    /* Colunas fixas: o dia escolhido no calendário entra no lugar de "Outro dia", e nada muda de linha. */
    .dias {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .dia {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      min-height: 48px;
      padding: 0 12px;
      border: 1px solid rgba(255, 255, 255, 0.26);
      border-radius: 999px;
      font: 600 15px/1.2 var(--pl-fonte);
      white-space: nowrap;
      cursor: pointer;
      transition: background-color 150ms;
    }
    .dia:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    .dia:has(input:checked),
    .marcado,
    .marcado:hover {
      border-color: #fff;
      background: #fff;
      color: #0b0b0c;
    }
    .dia:has(input:focus-visible) {
      outline: 2px solid #fff;
      outline-offset: 2px;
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
    @container (min-width: 424px) {
      .dias {
        grid-template-columns: repeat(4, auto);
      }
    }
  `,
})
export class EscolherDia {
  readonly pergunta = input('Até quando?');
  /** O dia escolhido (AAAA-MM-DD; vazio: nenhum). */
  readonly dia = model.required<string>();
  /** O dia que o combinado já tem: ao remarcar, ele não é uma sugestão. */
  readonly menos = input<string | null>(null);

  private readonly agora = inject(MensagensDoPortal).agora;
  protected readonly sugestoes = computed(() =>
    diasParaCombinar(this.agora()).filter((s) => s.dia !== this.menos()),
  );
  protected readonly hoje = computed(() => diaLocal(this.agora()));
  protected readonly limite = computed(() => diaLocal(this.agora(), DIAS_DO_COMBINADO));
  /** O dia escolhido no calendário (nulo: é uma das sugestões, ou nenhum). */
  protected readonly outro = computed(() => {
    const dia = this.dia();
    return dia && !this.sugestoes().some((s) => s.dia === dia)
      ? diaEscolhido(dia, this.agora())
      : null;
  });

  /** No computador, o clique em qualquer ponto da pílula abre o calendário. */
  protected abrir(campo: HTMLInputElement): void {
    try {
      campo.showPicker();
    } catch {
      // O navegador abre sozinho ao tocar, ou a pessoa digita o dia.
    }
  }

  protected escolheu(campo: HTMLInputElement): void {
    const dia = campo.value;
    if (dia && dia >= this.hoje() && dia <= this.limite()) this.dia.set(dia);
  }
}
