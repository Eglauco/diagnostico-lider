import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { MANTER_ROLAGEM, mostrarNaFileira } from '../../compartilhado/rolagem';
import { AjustesDoSuporte } from './ajustes-do-suporte';
import { CentralDoSuporte } from './central-do-suporte';
import { EstadoDeQuemAtende } from './estado-de-quem-atende';
import { HistoricoDoSuporte } from './historico-do-suporte';
import { MesaDoSuporte } from './mesa-do-suporte';
import { NumerosDoSuporte } from './numeros-do-suporte';
import { OsAjustes } from './os-ajustes';

type Aba = 'atender' | 'historico' | 'numeros' | 'ajustes';

/**
 * O Suporte no painel: a mesa em que a equipe atende ao vivo (?atendimento=), o histórico (?aba=historico), os números
 * (?aba=numeros) e os ajustes (?aba=ajustes). O cabeçalho é baixo de propósito: a altura da tela é da conversa.
 */
@Component({
  selector: 'app-suporte-pagina',
  imports: [
    AjustesDoSuporte,
    EstadoDeQuemAtende,
    HistoricoDoSuporte,
    MesaDoSuporte,
    NumerosDoSuporte,
    RouterLink,
  ],
  // O que foi escrito nos Ajustes e não foi salvo continua lá depois de uma ida à mesa.
  providers: [OsAjustes],
  styleUrls: ['./suporte.css', './suporte-pagina.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 sm:px-6 lg:px-8" [class.de-altura-cheia]="alturaCheia()">
      <header>
        <h1>Suporte</h1>
        <app-estado-de-quem-atende />
        <nav #abas aria-label="Partes do Suporte">
          <a
            [routerLink]="[]"
            [queryParams]="{ atendimento: ultima() }"
            [attr.aria-current]="atual() === 'atender' ? 'page' : null"
          >
            Atender
            @if (central.numero(); as n) {
              <span class="numero"
                ><span aria-hidden="true">{{ n > 99 ? '99+' : n }}</span
                ><span class="sr-only">, {{ n }} esperando</span></span
              >
            }
          </a>
          <a
            [routerLink]="[]"
            [queryParams]="{ aba: 'historico' }"
            [attr.aria-current]="atual() === 'historico' ? 'page' : null"
            >Histórico</a
          >
          <a
            [routerLink]="[]"
            [queryParams]="{ aba: 'numeros' }"
            [attr.aria-current]="atual() === 'numeros' ? 'page' : null"
            >Números</a
          >
          <a
            [routerLink]="[]"
            [queryParams]="{ aba: 'ajustes' }"
            [attr.aria-current]="atual() === 'ajustes' ? 'page' : null"
            >Ajustes</a
          >
        </nav>
      </header>

      @if (central.semLinha()) {
        <p class="sem-linha" role="status">
          Sem conexão com o servidor. Tentando de novo; o que você escrever fica guardado aqui.
        </p>
      }

      @switch (atual()) {
        @case ('atender') {
          <app-mesa-do-suporte [atendimento]="aberto()" />
        }
        @case ('historico') {
          <app-historico-do-suporte
            [hidden]="aberto() !== null"
            [aVista]="aberto() === null"
            (abriu)="guardarRolagem()"
          />
          @if (aberto() !== null) {
            <app-mesa-do-suporte
              [atendimento]="aberto()"
              [comLista]="false"
              (voltou)="voltarAoHistorico()"
            />
          }
        }
        @case ('numeros') {
          <app-numeros-do-suporte />
        }
        @case ('ajustes') {
          <app-ajustes-do-suporte />
        }
      }
    </main>
  `,
})
export class SuportePagina {
  protected readonly central = inject(CentralDoSuporte);
  private readonly router = inject(Router);
  private readonly abas = viewChild.required<ElementRef<HTMLElement>>('abas');

  /** ?aba=: vazia é Atender. */
  readonly aba = input<string | undefined>();
  /** ?atendimento=: o que está aberto. */
  readonly atendimento = input<string | undefined>();

  protected readonly atual = computed<Aba>(() => {
    const aba = this.aba();
    return aba === 'historico' || aba === 'numeros' || aba === 'ajustes' ? aba : 'atender';
  });
  protected readonly aberto = computed(() => {
    const id = Number(this.atendimento());
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  protected readonly alturaCheia = computed(
    () => this.atual() === 'atender' || (this.atual() === 'historico' && this.aberto() !== null),
  );

  /** A conversa que estava aberta em Atender: ir ao histórico e voltar não a perde. */
  protected readonly ultima = signal<number | null>(null);
  private rolagem = 0;

  constructor() {
    effect(() => {
      if (this.atual() === 'atender') {
        const id = this.aberto();
        untracked(() => this.ultima.set(id));
      }
    });
    // No celular, as abas rolam para o lado: a que está aberta fica inteira na tela.
    afterRenderEffect(() => {
      this.atual();
      const abas = this.abas().nativeElement;
      mostrarNaFileira(abas, abas.querySelector('[aria-current]'));
    });
  }

  protected guardarRolagem(): void {
    this.rolagem = window.scrollY;
  }

  protected async voltarAoHistorico(): Promise<void> {
    await this.router.navigate([], {
      queryParams: { atendimento: null },
      queryParamsHandling: 'merge',
      state: MANTER_ROLAGEM,
    });
    setTimeout(() => window.scrollTo(0, this.rolagem));
  }
}
