import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { salvarBlob } from '../../compartilhado/download';
import { Icone } from '../icone';
import { Horario, PortalEstado } from '../portal-estado';
import { arquivoDaAgenda, linkDoGoogle, NOMES_DOS_DIAS, textoDoHorario } from './agenda';
import { LETRAS_DOS_DIAS } from './contas-da-jornada';

let contador = 0;

const HORA_AGORA = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * "Agendar meu horário": a pessoa escolhe os dias, a hora e quanto tempo, e leva o horário para a
 * agenda dela (o arquivo .ics ou o Google Agenda), com aviso 10 minutos antes. O horário fica guardado
 * na conta para a jornada lembrar; só a pessoa vê.
 */
@Component({
  selector: 'app-agendar-dialogo',
  imports: [Icone],
  template: `
    <dialog
      #dialogo
      [attr.aria-labelledby]="id + '-titulo'"
      (click)="fecharPeloFundo($event)"
      (close)="devolverOFoco()"
    >
      <div class="d-corpo">
        <div class="d-topo">
          <h2 [id]="id + '-titulo'" class="d-titulo">Agendar meu horário</h2>
          <button type="button" class="d-fechar" aria-label="Fechar" (click)="fechar()">
            <app-icone nome="fechar" [tamanho]="22" />
          </button>
        </div>
        <p class="j-texto">
          Um horário fixo na agenda ajuda a manter o ritmo. Escolha quando você vai estudar.
        </p>

        <fieldset class="pilulas">
          <legend>Em que dias?</legend>
          <div>
            @for (letra of letras; track $index; let i = $index) {
              <label class="pilula">
                <input
                  type="checkbox"
                  [checked]="dias().includes(i)"
                  (change)="alternarDia(i)"
                  [attr.aria-label]="nomes[i]"
                />
                <span aria-hidden="true">{{ letra }}</span>
              </label>
            }
          </div>
        </fieldset>

        <div class="linha-hora">
          <label class="campo">
            <span>Que horas?</span>
            <input type="time" [value]="hora()" (change)="mudarHora($event)" step="900" required />
          </label>
        </div>

        <fieldset class="pilulas">
          <legend>Por quanto tempo?</legend>
          <div>
            @for (m of [15, 30, 60]; track m) {
              <label class="pilula">
                <input
                  type="radio"
                  [name]="id + '-duracao'"
                  [checked]="minutos() === m"
                  (change)="minutos.set(m)"
                />
                {{ m }} min
              </label>
            }
          </div>
        </fieldset>

        <p class="resumo" aria-live="polite">{{ resumo() }}</p>

        <div class="botoes">
          <button
            type="button"
            class="j-botao j-botao-verde"
            [disabled]="!valido()"
            (click)="baixar()"
          >
            <app-icone nome="calendario" [tamanho]="20" />Adicionar à agenda
          </button>
          <a
            class="j-botao j-botao-cinza"
            [attr.href]="valido() ? google() : null"
            [attr.aria-disabled]="!valido()"
            target="_blank"
            rel="noopener noreferrer"
            (click)="guardar()"
          >
            Abrir no Google Agenda<span class="sr-only"> (abre em outra aba)</span>
          </a>
        </div>
        <p class="dica">
          "Adicionar à agenda" baixa um arquivo que abre na agenda do iPhone, do Outlook e das
          outras.
        </p>
        <p class="j-quem"><app-icone nome="olho" [tamanho]="16" />Só você vê seu horário.</p>
      </div>
    </dialog>
  `,
  styleUrls: ['./jornada-base.css', './dialogo-da-jornada.css'],
  styles: `
    .linha-hora {
      margin-top: 18px;
    }
    .campo {
      display: grid;
      gap: 8px;
      color: var(--pl-texto-2);
      font-size: 15px;
    }
    .campo input {
      width: 100%;
      max-width: 200px;
      min-height: 48px;
      padding: 0 14px;
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.06);
      color: #fff;
      color-scheme: dark;
      font: 600 18px var(--pl-fonte);
    }
    .resumo {
      margin: 18px 0 0;
      font-size: 16px;
      font-weight: 600;
    }
    .botoes {
      display: grid;
      gap: 10px;
      margin-top: 16px;
    }
    .botoes [disabled],
    .botoes [aria-disabled='true'] {
      opacity: 0.45;
      pointer-events: none;
    }
    .dica {
      margin: 12px 0 0;
      color: var(--pl-texto-3);
      font-size: 13px;
      line-height: 1.45;
    }
  `,
})
export class AgendarDialogo {
  readonly hoje = input.required<string>();
  /** O horário sugerido pelo ritmo da pessoa (o dia e a hora em que mais estuda). */
  readonly sugestao = input<Horario | null>(null);
  /**
   * Fechou (no X, no Esc ou no fundo). `true`: o foco voltou para quem abriu; `false`: o botão de
   * origem sumiu (ex.: o passo "Agendar" ficou feito) e quem usa a janela decide para onde ele vai.
   */
  readonly fechada = output<boolean>();

