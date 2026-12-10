import { Component, computed, ElementRef, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Titulo } from '../catalogo';
import { Icone } from '../icone';
import { Horario, PortalEstado } from '../portal-estado';
import { AgendarDialogo } from './agendar-dialogo';

interface Passo {
  id: string;
  nome: string;
  feito: boolean;
  /** O caminho para fazer (null: sem botão). */
  link: string[] | null;
  acao: string;
}

/**
 * Seus primeiros passos: o roteiro de quem chegou agora (o diagnóstico já conta como feito), da
 * primeira aula ao horário fixo na agenda. Some quando a pessoa fecha (ou na visita seguinte a
 * tudo feito; feito o último passo aqui, fica para comemorar).
 */
@Component({
  selector: 'app-primeiros-passos',
  imports: [RouterLink, Icone, AgendarDialogo],
  template: `
    <section class="j-cartao primeiros" aria-labelledby="primeiros-titulo">
      <div class="topo">
        <div>
          <h2 id="primeiros-titulo" class="j-titulo" tabindex="-1" #titulo>
            Seus primeiros passos
          </h2>
          <p class="j-texto" aria-live="polite">
            @switch (passos().length - feitos()) {
              @case (0) {
                Tudo feito. Agora é manter o ritmo, semana a semana.
              }
              @case (1) {
                Falta só um, e leva poucos minutos.
              }
              @default {
                {{ feitos() }} de {{ passos().length }} feitos. Cada um leva poucos minutos.
              }
            }
          </p>
        </div>
        <button
          type="button"
          class="fechar"
          aria-label="Fechar os primeiros passos"
          (click)="fechar()"
        >
          <app-icone nome="fechar" [tamanho]="20" />
        </button>
      </div>
      <ol class="lista">
        @for (p of passos(); track p.id; let i = $index) {
          <li [class.feito]="p.feito">
            <span class="marca" aria-hidden="true">
              @if (p.feito) {
                <app-icone nome="ok" [tamanho]="16" [espessura]="3" />
              } @else {
                {{ i + 1 }}
              }
            </span>
            <span class="nome">
              {{ p.nome }}<span class="sr-only">{{ p.feito ? ': feito' : ': por fazer' }}</span>
            </span>
            @if (!p.feito) {
              @if (p.link) {
                <a class="ir" [routerLink]="p.link">{{ p.acao }}</a>
              } @else if (p.id === 'horario') {
                <button
                  type="button"
                  class="ir"
                  aria-haspopup="dialog"
                  (click)="agenda.abrir($event.currentTarget)"
                >
                  {{ p.acao }}
                </button>
              }
            }
          </li>
        }
      </ol>
    </section>
    <app-agendar-dialogo
      #agenda
      [hoje]="hoje()"
      [sugestao]="sugestao()"
      (fechada)="aoFecharAgenda($event)"
    />
  `,
  styleUrls: ['./jornada-base.css'],
  styles: `
    .topo {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .topo .j-titulo {
      margin: 0;
    }
    .topo .j-titulo:focus {
      outline: none;
    }
    .topo .j-texto {
      margin-top: 4px;
    }
    .fechar {
      display: grid;
      flex: none;
      place-items: center;
      width: 48px;
      height: 48px;
      margin: -10px -12px 0 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: #fff;
      cursor: pointer;
    }
    .fechar:hover {
      background: rgba(255, 255, 255, 0.1);
    }
    .lista {
      display: grid;
      gap: 8px;
      margin: 16px 0 0;
      padding: 0;
      list-style: none;
    }
    @media (min-width: 64rem) {
      .lista {
        grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
      }
    }
    .lista li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 12px;
      min-height: 60px;
      padding: 8px 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.06);
    }
    .marca {
      display: grid;
      flex: none;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.4);
      font-size: 13px;
      font-weight: 700;
    }
    .feito .marca {
      background: var(--pl-destaque);
      box-shadow: none;
      color: var(--pl-sobre-destaque);
    }
    .nome {
      flex: 1;
      min-width: 9rem;
      font-size: 15px;
      font-weight: 600;
    }
    .feito .nome {
      color: var(--pl-texto-2);
      font-weight: 500;
    }
    .ir {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      padding: 0 16px;
      border: 0;
      border-radius: 999px;
      background: #fff;
      color: #0b0b0c;
      font: 700 14px/1 var(--pl-fonte);
      text-decoration: none;
      cursor: pointer;
    }
    .ir:hover {
      background: rgba(255, 255, 255, 0.86);
    }
  `,
})
export class PrimeirosPassos {
  readonly comDiagnostico = input(false);
  readonly assistiu = input(false);
  readonly avaliou = input(false);
  /** O título para a primeira aula (o próximo passo). */
  readonly primeiro = input<Titulo | null>(null);
  /** A primeira avaliação por fazer: [id, módulo] (null: ainda nenhum módulo assistido inteiro). */
  readonly avaliacao = input<[string, number] | null>(null);
  readonly hoje = input.required<string>();
  readonly sugestao = input<Horario | null>(null);

  private readonly estado = inject(PortalEstado);
  private readonly titulo = viewChild.required<ElementRef<HTMLElement>>('titulo');

  protected readonly passos = computed<Passo[]>(() => {
    const lista: Passo[] = [];
    if (this.comDiagnostico())
      lista.push({
        id: 'diagnostico',
        nome: 'Fazer o diagnóstico',
        feito: true,
        link: null,
        acao: '',
      });
    const primeiro = this.primeiro();
    lista.push({
      id: 'aula',
      nome: 'Assistir à primeira aula',
      feito: this.assistiu(),
      link: primeiro ? ['/portal-lider/assistir', primeiro.id] : ['/portal-lider'],
      acao: 'Começar',
    });
    const avaliacao = this.avaliacao();
    lista.push({
      id: 'avaliacao',
      nome: avaliacao
        ? 'Fazer a primeira avaliação'
        : 'Fazer a primeira avaliação, no fim de um módulo',
      feito: this.avaliou(),
      link: avaliacao ? ['/portal-lider/avaliacao', avaliacao[0], String(avaliacao[1])] : null,
      acao: 'Fazer agora',
    });
    lista.push({
      id: 'horario',
      nome: 'Agendar seu horário de estudo',
      feito: !!this.estado.jornada().horario,
      link: null,
      acao: 'Agendar',
    });
    return lista;
  });
  protected readonly feitos = computed(() => this.passos().filter((p) => p.feito).length);

  /** O "Agendar" some quando o horário fica guardado: o foco vai para o título, não se perde. */
  protected aoFecharAgenda(devolveu: boolean): void {
    if (!devolveu) this.titulo().nativeElement.focus();
  }

  protected fechar(): void {
    this.estado.fecharAviso('primeiros-passos');
  }
}
