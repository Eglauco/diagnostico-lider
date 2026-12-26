import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { quando } from '../../compartilhado/formatos';
import { AjusteDaEquipe } from './ajuste-da-equipe';
import { AjusteDasProntas } from './ajuste-das-prontas';
import { AjusteDasRegras } from './ajuste-das-regras';
import { AjusteDeAgora } from './ajuste-de-agora';
import { AjusteDoHorario } from './ajuste-do-horario';
import { AjusteDoRegistro } from './ajuste-do-registro';
import { AjusteDosAssuntos } from './ajuste-dos-assuntos';
import { CentralDoSuporte } from './central-do-suporte';
import { OsAjustes } from './os-ajustes';

const PARTES = [
  { id: 'agora', nome: 'Agora' },
  { id: 'horario', nome: 'Horário' },
  { id: 'assuntos', nome: 'Assuntos e dicas' },
  { id: 'prontas', nome: 'Respostas prontas' },
  { id: 'regras', nome: 'Tempos, e-mails e guarda' },
  { id: 'equipe', nome: 'Quem atende' },
  { id: 'registro', nome: 'Registro' },
];

/** Suporte › Ajustes: uma parte por vez (?parte=), com o índice ao lado no computador e numa lista no celular. */
@Component({
  selector: 'app-ajustes-do-suporte',
  imports: [
    AjusteDaEquipe,
    AjusteDasProntas,
    AjusteDasRegras,
    AjusteDeAgora,
    AjusteDoHorario,
    AjusteDoRegistro,
    AjusteDosAssuntos,
    NgTemplateOutlet,
    RouterLink,
  ],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes-do-suporte.css'],
  template: `
    <h2 class="sr-only">Ajustes do Suporte</h2>
    <ng-template #quem>
      @if (a.ajustes(); as t) {
        @if (t.alteradoEm) {
          <p class="mudou">
            Última mudança: {{ quando(t.alteradoEm) }}, por
            {{ t.alteradoPor ?? 'alguém da equipe' }}.
          </p>
        }
      }
    </ng-template>
    <div class="partes">
      <nav aria-label="Partes dos ajustes">
        @for (p of partes; track p.id) {
          <a
            [routerLink]="[]"
            [queryParams]="{ aba: 'ajustes', parte: p.id }"
            [attr.aria-current]="parte() === p.id ? 'page' : null"
            >{{ p.nome }}</a
          >
        }
        <ng-container [ngTemplateOutlet]="quem" />
      </nav>
      <div class="qual">
        <label>
          O que ajustar
          <select #qual class="linha" (change)="ir(qual.value)">
            @for (p of partes; track p.id) {
              <option [value]="p.id" [selected]="parte() === p.id">{{ p.nome }}</option>
            }
          </select>
        </label>
        <ng-container [ngTemplateOutlet]="quem" />
      </div>

      <div>
        @if (a.ajustes(); as t) {
          @switch (parte()) {
            @case ('horario') {
              <app-ajuste-do-horario [t]="t" />
            }
            @case ('assuntos') {
              <app-ajuste-dos-assuntos [t]="t" />
            }
            @case ('prontas') {
              <app-ajuste-das-prontas [t]="t" />
            }
            @case ('regras') {
              <app-ajuste-das-regras [t]="t" />
            }
            @case ('equipe') {
              <app-ajuste-da-equipe />
            }
            @case ('registro') {
              <app-ajuste-do-registro />
            }
            @default {
              <app-ajuste-de-agora [t]="t" />
            }
          }
        } @else if (a.naoAbriu(); as f) {
          <div class="aviso" role="alert">
            <p>{{ f }}</p>
            <button type="button" class="botao-mesa" (click)="a.ler()">Tentar de novo</button>
          </div>
        } @else {
          <div class="esqueleto" aria-busy="true">
            <span class="sr-only">Abrindo os ajustes…</span>
          </div>
        }
      </div>
    </div>
  `,
})
export class AjustesDoSuporte {
  protected readonly a = inject(OsAjustes);
  private readonly router = inject(Router);
  private readonly parametros = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });

  protected readonly quando = quando;
  protected readonly partes = PARTES;
  protected readonly parte = computed(() => {
    const pedida = this.parametros().get('parte');
    return PARTES.find((p) => p.id === pedida)?.id ?? 'agora';
  });

  constructor() {
    const central = inject(CentralDoSuporte);
    void this.a.ler();
    inject(DestroyRef).onDestroy(central.acompanhar());
    // Outra pessoa mudou algo, ou o Suporte abriu ou fechou enquanto isto estava na tela.
    effect(() => {
      const mesa = central.mesa();
      const t = untracked(this.a.ajustes);
      if (!mesa || !t || untracked(this.a.gravando)) return;
      const igual =
        mesa.ajustadoEm === t.alteradoEm &&
        JSON.stringify(mesa.funcionamento) === JSON.stringify(t.funcionamento);
      if (!igual) void this.a.ler();
    });
    // O erro é da parte em que aconteceu.
    effect(() => {
      this.parte();
      untracked(() => this.a.semFalha());
    });
  }

  protected ir(parte: string): void {
    void this.router.navigate([], { queryParams: { aba: 'ajustes', parte } });
  }
}
