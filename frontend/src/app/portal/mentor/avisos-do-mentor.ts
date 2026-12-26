import { Component, ElementRef, inject, signal } from '@angular/core';

import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { AvisoPorEmail, MentorDoPortal } from './mentor-do-portal';

const OPCOES: readonly { id: AvisoPorEmail; nome: string; explica: string }[] = [
  {
    id: 'NA_HORA',
    nome: 'Na hora',
    explica: 'A primeira pergunta chega logo; as seguintes vêm juntas, no máximo a cada 3 horas.',
  },
  {
    id: 'UMA_VEZ_POR_DIA',
    nome: 'Uma vez por dia',
    explica: 'Às 8h, só quando houver pergunta nova.',
  },
  {
    id: 'DESLIGADO',
    nome: 'Não enviar',
    explica: 'As perguntas continuam no sino e no aplicativo.',
  },
];

/** Como o mentor quer saber das perguntas novas: o e-mail (três jeitos). O sino e o aplicativo avisam sempre. */
@Component({
  selector: 'app-avisos-do-mentor',
  host: { class: 'j-cartao', tabindex: '-1', role: 'region', 'aria-labelledby': 'avisos-mentor' },
  styleUrl: '../jornada/jornada-base.css',
  template: `
    <h2 id="avisos-mentor" class="j-sobre">Avisos por e-mail</h2>
    <fieldset [disabled]="salvando()">
      <legend>Quando avisar você de uma pergunta nova?</legend>
      @for (o of opcoes; track o.id) {
        <label>
          <input
            type="radio"
            name="aviso-do-mentor"
            [value]="o.id"
            [checked]="escolha() === o.id"
            (change)="salvar(o.id)"
          />
          <span
            ><b>{{ o.nome }}</b
            ><small>{{ o.explica }}</small></span
          >
        </label>
      }
    </fieldset>
    <p class="nota" role="status">{{ status() }}</p>
    <p class="nota">
      No aplicativo, o aviso chega no celular. Das 21h às 8h ele espera a manhã seguinte.
    </p>
  `,
  styles: `
    :host(:focus-visible) {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    fieldset {
      min-width: 0;
      margin: 10px 0 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0 0 6px;
      font-size: 17px;
      font-weight: 600;
      line-height: 1.3;
    }
    label {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      min-height: 48px;
      padding: 10px 0;
      cursor: pointer;
    }
    input {
      flex: none;
      width: 22px;
      height: 22px;
      margin: 0;
      accent-color: var(--pl-destaque);
      cursor: pointer;
    }
    input:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 3px;
    }
    label span {
      display: grid;
      gap: 2px;
    }
    b {
      font-size: 15px;
      line-height: 1.45;
    }
    small,
    .nota {
      color: var(--pl-texto-2);
      font-size: 13.5px;
      line-height: 1.45;
    }
    .nota {
      margin: 8px 0 0;
    }
    .nota:empty {
      display: none;
    }
  `,
})
export class AvisosDoMentor {
  private readonly mentor = inject(MentorDoPortal);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly opcoes = OPCOES;
  protected readonly escolha = signal<AvisoPorEmail | null>(null);
  protected readonly salvando = signal(false);
  protected readonly status = signal('');

  constructor() {
    this.mentor.avisos().then(
      (a) => this.escolha.set(a),
      () => this.status.set('Não deu para ler a sua escolha agora. Abra a página de novo.'),
    );
  }

  /** Leva até aqui (o link "Mudar os avisos" do e-mail). */
  mostrar(): void {
    this.host.nativeElement.scrollIntoView({ block: 'center' });
    this.host.nativeElement.focus({ preventScroll: true });
  }

  protected async salvar(nova: AvisoPorEmail): Promise<void> {
    const antes = this.escolha();
    this.escolha.set(nova);
    this.salvando.set(true);
    this.status.set('');
    try {
      this.escolha.set(await this.mentor.salvarAvisos(nova));
      this.status.set('Escolha salva.');
    } catch (e) {
      this.escolha.set(antes);
      this.status.set(falhaDe(e, 'Não deu para salvar agora. Tente de novo.'));
    } finally {
      this.salvando.set(false);
    }
  }
}
