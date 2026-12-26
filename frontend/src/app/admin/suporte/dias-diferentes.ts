import { Component, computed, inject, input, signal } from '@angular/core';

import { feriado } from '../../compartilhado/feriados';
import { Icone } from '../../portal/icone';
import type { Ajustes, DiaDiferente } from './dados-do-suporte';
import { daSemana, diaISO, diaPorExtenso, maisDias } from './dias';
import { seOFocoSumir } from './foco';
import { dasAs } from './horas-e-minutos';
import { Interruptor } from './interruptor';
import { JanelaDoDia } from './janela-do-dia';
import { OsAjustes } from './os-ajustes';

/** Os que caem sempre no mesmo dia. Os outros três mudam com a Páscoa, e o dia da semana diz qual é. */
const NOMES: Record<string, string> = {
  '01-01': 'Ano-novo',
  '04-21': 'Tiradentes',
  '05-01': 'Dia do Trabalho',
  '09-07': 'Independência',
  '10-12': 'Nossa Senhora Aparecida',
  '11-02': 'Finados',
  '11-15': 'Proclamação da República',
  '11-20': 'Consciência Negra',
  '12-25': 'Natal',
};
const QUANTOS = 4;

function nomeDoFeriado(dia: string): string {
  const fixo = NOMES[dia.slice(5)];
  if (fixo) return fixo;
  const semana = new Date(`${dia}T00:00:00Z`).getUTCDay();
  return semana === 5 ? 'Sexta-feira Santa' : semana === 4 ? 'Corpus Christi' : 'Carnaval';
}

/** Os feriados e os dias em que o atendimento é diferente da tabela da semana. */
@Component({
  selector: 'app-dias-diferentes',
  imports: [Icone, Interruptor, JanelaDoDia],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes.css'],
  styles: `
    h4 {
      margin-top: 14px;
      font-size: 15px;
      font-weight: 650;
    }
    .sobre span::first-letter {
      text-transform: uppercase;
    }
    .sobre span {
      display: inline-block;
    }
  `,
  template: `
    <section class="quadro" aria-labelledby="ajuste-dias">
      <div class="cabeca">
        <div>
          <h3 id="ajuste-dias">Feriados e dias diferentes</h3>
          <p class="explica">Valem no lugar do horário da semana, só naquele dia.</p>
        </div>
        <button type="button" class="botao-mesa forte" (click)="abrir(null)">
          <app-icone nome="mais" [tamanho]="18" />
          Um dia diferente
        </button>
      </div>

      <ul class="itens">
        @for (d of t().dias; track d.dia) {
          <li>
            <div class="sobre">
              <span
                ><strong>{{ porExtenso(d.dia) }}</strong></span
              >
              <small>{{ horario(d) }} · {{ d.motivo }}</small>
            </div>
            <button type="button" class="botao-mesa" (click)="abrir(d)">
              Mudar<span class="sr-only"> {{ porExtenso(d.dia) }}</span>
            </button>
          </li>
        } @empty {
          <li class="sobre">Nenhum dia diferente marcado.</li>
        }
      </ul>
      @if (a.gravado() === 'dia') {
        <p class="gravado" role="status"><app-icone nome="ok" [tamanho]="17" />Salvo</p>
      }

      <app-interruptor
        nome="Fechar nos feriados"
        [ajuda]="
          t().geral.fechaNosFeriados
            ? 'O líder vê quando vocês voltam e pode deixar a mensagem.'
            : 'Os feriados seguem o horário da semana.'
        "
        [ligado]="t().geral.fechaNosFeriados"
        [ocupado]="a.gravando() === 'feriados'"
        (mudou)="feriados($event)"
      />
      @if (a.falha('feriados'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
      @if (t().geral.fechaNosFeriados) {
        <h4>Os próximos feriados</h4>
        <ul class="itens">
          @for (f of proximos(); track f.dia) {
            <li>
              <div class="sobre">
                <span
                  ><strong>{{ f.nome }}</strong></span
                >
                <small>{{ porExtenso(f.dia) }}</small>
              </div>
              <button type="button" class="botao-mesa" (click)="atender(f)">
                Atender<span class="sr-only">: {{ f.nome }}, {{ porExtenso(f.dia) }}</span>
              </button>
            </li>
          }
        </ul>
      }
    </section>

    @if (janela(); as j) {
      <app-janela-do-dia
        [dia]="j.dia"
        [novo]="j.novo"
        [ocupados]="ocupados()"
        [semana]="t().semana"
        [fechaNosFeriados]="t().geral.fechaNosFeriados"
        (fechou)="fechou()"
      />
    }
  `,
})
export class DiasDiferentes {
  protected readonly a = inject(OsAjustes);
  private readonly focar = seOFocoSumir();
  readonly t = input.required<Ajustes>();

  protected readonly porExtenso = diaPorExtenso;
  protected readonly janela = signal<{ dia: DiaDiferente; novo: boolean } | null>(null);
  protected readonly ocupados = computed(() => this.t().dias.map((d) => d.dia));

  /** Os que caem num dia em que haveria atendimento e que ninguém mudou. */
  protected readonly proximos = computed(() => {
    const marcados = new Set(this.ocupados());
    const semana = this.t().semana;
    const achados: { dia: string; nome: string }[] = [];
    let dia = diaISO(new Date());
    for (let i = 0; i < 366 && achados.length < QUANTOS; i++, dia = maisDias(dia, 1)) {
      if (feriado(dia) && !marcados.has(dia) && semana[daSemana(dia)]?.periodos.length) {
        achados.push({ dia, nome: nomeDoFeriado(dia) });
      }
    }
    return achados;
  });

  protected horario(d: DiaDiferente): string {
    if (d.semana) return 'No horário de sempre';
    return d.abre === null || d.fecha === null ? 'Fechado' : dasAs(d.abre, d.fecha);
  }

  protected feriados(fechaNosFeriados: boolean): void {
    void this.a.gravar('feriados', (api) => api.geral({ fechaNosFeriados }));
  }

  protected abrir(d: DiaDiferente | null): void {
    this.a.semFalha();
    this.janela.set({
      dia: d ?? { dia: '', abre: null, fecha: null, motivo: '', semana: false },
      novo: d === null,
    });
  }

  /** Um feriado em que a equipe vai atender: no horário daquele dia da semana, com o almoço e tudo. */
  protected atender(f: { dia: string; nome: string }): void {
    this.a.semFalha();
    this.janela.set({
      dia: { dia: f.dia, abre: null, fecha: null, motivo: f.nome, semana: true },
      novo: true,
    });
  }

  protected fechou(): void {
    this.janela.set(null);
    this.focar('.cabeca button');
  }
}
