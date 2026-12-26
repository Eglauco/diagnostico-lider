import { Component, computed, effect, inject, input, untracked } from '@angular/core';

import { Icone } from '../../portal/icone';
import { CentralDoSuporte } from './central-do-suporte';
import { ateAs } from './contas-do-suporte';
import type { Ajustes } from './dados-do-suporte';
import { seOFocoSumir } from './foco';
import { Interruptor } from './interruptor';
import { OsAjustes } from './os-ajustes';

const LIMITE_DO_RECADO = 240;
const HORA = 3_600_000;

/** O que muda na hora: fechar mais cedo, ficar mais um pouco, o recado para todos e desligar o Suporte. */
@Component({
  selector: 'app-ajuste-de-agora',
  imports: [Icone, Interruptor],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes.css'],
  styles: `
    .estado {
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .ponto {
      width: 11px;
      height: 11px;
      flex: none;
      border-radius: 50%;
      box-shadow: inset 0 0 0 2.5px var(--color-abeto-3);
    }
    .ponto.aberto {
      background: var(--color-ascensao);
      box-shadow: none;
    }
    .campo-do-recado {
      margin-top: 14px;
    }
    .conta-letras {
      float: right;
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    <section class="quadro" aria-labelledby="ajuste-agora">
      <h3 id="ajuste-agora" class="estado">
        <span class="ponto" [class.aberto]="f().aberto" aria-hidden="true"></span>{{ f().titulo }}
      </h3>
      <p class="explica">
        {{ f().frase }}
        @if (t().geral.ligado && t().excecao === 'fechado') {
          Alguém da equipe fechou mais cedo hoje.
        } @else if (t().geral.ligado && t().excecao === 'aberto') {
          Alguém da equipe esticou o horário de hoje.
        }
      </p>
      @if (t().geral.ligado) {
        <div class="acoes">
          @if (t().excecao) {
            <button
              type="button"
              class="botao-mesa forte"
              [attr.aria-disabled]="mudando()"
              (click)="agora('normal')"
            >
              Voltar ao horário de sempre
            </button>
          }
          @if (maisUmPouco(); as texto) {
            <button
              type="button"
              class="botao-mesa"
              [class.forte]="!f().aberto && !t().excecao"
              [attr.aria-disabled]="mudando()"
              (click)="agora('ficar')"
            >
              {{ texto }}
            </button>
          }
          @if (f().aberto) {
            <button
              type="button"
              class="botao-mesa"
              [attr.aria-disabled]="mudando()"
              (click)="agora('fechar-hoje')"
            >
              Fechar por hoje
            </button>
          }
        </div>
        <p class="ajuda">
          Muda só o dia de hoje. Quem já está na fila guarda o lugar, e as conversas abertas
          continuam.
        </p>
      }
      <p class="sr-only" role="status">
        {{ a.gravado() === 'agora' ? f().titulo + '. ' + f().frase : '' }}
      </p>
      @if (a.falha('agora'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
    </section>

    <section class="quadro" aria-labelledby="ajuste-recado">
      <h3 id="ajuste-recado">Recado para todos</h3>
      <p class="explica">
        Aparece no alto do Suporte, no portal e no app. Use quando muita gente vai perguntar a mesma
        coisa.
      </p>
      <div class="campo-do-recado">
        <label class="sr-only" for="recado-do-alto">Recado para todos</label>
        <textarea
          id="recado-do-alto"
          rows="2"
          autocapitalize="sentences"
          placeholder="Os vídeos estão lentos agora. Já estamos cuidando disso."
          [attr.maxlength]="limite"
          [attr.aria-invalid]="a.falha('recado') ? true : null"
          [value]="recado()"
          (input)="escreveu($any($event.target).value)"
        ></textarea>
        <p class="ajuda">
          <span class="conta-letras">{{ recado().length }} de {{ limite }}</span>
          {{ t().geral.aviso ? 'No ar agora.' : 'Nenhum recado no ar.' }}
        </p>
      </div>
      @if (a.falha('recado'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
      <div class="acoes">
        <button
          type="button"
          class="botao-mesa forte"
          [attr.aria-disabled]="!mudou() || a.gravando() === 'recado' || null"
          (click)="porNoAr()"
        >
          {{ a.gravando() === 'recado' ? 'Salvando…' : 'Pôr no ar' }}
        </button>
        @if (t().geral.aviso) {
          <button
            type="button"
            class="botao-mesa"
            [attr.aria-disabled]="a.gravando() === 'recado' || null"
            (click)="tirar()"
          >
            Tirar o recado
          </button>
        }
        @if (a.gravado() === 'recado') {
          <span class="gravado" role="status"><app-icone nome="ok" [tamanho]="17" />Salvo</span>
        }
      </div>
    </section>

    <section class="quadro" aria-label="Ligar e desligar">
      <app-interruptor
        nome="Suporte ligado"
        ajuda="Desligado, ninguém abre um atendimento novo no portal nem no app. As conversas que já estão abertas continuam."
        [ligado]="t().geral.ligado"
        [ocupado]="a.gravando() === 'ligado'"
        (mudou)="ligar($event)"
      />
      @if (a.falha('ligado'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
    </section>
  `,
})
export class AjusteDeAgora {
  protected readonly a = inject(OsAjustes);
  private readonly central = inject(CentralDoSuporte);
  private readonly focar = seOFocoSumir();
  readonly t = input.required<Ajustes>();