  private readonly estado = inject(PortalEstado);
  /** Os ids e os grupos de rádio desta janela (duas na página não se misturam). */
  protected readonly id = `agendar-${++contador}`;
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly letras = LETRAS_DOS_DIAS;
  protected readonly nomes = NOMES_DOS_DIAS;

  protected readonly dias = signal<number[]>([0]);
  protected readonly hora = signal('08:00');
  protected readonly minutos = signal(30);

  protected readonly horario = computed<Horario>(() => ({
    dias: this.dias(),
    hora: this.hora(),
    minutos: this.minutos(),
  }));
  protected readonly valido = computed(
    () => this.dias().length > 0 && /^\d{2}:\d{2}$/.test(this.hora()),
  );
  protected readonly resumo = computed(() =>
    this.valido() ? textoDoHorario(this.horario()) : 'Escolha pelo menos um dia e a hora.',
  );
  protected readonly google = computed(() =>
    linkDoGoogle(this.horario(), this.hoje(), this.agora(), this.endereco()),
  );

  private origem: HTMLElement | null = null;

  /** Abre com o horário guardado (ou o sugerido); `origem` é o botão que abriu (o foco volta para ele). */
  abrir(origem?: EventTarget | null): void {
    this.origem = origem instanceof HTMLElement ? origem : null;
    const h = this.estado.jornada().horario ??
      this.sugestao() ?? { dias: [0], hora: '08:00', minutos: 30 };
    this.dias.set([...h.dias]);
    this.hora.set(h.hora);
    this.minutos.set(h.minutos);
    this.dialogo().nativeElement.showModal();
  }

  /** Ao fechar (no X, no Pronto, no Esc ou no fundo), o foco volta para quem abriu a janela. */
  protected devolverOFoco(): void {
    const origem = this.origem;
    this.origem = null;
    if (origem?.isConnected) {
      origem.focus();
      this.fechada.emit(true);
      return;
    }
    this.fechada.emit(false);
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  protected alternarDia(dia: number): void {
    this.dias.update((d) =>
      d.includes(dia) ? d.filter((x) => x !== dia) : [...d, dia].sort((a, b) => a - b),
    );
  }

  protected mudarHora(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (valor) this.hora.set(valor.slice(0, 5));
  }

  protected baixar(): void {
    if (!this.valido()) return;
    const ics = arquivoDaAgenda(
      this.horario(),
      this.hoje(),
      this.agora(),
      new Date(),
      this.endereco(),
      `${crypto.randomUUID()}@portal-do-lider`,
    );
    salvarBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), 'horario-de-estudo.ics');
    this.guardar();
  }

  /** Guarda o horário na conta (a jornada mostra "Seu horário"). */
  protected guardar(): void {
    if (this.valido()) this.estado.guardarHorario(this.horario());
  }

  private agora(): string {
    return HORA_AGORA.format(new Date());
  }

  private endereco(): string {
    return `${location.origin}/portal-lider/minha-jornada`;
  }
}
