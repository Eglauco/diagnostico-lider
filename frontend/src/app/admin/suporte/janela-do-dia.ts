import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { feriado } from '../../compartilhado/feriados';
import type { DiaDaSemana, DiaDiferente } from './dados-do-suporte';
import { daSemana, diaISO, diaPorExtenso } from './dias';
import { dasAs, deMinutos, emMinutos } from './horas-e-minutos';
import { JanelaDaCentral } from './janela-da-central';
import { mudouDesdeQueAbriu } from './mudou-desde-que-abriu';
import { OsAjustes } from './os-ajustes';

type Como = 'fechado' | 'outro' | 'semana';

/** Um dia que não segue a regra: fechado, com outro horário ou, num feriado, no horário de sempre. O motivo só a equipe vê. */
@Component({
  selector: 'app-janela-do-dia',
  imports: [JanelaDaCentral],
  styleUrls: ['./suporte.css', './formulario-da-central.css'],
  styles: `
    .horas {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 12px;
      color: var(--color-abeto-2);
    }
    .horas input.linha {
      width: 8rem;
    }
    fieldset {
      margin-top: 20px;
    }
  `,
  template: `
    <app-janela-da-central
      [titulo]="novo() ? 'Um dia diferente' : 'Mudar o dia'"
      [ocupada]="!!a.gravando()"
      [porSalvar]="porSalvar()"
      (fechou)="fechou.emit()"
    >
      <label class="nome-do-campo" for="dia-diferente">Que dia?</label>
      <input
        id="dia-diferente"
        type="date"
        class="linha"
        [min]="hoje"
        [value]="quando()"
        [disabled]="!novo()"
        [attr.aria-invalid]="falha('dia') ? true : null"
        (change)="mudou(); quando.set($any($event.target).value)"
      />
      @if (quando()) {
        <p class="ajuda">
          Cai em {{ porExtenso(quando()) }}.
          @if (novo() && ocupados().includes(quando())) {
            Este dia já está marcado: salvar troca o que havia.
          }
        </p>
      }
      @if (falha('dia'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }

      <fieldset>
        <legend>Como vai ser?</legend>
        @if (deSempre(); as horas) {
          <label class="escolha">
            <input
              type="radio"
              name="como-o-dia"
              [checked]="vale() === 'semana'"
              (change)="mudou(); como.set('semana')"
            />
            <span
              >No horário de sempre<small>{{ horas }}</small></span
            >
          </label>
        }
        <label class="escolha">
          <input
            type="radio"
            name="como-o-dia"
            [checked]="vale() === 'fechado'"
            (change)="mudou(); como.set('fechado')"
          />
          <span>Fechado o dia todo</span>
        </label>
        <label class="escolha">
          <input
            type="radio"
            name="como-o-dia"
            [checked]="vale() === 'outro'"
            (change)="mudou(); como.set('outro')"
          />
          <span>Com outro horário</span>
        </label>
      </fieldset>
      @if (vale() === 'outro') {
        <div class="horas">
          <input
            type="time"
            class="linha"
            aria-label="Abre às"
            [value]="abre()"
            [attr.aria-invalid]="falha('abre') ? true : null"
            (change)="mudou(); abre.set($any($event.target).value)"
          />
          às
          <input
            type="time"
            class="linha"
            aria-label="Fecha às"
            [value]="fecha()"
            [attr.aria-invalid]="falha('abre') ? true : null"
            (change)="mudou(); fecha.set($any($event.target).value)"
          />
        </div>
      }
      @if (falha('abre'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }

      <label class="nome-do-campo" for="motivo-do-dia">Por quê?</label>
      <input
        id="motivo-do-dia"
        class="linha"
        maxlength="80"
        placeholder="Véspera de Natal"
        [value]="motivo()"
        [attr.aria-invalid]="falha('motivo') ? true : null"
        (input)="mudou(); motivo.set($any($event.target).value)"
      />
      <p class="ajuda">Só a equipe vê o motivo.</p>
      @if (falha('motivo'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
      @if (falhaGeral(); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }

      <div pe class="botoes lado-a-lado">
        <button
          type="button"
          class="botao-mesa forte grande"
          [disabled]="!!a.gravando()"
          (click)="salvar()"
        >
          {{ a.gravando() === 'dia' ? 'Salvando…' : 'Salvar' }}
        </button>
        @if (!novo()) {
          <button
            type="button"
            class="botao-mesa grande"
            [disabled]="!!a.gravando()"
            (click)="tirar()"
          >
            Voltar ao horário da semana
          </button>
        }
      </div>
    </app-janela-da-central>
  `,
})
export class JanelaDoDia {
  protected readonly a = inject(OsAjustes);
  private readonly janela = viewChild.required(JanelaDaCentral);