  protected readonly limite = LIMITE_DO_RECADO;
  protected readonly f = computed(() => this.t().funcionamento);
  protected readonly mudando = computed(() => this.a.gravando() === 'agora' || null);
  /**
   * O botão de abrir ou de ficar mais um pouco, com a hora em que fecharia: perto de a tabela abrir, a hora a mais emenda nela e vai
   * até ela fechar. Nulo: já não fecha.
   */
  protected readonly maisUmPouco = computed(() => {
    const { ficandoFecha, funcionamento: f } = this.t();
    if (!ficandoFecha) return f.aberto ? null : 'Abrir agora';
    const ate = ateAs(ficandoFecha, this.central.relogio());
    if (f.aberto) return `Ficar aberto ${ate}`;
    const emenda = !!f.volta && Date.parse(ficandoFecha) > Date.parse(f.volta);
    return emenda ? `Abrir agora, ${ate}` : 'Abrir por 1 hora';
  });
  /** A hora a mais passou a emendar na tabela depois que isto foi lido. */
  private readonly passouAEmendar = computed(() => {
    const { ficandoFecha, funcionamento: f } = this.t();
    if (f.aberto || !f.volta || !ficandoFecha) return false;
    const volta = Date.parse(f.volta);
    return Date.parse(ficandoFecha) < volta && this.central.relogio() + HORA >= volta;
  });

  protected readonly recado = computed(() => this.a.recado() ?? this.t().geral.aviso ?? '');
  protected readonly mudou = computed(() => {
    const novo = this.recado().trim();
    return novo !== '' && novo !== (this.t().geral.aviso ?? '');
  });

  constructor() {
    effect(() => {
      if (this.passouAEmendar()) untracked(() => void this.a.ler());
    });
  }

  protected async agora(acao: 'fechar-hoje' | 'ficar' | 'normal'): Promise<void> {
    // Os botões mudam com o horário.
    if (await this.a.gravar('agora', (api) => api.deAgora(acao))) this.focar('.acoes button');
  }

  protected escreveu(texto: string): void {
    this.a.recado.set(texto === (this.t().geral.aviso ?? '') ? null : texto);
  }

  protected async porNoAr(): Promise<void> {
    if (!this.mudou()) return;
    const texto = this.recado();
    const deu = await this.a.gravar('recado', (api) => api.geral({ aviso: texto.trim() }));
    // Quem continuou escrevendo enquanto gravava não perde o que escreveu.
    if (deu && this.a.recado() === texto) this.a.recado.set(null);
  }

  /** O que está no campo e ainda não foi ao ar fica no campo. */
  protected async tirar(): Promise<void> {
    if (await this.a.gravar('recado', (api) => api.geral({ aviso: '' }))) this.focar('textarea');
  }

  protected ligar(ligado: boolean): void {
    void this.a.gravar('ligado', (api) => api.geral({ ligado }));
  }
}
