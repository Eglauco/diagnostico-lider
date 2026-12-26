import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
} from '@angular/core';

import { Icone } from '../../portal/icone';
import type { Ajustes, DiaDaSemana } from './dados-do-suporte';
import { DiasDiferentes } from './dias-diferentes';
import { seOFocoSumir } from './foco';
import { deMinutos, emMinutos, type PeriodoNaTela } from './horas-e-minutos';
import { OsAjustes } from './os-ajustes';

const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
/** O mesmo limite do servidor (PainelDosAjustes.java). */
const PERIODOS = 4;

/**
 * A tabela da semana. Cada dia pode ter mais de um período (o almoço fica entre eles). Só vale depois de salvar, e só os dias mudados
 * vão: o que outra pessoa mudou nos outros fica como ela deixou.
 */
@Component({
  selector: 'app-ajuste-do-horario',
  imports: [DiasDiferentes, Icone],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes.css'],
  styles: `
    .semana {
      margin-top: 14px;
    }
    .dia {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 8px 12px;
      padding: 12px 0;
      border-top: 1px solid var(--color-linha);
    }
    .nome {
      align-self: center;
      font-size: 15.5px;
      font-weight: 650;
    }
    .periodos {
      display: grid;
      grid-column: 1 / -1;
      justify-items: start;
      gap: 8px;
    }
    .periodo {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--color-abeto-2);
      font-size: 14.5px;
    }
    .periodo input.linha {
      width: 7.4rem;
      min-height: 48px;
      padding-block: 8px;
    }
    .periodo input[aria-invalid] {
      box-shadow: inset 0 0 0 2px var(--color-travada);
    }
    .fechado {
      color: var(--color-abeto-2);
      font-size: 15px;
    }
    .dia .falha {
      grid-column: 1 / -1;
      margin: 0;
    }
    .salvar {
      position: sticky;
      z-index: 5;
      bottom: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      margin-top: 16px;
      padding: 10px 10px 10px 18px;
      border-radius: 20px;
      background: var(--color-abeto);
      color: #fff;
      font-size: 15px;
      font-weight: 600;
      animation: chegar 200ms var(--ease-mola);
    }
    @keyframes chegar {
      from {
        opacity: 0;
        transform: translateY(10px);
      }
    }
    .salvar p {
      flex: 1 1 9rem;
    }
    .salvar .botao-link {
      min-height: 44px;
      padding: 0 8px;
      color: #fff;
    }
    .leem {
      margin-top: 16px;
      padding: 14px 16px;
      border-radius: 16px;
      background: var(--color-nevoa-2);
      font-size: 14.5px;
      line-height: 1.5;
    }
    .leem dt {
      color: var(--color-abeto-2);
      font-size: 13.5px;
    }
    @media (width >= 48rem) {
      .dia {
        grid-template-columns: 6.5rem minmax(21rem, max-content) 1fr;
      }
      .nome,
      .fechado {
        line-height: 48px;
      }
      .nome {
        align-self: start;
      }
      /* Ao lado do último período, que é onde o próximo entra. */
      .do-dia {
        display: grid;
        min-height: 48px;
        order: 3;
        align-self: end;
        justify-items: start;
        align-items: center;
      }
      .periodos {
        order: 2;
        grid-column: auto;
      }
      .dia .falha {
        order: 4;
        grid-column: 2 / -1;
      }
    }
  `,
  template: `
    <section class="quadro" aria-labelledby="ajuste-semana">
      <h3 id="ajuste-semana" tabindex="-1">Horário da semana</h3>
      <p class="explica">
        Dentro dele, o líder entra na fila e vê quanto costuma levar. Fora dele, deixa a mensagem e
        guarda o lugar para quando vocês voltarem. O horário é o de Brasília.
      </p>
      <div class="semana">
        @for (d of dias(); track d.dia; let i = $index) {
          <div class="dia" role="group" [attr.data-dia]="d.dia" [attr.aria-label]="nomes[i]">
            <span class="nome" aria-hidden="true">{{ nomes[i] }}</span>
            <div class="do-dia">
              @if (d.periodos.length < maximo) {
                <button type="button" class="botao-mesa" (click)="maisUm(d)">
                  <app-icone nome="mais" [tamanho]="17" />
                  {{ d.periodos.length ? 'Período' : 'Abrir' }}
                  <span class="sr-only">({{ nomes[i] }})</span>
                </button>
              }
            </div>
            <div class="periodos">
              @for (p of d.periodos; track $index; let j = $index) {
                <div class="periodo">
                  <input
                    class="linha"
                    type="time"
                    [attr.aria-label]="nomes[i] + ': abre às'"
                    [attr.aria-invalid]="comErro() === d.dia || null"
                    [attr.aria-describedby]="comErro() === d.dia ? 'erro-do-dia' : null"
                    [value]="p.abre"
                    (change)="mudar(d, j, { abre: $any($event.target).value })"
                  />
                  às
                  <input
                    class="linha"
                    type="time"
                    [attr.aria-label]="nomes[i] + ': fecha às'"
                    [attr.aria-invalid]="comErro() === d.dia || null"
                    [attr.aria-describedby]="comErro() === d.dia ? 'erro-do-dia' : null"
                    [value]="p.fecha"
                    (change)="mudar(d, j, { fecha: $any($event.target).value })"
                  />
                  <button
                    type="button"
                    class="botao-icone"
                    [attr.aria-label]="
                      'Tirar o período das ' + p.abre + ' às ' + p.fecha + ' de ' + nomes[i]
                    "
                    (click)="tirar(d, j)"
                  >
                    <app-icone nome="fechar" [tamanho]="18" />
                  </button>
                </div>
              } @empty {
                <span class="fechado">Fechado</span>
              }
            </div>
            @if (a.falha('semana', 'dia' + d.dia); as e) {
              <p class="falha" role="alert" id="erro-do-dia">{{ e }}</p>
            }
          </div>
        }
      </div>
      @if (diferemDaSegunda()) {
        <button type="button" class="botao-mesa" (click)="copiarDaSegunda()">
          <app-icone nome="copiar" [tamanho]="17" />
          Usar o de segunda até sexta
        </button>
      }
      @if (mudou()) {
        <div class="salvar" role="status">
          <p>O horário mudou, mas ainda não vale.</p>
          <button type="button" class="botao-link" (click)="desfazer()">Desfazer</button>
          <button
            type="button"
            class="botao-mesa"
            [attr.aria-disabled]="a.gravando() === 'semana' || null"
            (click)="salvar()"
          >
            {{ a.gravando() === 'semana' ? 'Salvando…' : 'Salvar o horário' }}
          </button>
        </div>
      }
      @if (falhaGeral(); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
      @if (a.gravado() === 'semana') {
        <p class="gravado" role="status">
          <app-icone nome="ok" [tamanho]="17" />Salvo. Já vale para todos.
        </p>
      }
      <dl class="leem">
        <dt>Os líderes leem</dt>
        @for (l of t().funcionamento.semana; track l.dias) {
          <dd>
            <strong>{{ l.dias }}</strong>, {{ l.horas }}
          </dd>
        } @empty {
          <dd>Nenhum dia da semana: tudo chega como recado.</dd>
        }
      </dl>
    </section>

    <app-dias-diferentes [t]="t()" />
  `,
})
export class AjusteDoHorario {
  protected readonly a = inject(OsAjustes);
  private readonly pagina = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injetor = inject(Injector);
  private readonly focar = seOFocoSumir();
  readonly t = input.required<Ajustes>();

