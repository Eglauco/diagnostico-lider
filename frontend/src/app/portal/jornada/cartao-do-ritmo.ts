import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { Horario, PortalEstado } from '../portal-estado';
import { textoDoHorario } from './agenda';
import { AgendarDialogo } from './agendar-dialogo';
import { BarrasDasSemanas } from './barras-das-semanas';
import { SemanaDaJornada, tempo } from './contas-da-jornada';

/** Quem vê o ritmo: a empresa vê o tempo, os dias e os horários; a meta e o horário agendado, só a pessoa. */
export function quemVeORitmo(empresas: string[]): string {
  const empresa = empresas[0];
  return empresa
    ? `${empresa} vê seu tempo assistindo às aulas, os dias e os horários. Sua meta e seu horário agendado, só você.`
    : 'Só você vê seu ritmo, sua meta e seu horário agendado.';
}

/** Seu ritmo na Minha jornada: a frase de quando a pessoa estuda, as últimas 8 semanas e o horário na agenda. */
@Component({
  selector: 'app-cartao-do-ritmo',
  imports: [RouterLink, Icone, BarrasDasSemanas, AgendarDialogo],
  template: `
    <section class="j-cartao" aria-labelledby="ritmo-titulo">
      <h2 id="ritmo-titulo" class="j-sobre">Seu ritmo</h2>
      <p class="j-titulo">{{ frase() ?? 'Seu ritmo aparece com as primeiras aulas' }}</p>
      <app-barras-das-semanas [semanas]="semanas()" [compacto]="true" />
      <p class="j-texto">{{ resumo() }}</p>
      @if (horario(); as h) {
        <p class="horario">
          <app-icone nome="calendario" [tamanho]="20" />Seu horário: {{ textoDoHorario(h) }}
        </p>
      }
      <div class="j-acoes">
        <button
          type="button"
          class="j-botao j-botao-cinza"
          aria-haspopup="dialog"
          (click)="agenda.abrir($event.currentTarget)"
        >
          <app-icone nome="calendario" [tamanho]="20" />{{
            horario() ? 'Mudar meu horário' : 'Agendar meu horário'
          }}
        </button>
        <a class="j-link" routerLink="/portal-lider/minha-jornada/ritmo"
          >Ver seu ritmo <app-icone nome="seta-direita" [tamanho]="18"
        /></a>
      </div>
      <p class="j-quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
    </section>
    <app-agendar-dialogo #agenda [hoje]="hoje()" [sugestao]="sugestao()" />
  `,
  styleUrls: ['./jornada-base.css'],
  styles: `
    .horario {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 12px 0 0;
      font-size: 15px;
      font-weight: 600;
    }
    .horario app-icone {
      color: var(--pl-destaque);
    }
  `,
})
export class CartaoDoRitmo {
  readonly frase = input<string | null>(null);
  /** As últimas 8 semanas, da mais antiga para esta. */
  readonly semanas = input.required<SemanaDaJornada[]>();
  /** O tempo de estudo das últimas 12 semanas (minutos). */
  readonly minutosNoPeriodo = input(0);
  readonly hoje = input.required<string>();
  readonly sugestao = input<Horario | null>(null);
  readonly empresas = input<string[]>([]);

  private readonly estado = inject(PortalEstado);
  protected readonly textoDoHorario = textoDoHorario;
  protected readonly horario = computed(() => this.estado.jornada().horario);
  protected readonly resumo = computed(() => {
    const m = this.minutosNoPeriodo();
    return m >= 0.5
      ? `${tempo(m)} de estudo nas últimas 12 semanas.`
      : 'Nenhum estudo nas últimas 12 semanas ainda.';
  });
  protected readonly quemVe = computed(() => quemVeORitmo(this.empresas()));
}