  readonly dia = input.required<DiaDiferente>();
  readonly novo = input(false);
  /** Os dias que já têm um horário próprio. */
  readonly ocupados = input<string[]>([]);
  /** A tabela da semana e se os feriados fecham: dizem se este dia pode seguir o horário de sempre. */
  readonly semana = input.required<DiaDaSemana[]>();
  readonly fechaNosFeriados = input.required<boolean>();
  readonly fechou = output();

  protected readonly hoje = diaISO(new Date());
  protected readonly porExtenso = diaPorExtenso;
  protected readonly quando = linkedSignal(() => this.dia().dia);
  protected readonly como = linkedSignal<Como>(() => {
    const d = this.dia();
    return d.semana ? 'semana' : d.abre === null ? 'fechado' : 'outro';
  });
  protected readonly abre = linkedSignal(() => deMinutos(this.dia().abre ?? 540));
  protected readonly fecha = linkedSignal(() => deMinutos(this.dia().fecha ?? 720));
  protected readonly motivo = linkedSignal(() => this.dia().motivo);
  private readonly faltaAHora = signal(false);

  /** "Das 9h às 12h e das 13h às 18h": só num feriado que fecharia (nulo: não é o caso, ou neste dia da semana não se atende). */
  protected readonly deSempre = computed(() => {
    const dia = this.quando();
    if (!dia || !(this.dia().semana || (this.fechaNosFeriados() && feriado(dia)))) return null;
    const horas = (this.semana()[daSemana(dia)]?.periodos ?? [])
      .filter((p) => p.abre !== null && p.fecha !== null)
      .map((p, i) => (i ? dasAs(p.abre!, p.fecha!).toLowerCase() : dasAs(p.abre!, p.fecha!)));
    if (!horas.length) return null;
    return [horas.slice(0, -1).join(', '), horas.at(-1)].filter(Boolean).join(' e ');
  });
  /** O dia mudou para um que não pode seguir o horário de sempre: fica fechado. */
  protected readonly vale = computed<Como>(() =>
    this.como() === 'semana' && !this.deSempre() ? 'fechado' : this.como(),
  );
  protected readonly porSalvar = mudouDesdeQueAbriu(() => [
    this.quando(),
    this.vale(),
    this.abre(),
    this.fecha(),
    this.motivo(),
  ]);
  /** O que deu errado sem ser num campo desta janela. */
  protected readonly falhaGeral = computed(() =>
    ['dia', 'abre', 'motivo'].some((c) => this.falha(c)) ? null : this.a.falha('dia'),
  );

  protected falha(campo: string): string | null {
    if (campo === 'abre' && this.faltaAHora()) return 'Escolha a hora de abrir e a de fechar.';
    return this.a.falha('dia', campo);
  }

  /** O erro era do que estava escrito antes. */
  protected mudou(): void {
    this.faltaAHora.set(false);
    this.a.semFalha();
  }

  protected async salvar(): Promise<void> {
    const outro = this.vale() === 'outro';
    if (outro && (!this.abre() || !this.fecha())) {
      this.faltaAHora.set(true);
      this.janela().mostrarAFalha();
      return;
    }
    const dia: DiaDiferente = {
      // Um campo de data vazio vai como nulo: o servidor responde na linha do dia.
      dia: (this.quando() || null) as string,
      abre: outro ? emMinutos(this.abre()) : null,
      fecha: outro ? emMinutos(this.fecha(), true) : null,
      motivo: this.motivo(),
      semana: this.vale() === 'semana',
    };
    if (await this.a.gravar('dia', (api) => api.dia(dia))) this.janela().fechar();
    else this.janela().mostrarAFalha();
  }

  protected async tirar(): Promise<void> {
    if (await this.a.gravar('dia', (api) => api.tirarDia(this.dia().dia))) this.janela().fechar();
  }
}