  protected readonly nomes = DIAS;
  protected readonly maximo = PERIODOS;
  private readonly noServidor = computed(() => paraATela(this.t().semana));
  protected readonly dias = computed<Dia[]>(() =>
    this.noServidor().map((d) => ({ ...d, periodos: this.a.semana().get(d.dia) ?? d.periodos })),
  );
  protected readonly mudou = computed(() => this.a.semana().size > 0);
  protected readonly comErro = computed(
    () => this.dias().find((d) => this.a.falha('semana', `dia${d.dia}`))?.dia ?? null,
  );
  protected readonly diferemDaSegunda = computed(() => {
    const [segunda, ...outros] = this.dias().map((d) => JSON.stringify(d.periodos));
    return segunda !== '[]' && outros.slice(0, 4).some((x) => x !== segunda);
  });
  /** O que deu errado sem ser num dia. */
  protected readonly falhaGeral = computed(() =>
    this.comErro() === null ? this.a.falha('semana') : null,
  );

  protected maisUm(d: Dia): void {
    const p = d.periodos;
    const fim = p.length ? emMinutos(p.at(-1)!.fecha, true) : null;
    if (fim === null) {
      this.noDia(d.dia, [...p, { abre: '09:00', fecha: '18:00' }]);
      return;
    }
    // Depois do que já existe, com uma hora de intervalo; perto da meia-noite, a pessoa acerta.
    const abre = Math.min(fim + 60, 1380);
    const novo = { abre: deMinutos(abre), fecha: deMinutos(Math.min(abre + 240, 1439)) };
    this.noDia(d.dia, [...p, novo]);
  }

