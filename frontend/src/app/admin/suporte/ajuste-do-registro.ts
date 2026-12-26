import { Component, inject, signal } from '@angular/core';

import { dataCompleta } from '../../compartilhado/formatos';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import type { Conferido, LinhaDoRegistro } from './dados-do-suporte';
import { LinhasDoRegistro } from './linhas-do-registro';
import { SuporteApi } from './suporte-api';

/** O registro do que não é de um atendimento: os ajustes, quem entrou e saiu do atendimento, as buscas e as planilhas. */
@Component({
  selector: 'app-ajuste-do-registro',
  imports: [Icone, LinhasDoRegistro],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes.css'],
  styles: `
    .selo {
      display: flex;
      gap: 12px;
      margin: 16px 0;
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
    app-linhas-do-registro {
      display: block;
      margin-top: 16px;
    }
    .mais {
      margin-top: 16px;
    }
  `,
  template: `
    <section class="quadro" aria-labelledby="ajuste-registro">
      <div class="cabeca">
        <div>
          <h3 id="ajuste-registro">Registro do Suporte</h3>
          <p class="explica">
            Quem mudou os ajustes, quem entrou e saiu do atendimento e quem baixou planilhas. O
            registro de cada conversa fica no menu dela. Ninguém apaga nem muda uma linha.
          </p>
        </div>
        <button
          type="button"
          class="botao-mesa"
          [attr.aria-disabled]="conferindo() || null"
          (click)="conferir()"
        >
          <app-icone nome="cadeado" [tamanho]="18" />
          {{ conferindo() ? 'Conferindo…' : 'Conferir o registro' }}
        </button>
      </div>
      @if (naoConferiu(); as f) {
        <p class="falha" role="alert">{{ f }}</p>
      }
      @if (conferido(); as c) {
        <p
          class="selo"
          [class.quebrado]="!c.integro"
          [class.em-parte]="c.integro && !c.completo"
          role="status"
        >
          <app-icone [nome]="c.integro && c.completo ? 'cadeado' : 'alerta'" [tamanho]="20" />
          <span>
            {{ c.conferencia }} Conferido em {{ quando(c.conferidoEm) }}.
            @if (!c.integro) {
              Avise quem cuida do sistema.
            }
          </span>
        </p>
      }
      @if (linhas().length) {
        <app-linhas-do-registro [linhas]="linhas()" />
      } @else if (!lendo() && !falha()) {
        <p class="sem">Nada registrado ainda.</p>
      }
      @if (falha(); as f) {
        <p class="falha" role="alert">{{ f }}</p>
      }
      @if (temMais() || falha()) {
        <button
          type="button"
          class="botao-mesa mais"
          [attr.aria-disabled]="lendo() || null"
          (click)="ler()"
        >
          {{ lendo() ? 'Abrindo…' : falha() ? 'Tentar de novo' : 'Ver mais antigos' }}
        </button>
      }
    </section>
  `,
})
export class AjusteDoRegistro {
  private readonly api = inject(SuporteApi);

  protected readonly quando = dataCompleta;
  protected readonly linhas = signal<LinhaDoRegistro[]>([]);
  protected readonly temMais = signal(false);
  protected readonly lendo = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly naoConferiu = signal<string | null>(null);
  protected readonly conferido = signal<Conferido | null>(null);
  protected readonly conferindo = signal(false);

  constructor() {
    void this.ler();
  }

  protected async ler(): Promise<void> {
    if (this.lendo()) return;
    this.lendo.set(true);
    this.falha.set(null);
    try {
      const mais = await this.api.registroGeral(this.linhas().at(-1)?.seq ?? null);
      this.linhas.update((l) => [...l, ...mais.linhas]);
      this.temMais.set(mais.temMais);
    } catch (e) {
      this.falha.set(falhaDe(e, 'Não deu para abrir o registro. Confira a internet.'));
    } finally {
      this.lendo.set(false);
    }
  }

  protected async conferir(): Promise<void> {
    if (this.conferindo()) return;
    this.conferindo.set(true);
    this.naoConferiu.set(null);
    try {
      this.conferido.set(await this.api.conferirORegistro());
    } catch (e) {
      this.naoConferiu.set(falhaDe(e, 'Não deu para conferir agora. Confira a internet.'));
    } finally {
      this.conferindo.set(false);
    }
  }
}
