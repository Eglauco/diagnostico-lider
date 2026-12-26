import { Component, inject, input, output, signal } from '@angular/core';

import { dataCompleta } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import type { Registro } from './dados-do-suporte';
import { JanelaDaCentral } from './janela-da-central';
import { LinhasDoRegistro } from './linhas-do-registro';
import { SuporteApi } from './suporte-api';

/** O registro de um atendimento: cada passo, com a hora e quem fez, e a conferência que mostra que nada foi mudado. */
@Component({
  selector: 'app-janela-do-registro',
  imports: [Icone, JanelaDaCentral, LinhasDoRegistro],
  styleUrls: ['./suporte.css', './formulario-da-central.css'],
  template: `
    <app-janela-da-central
      larga
      [titulo]="'Registro do atendimento ' + protocolo()"
      (fechou)="fechou.emit()"
    >
      @if (registro(); as r) {
        <p class="selo" [class.quebrado]="!r.integro" [class.em-parte]="r.integro && !r.completo">
          <app-icone [nome]="r.integro && r.completo ? 'cadeado' : 'alerta'" [tamanho]="20" />
          <span>
            <strong>{{
              !r.integro
                ? 'O registro não confere'
                : r.completo
                  ? 'Registro conferido'
                  : 'Registro conferido em parte'
            }}</strong>
            {{ r.conferencia }}
            @if (!r.integro) {
              Guarde o PDF e avise quem cuida do sistema.
            }
            Conferido {{ quando(r.conferidoEm) }}.
          </span>
        </p>
        <app-linhas-do-registro [linhas]="r.linhas" />
      } @else if (falha()) {
        <p class="falha" role="alert">{{ falha() }}</p>
        <button type="button" class="botao-mesa mt-3" (click)="ler()">Tentar de novo</button>
      } @else {
        <p class="vazio" aria-busy="true">Conferindo o registro…</p>
      }
      <div pe class="botoes">
        <a class="botao-mesa forte grande" [href]="pdf()" download>
          <app-icone nome="baixar" [tamanho]="19" />
          Baixar em PDF
        </a>
      </div>
    </app-janela-da-central>
  `,
  styles: `
    .selo {
      display: flex;
      gap: 12px;
      margin-bottom: 18px;
      padding: 14px 16px;
      border-radius: 16px;
      background: var(--color-ascensao-suave);
      color: #135c3d;
      font-size: 14.5px;
      line-height: 1.45;
    }
    .selo.em-parte {
      background: var(--color-plato-suave);
      color: var(--tom-atencao);
    }
    .selo.quebrado {
      background: var(--color-travada-suave);
      color: var(--tom-urgente);
    }
    .selo strong {
      display: block;
      font-size: 15.5px;
    }
  `,
})
export class JanelaDoRegistro {
  private readonly api = inject(SuporteApi);

  readonly atendimento = input.required<number>();
  readonly protocolo = input.required<string>();
  readonly fechou = output();

  protected readonly registro = signal<Registro | null>(null);
  protected readonly falha = signal<string | null>(null);

  constructor() {
    queueMicrotask(() => void this.ler());
  }

  protected pdf(): string {
    return this.api.enderecoDoPdf(this.atendimento());
  }

  protected quando(iso: string): string {
    return `em ${dataCompleta(iso)}`;
  }

  protected async ler(): Promise<void> {
    this.falha.set(null);
    try {
      this.registro.set(await this.api.registro(this.atendimento()));
    } catch (e) {
      this.falha.set(falhaDe(e, 'Não deu para abrir o registro. Confira a internet.'));
    }
  }
}