  protected tirar(d: Dia, qual: number): void {
    this.noDia(
      d.dia,
      d.periodos.filter((_, j) => j !== qual),
    );
    this.focar(`[data-dia="${d.dia}"] .do-dia button`);
  }

  protected mudar(d: Dia, qual: number, mudanca: Partial<PeriodoNaTela>): void {
    this.noDia(
      d.dia,
      d.periodos.map((x, j) => (j === qual ? { ...x, ...mudanca } : x)),
    );
  }

  protected copiarDaSegunda(): void {
    const segunda = this.dias()[0].periodos;
    for (let dia = 2; dia <= 5; dia++) {
      this.noDia(
        dia,
        segunda.map((p) => ({ ...p })),
      );
    }
    this.focar('h3');
  }

  protected desfazer(): void {
    this.a.semFalha();
    this.a.semana.set(new Map());
    this.focar('h3');
  }

  protected async salvar(): Promise<void> {
    const mudados = this.a.semana();
    const semana = [...mudados].map(([dia, periodos]) => ({
      dia,
      periodos: periodos.map((p) => ({ abre: emMinutos(p.abre), fecha: emMinutos(p.fecha, true) })),
    }));
    if (await this.a.gravar('semana', (api) => api.semana(semana))) {
      // Um dia mudado enquanto gravava ainda não foi.
      this.a.semana.update((l) => new Map([...l].filter(([dia, p]) => mudados.get(dia) !== p)));
      this.focar('h3');
    } else {
      this.irAoErro();
    }
  }

  /** Um dia igual ao que já vale não é mudança. */
  private noDia(dia: number, periodos: PeriodoNaTela[]): void {
    this.a.semFalha();
    const vale = this.noServidor().find((d) => d.dia === dia)?.periodos;
    this.a.semana.update((antes) => {
      const l = new Map(antes);
      if (JSON.stringify(vale) === JSON.stringify(periodos)) l.delete(dia);
      else l.set(dia, periodos);
      return l;
    });
  }

  /** O dia recusado pode estar fora da tela: no celular, o botão de salvar fica preso no pé. */
  private irAoErro(): void {
    afterNextRender(
      () => {
        const linha = this.pagina.querySelector(`[data-dia="${this.comErro()}"]`);
        linha?.scrollIntoView({ block: 'center' });
        (
          linha?.querySelector<HTMLElement>('[aria-invalid]') ??
          linha?.querySelector<HTMLElement>('button')
        )?.focus({ preventScroll: true });
      },
      { injector: this.injetor },
    );
  }
}

interface Dia {
  dia: number;
  periodos: PeriodoNaTela[];
}

function paraATela(semana: DiaDaSemana[]): Dia[] {
  return semana.map((d) => ({
    dia: d.dia,
    periodos: d.periodos.map((p) => ({ abre: deMinutos(p.abre), fecha: deMinutos(p.fecha) })),
  }));
}
