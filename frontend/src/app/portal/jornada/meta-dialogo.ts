import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';

import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';
import { dataDiasAtras, diaEMes, metaDa, pausaDe } from './contas-da-jornada';

let contador = 0;

/** As metas que dá para escolher, com o que cada uma quer dizer. */
const METAS = [
  { minutos: 15, texto: 'Uma aula curta por semana' },
  { minutos: 30, texto: 'O ritmo que recomendamos' },
  { minutos: 60, texto: 'Para acelerar a sua curva' },
];

/**
 * A janela da meta da semana: escolher 15, 30 ou 60 minutos (vale desta semana em diante), pausar por
 * férias (as semanas em pausa não contam contra) e esconder a contagem de semanas no ritmo. Cada
 * escolha é salva na hora, na conta da pessoa: só ela vê.
 */
@Component({
  selector: 'app-meta-dialogo',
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
          <h2 [id]="id + '-titulo'" class="d-titulo">Sua meta da semana</h2>
          <button type="button" class="d-fechar" aria-label="Fechar" (click)="fechar()">
            <app-icone nome="fechar" [tamanho]="22" />
          </button>
        </div>
        <fieldset class="opcoes">
          <legend>
            Quanto tempo você quer dedicar ao seu desenvolvimento por semana? Vale a partir desta
            semana.
          </legend>
          @for (m of metas; track m.minutos) {
            <label class="d-opcao">
              <input
                type="radio"
                [name]="id + '-meta'"
                [value]="m.minutos"
                [checked]="meta() === m.minutos"
                (change)="escolher(m.minutos)"
              />
              <span class="opcao-numero">{{ m.minutos }} min</span>
              <span class="opcao-texto">{{ m.texto }}</span>
            </label>
          }
        </fieldset>

        <div class="secao">
          <h3>Vai sair de férias?</h3>
          @if (pausa(); as p) {
            <p class="j-texto">
              Sua meta está em pausa até {{ diaEMes(p.ate) }}. As semanas em pausa não contam contra
              você.
            </p>
            <div class="j-acoes">
              <button type="button" class="j-botao j-botao-cinza" (click)="voltar()">
                Voltar agora
              </button>
            </div>
          } @else {
            <p class="j-texto">
              Pause a meta: as semanas em pausa não contam contra você, e ela volta sozinha.
            </p>
            <fieldset class="pilulas">
              <legend>Por quanto tempo?</legend>
              <div>
                @for (n of [1, 2, 3, 4]; track n) {
                  <label class="pilula">
                    <input
                      type="radio"
                      [name]="id + '-pausa'"
                      [value]="n"
                      [checked]="semanas() === n"
                      (change)="semanas.set(n)"
                    />
                    {{ n }} {{ n === 1 ? 'semana' : 'semanas' }}
                  </label>
                }
              </div>
            </fieldset>
            <div class="j-acoes">
              <button type="button" class="j-botao j-botao-cinza" (click)="pausar()">
                Pausar até {{ diaEMes(fimDaPausa()) }}
              </button>
            </div>
          }
        </div>

        <div class="secao">
          <label class="chave">
            <span>
              <strong>Mostrar as semanas no ritmo</strong><br />
              <span class="opcao-texto"
                >A contagem nunca zera: a semana sem estudo só não soma.</span
              >
            </span>
            <input
              type="checkbox"
              role="switch"
              [checked]="!estado.jornada().contagemOculta"
              (change)="mostrar($event)"
            />
          </label>
        </div>

        <p class="j-quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
        <button type="button" class="j-botao j-botao-verde d-pronto" (click)="fechar()">
          Pronto
        </button>
      </div>
    </dialog>
  `,
  styleUrls: ['./jornada-base.css', './dialogo-da-jornada.css'],
})
export class MetaDialogo {
  readonly hoje = input.required<string>();
  /** A segunda-feira desta semana (a meta nova vale dela em diante). */
  readonly segunda = input.required<string>();
  readonly empresas = input<string[]>([]);

  protected readonly estado = inject(PortalEstado);
  /** Os ids e os grupos de rádio desta janela (duas na página não se misturam). */
  protected readonly id = `meta-${++contador}`;
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly metas = METAS;
  protected readonly diaEMes = diaEMes;
  protected readonly semanas = signal(2);

  protected readonly meta = computed(() => metaDa(this.estado.jornada().metas, this.segunda()));
  protected readonly pausa = computed(() => pausaDe(this.estado.jornada().pausas, this.hoje()));
  /** A pausa vai de hoje até o fim das semanas escolhidas (7 dias cada, contando hoje). */
  protected readonly fimDaPausa = computed(() =>
    dataDiasAtras(this.hoje(), -(this.semanas() * 7 - 1)),
  );
  protected readonly quemVe = computed(() => {
    const empresa = this.empresas()[0];
    return empresa
      ? `Só você vê sua meta e suas pausas. ${empresa} não vê.`
      : 'Só você vê sua meta e suas pausas.';
  });

  private origem: HTMLElement | null = null;

  /** Abre a janela; `origem` é o botão que abriu (o foco volta para ele). */
  abrir(origem?: EventTarget | null): void {
    this.origem = origem instanceof HTMLElement ? origem : null;
    this.dialogo().nativeElement.showModal();
  }

  /** Ao fechar (no X, no Pronto, no Esc ou no fundo), o foco volta para quem abriu a janela. */
  protected devolverOFoco(): void {
    const origem = this.origem;
    this.origem = null;
    if (origem?.isConnected) origem.focus();
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  /** O toque no fundo escuro (fora da janela) fecha. */
  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  protected escolher(minutos: number): void {
    this.estado.definirMeta(minutos, this.segunda());
  }

  protected pausar(): void {
    this.estado.pausar(this.hoje(), this.fimDaPausa());
  }

  protected voltar(): void {
    this.estado.voltarDaPausa(this.hoje(), dataDiasAtras(this.hoje(), 1));
  }

  protected mostrar(evento: Event): void {
    this.estado.mostrarContagem((evento.target as HTMLInputElement).checked);
  }
}
