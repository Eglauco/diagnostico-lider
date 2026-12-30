import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  type OnInit,
  signal,
  untracked,
} from '@angular/core';

import {
  type Aula,
  aulasDe,
  disponivel,
  fotoDaAula,
  formatarMinutos,
  nomeEmPartes,
  qualAula,
  type Titulo,
  umVideoSo,
} from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { CampoDeConteudo } from '../comunidade/campo-de-conteudo';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PortalEstado } from '../portal-estado';
import { lerTempo, tempoDoVideo } from './regras-das-mensagens';
import type { Trecho } from './tipos-das-mensagens';

/** A partir de quantos segundos vale oferecer "onde você parou". */
const COMECOU_MESMO = 15;
/** Quantas das vistas há pouco aparecem antes da busca. */
const RECENTES = 5;

/** O que ainda falta escolher (o primeiro que está na tela): o conteúdo, a aula ou o minuto que não vale. */
export const O_QUE_FALTA_NA_AULA =
  '#aula-do-conteudo, .aulas button, #minuto-da-aula[aria-invalid]';

interface Recente {
  titulo: Titulo;
  aula: Aula;
  /** Onde parou (nulo: no começo, ou já terminou). */
  segundos: number | null;
  foto: string;
  deOnde: string;
}

/**
 * Escolher um conteúdo, uma aula dele e o minuto: é o que vai para a outra pessoa abrir direto no trecho. Quem está no
 * meio de uma aula tem o ponto em que parou à mão.
 */
@Component({
  selector: 'app-escolher-aula',
  imports: [NgOptimizedImage, FocoDaFoto, Icone, CampoDeConteudo],
  template: `
    <label class="etiqueta" for="aula-do-conteudo">Qual conteúdo?</label>
    <app-campo-de-conteudo idDoCampo="aula-do-conteudo" [(conteudo)]="conteudo" />

    @if (titulo(); as t) {
      @if (aulas().length > 1) {
        @if (aula() || inteiro()) {
          <p class="etiqueta">{{ aula() ? 'A aula' : 'As aulas' }}</p>
          <div class="escolhida">
            @if (aula(); as a) {
              <span class="foto"
                ><img
                  [ngSrc]="foto(a)"
                  [focoDe]="foto(a)"
                  fill
                  ngSrcset="240w, 480w"
                  sizes="110px"
                  alt=""
              /></span>
              <span
                ><b>{{ a.nome }}</b> {{ qual(a) }}&nbsp;· {{ minutos(a) }}</span
              >
            } @else {
              <span class="foto cheio"
                ><app-icone nome="aulas" [tamanho]="22" [espessura]="1.8"
              /></span>
              <span><b>O conteúdo inteiro</b> {{ aulas().length }} aulas</span>
            }
            <button type="button" class="m-texto" (click)="escolher(null, false, '.aulas button')">
              Trocar
            </button>
          </div>
        } @else {
          <h3 id="as-aulas" class="etiqueta">Qual aula?</h3>
          <ul class="aulas" aria-labelledby="as-aulas">
            @if (podeInteiro()) {
              <li>
                <button type="button" (click)="escolher(null, true)">
                  <span class="foto cheio"
                    ><app-icone nome="aulas" [tamanho]="22" [espessura]="1.8"
                  /></span>
                  <span><b>O conteúdo inteiro</b> {{ aulas().length }} aulas</span>
                </button>
              </li>
            }
            @for (a of aulas(); track a.id) {
              <li>
                <button type="button" (click)="escolher(a)">
                  <span class="foto"
                    ><img
                      [ngSrc]="foto(a)"
                      [focoDe]="foto(a)"
                      fill
                      ngSrcset="240w, 480w"
                      sizes="110px"
                      alt=""
                  /></span>
                  <span
                    ><b>{{ a.nome }}</b> {{ qual(a) }}&nbsp;· {{ minutos(a) }}</span
                  >
                </button>
              </li>
            }
          </ul>
        }
      }
      @if (aula(); as a) {
        <div class="minuto">
          <label for="minuto-da-aula">A partir de</label>
          <input
            #campo
            id="minuto-da-aula"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="8"
            placeholder="0:00"
            aria-describedby="dica-do-minuto"
            [attr.aria-invalid]="foraDoTempo() || null"
            [value]="minuto()"
            (input)="digitouOMinuto(campo.value)"
            (blur)="arrumar()"
          />
          @if (parou(); as p) {
            <button type="button" (click)="usar(p)">
              <app-icone nome="relogio" [tamanho]="17" [espessura]="1.9" /> Onde você parou:
              {{ tempo(p) }}
            </button>
          }
        </div>
        <p id="dica-do-minuto" class="dica" [class.errado]="foraDoTempo()">
          @if (foraDoTempo()) {
            Esta aula vai até {{ tempo(dura(a)) }}. Escreva os minutos e os segundos, como 4:12.
          } @else {
            Em branco, começa do início. A aula tem {{ tempo(dura(a)) }}.
          }
        </p>
      }
    } @else if (recentes().length) {
      <h3 id="aulas-recentes" class="etiqueta">Você viu há pouco</h3>
      <ul class="aulas todas" aria-labelledby="aulas-recentes">
        @for (r of recentes(); track r.titulo.id) {
          <li>
            <button type="button" (click)="usarRecente(r)">
              <span class="foto"
                ><img
                  [ngSrc]="r.foto"
                  [focoDe]="r.foto"
                  fill
                  ngSrcset="240w, 480w"
                  sizes="110px"
                  alt=""
              /></span>
              <span
                ><b>{{ r.aula.nome }}</b> {{ r.deOnde
                }}{{ r.segundos ? ' · parou em ' + tempo(r.segundos) : '' }}</span
              >
            </button>
          </li>
        }
      </ul>
    }
  `,
  styleUrls: ['./mensagens-base.css', './campos-das-janelas.css'],
  styles: `
    :host {
      display: block;
    }
    .aulas {
      display: grid;
      max-height: 316px;
      margin: 8px -8px 0;
      padding: 0;
      list-style: none;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
    }
    .todas {
      max-height: none;
    }
    .aulas button,
    .escolhida {
      position: relative;
      display: flex;
      align-items: center;
      gap: 14px;
      min-height: 72px;
      padding: 7px 8px;
      border-radius: 12px;
      color: rgba(255, 255, 255, 0.66);
      font-size: 14px;
      line-height: 1.4;
    }
    .aulas button {
      width: 100%;
      border: 0;
      background: none;
      font-family: inherit;
      text-align: left;
      cursor: pointer;
    }
    .aulas button:hover {
      background: rgba(255, 255, 255, 0.06);
    }
    .aulas button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -2px;
    }
    .escolhida {
      margin-top: 8px;
      background: #26282c;
    }
    .escolhida > span:not(.foto) {
      flex: 1;
      min-width: 0;
    }
    b {
      display: block;
      color: #fff;
      font-size: 15.5px;
      font-weight: 600;
      line-height: 1.3;
      text-wrap: pretty;
    }
    .foto {
      position: relative;
      display: grid;
      flex: none;
      place-items: center;
      width: 100px;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 8px;
      background: #0c2b26;
    }
    .foto img {
      object-fit: cover;
    }
    .cheio {
      background: rgba(47, 203, 107, 0.16);
      color: #7fe3a7;
    }
    .minuto {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin-top: 20px;
    }
    .minuto label {
      font: 600 15.5px/1.35 var(--pl-fonte);
    }
    .minuto input {
      box-sizing: border-box;
      width: 96px;
      height: 48px;
      padding: 0 12px;
      border: 0;
      border-radius: 14px;
      background: #26282c;
      color: #fff;
      font: 600 17px/1.2 var(--pl-fonte);
      font-variant-numeric: tabular-nums;
      text-align: center;
      outline: none;
    }
    .minuto input:focus-visible {
      outline: none;
      box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.6);
    }
    .minuto input::placeholder {
      color: rgba(255, 255, 255, 0.5);
    }
    .minuto button {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-height: 48px;
      padding: 0 16px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      border-radius: 999px;
      background: none;
      color: #fff;
      font: 600 14.5px/1.2 var(--pl-fonte);
      cursor: pointer;
    }
    .minuto button:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    .dica {
      margin: 8px 0 0;
      color: rgba(255, 255, 255, 0.62);
      font-size: 14px;
      line-height: 1.45;
    }
    .errado {
      color: #ffb3b3;
    }
    /* No celular, a janela é a tela inteira: ela rola, e não a lista dentro dela. */
    @media (max-width: 599px) {
      .aulas {
        max-height: none;
      }
    }
  `,
})
export class EscolherAula implements OnInit {
  /** O que vai na mensagem (nulo: ainda falta escolher, ou o minuto não vale). Pode já vir com o que ficou de antes. */
  readonly trecho = model.required<Trecho | null>();
  /** Se dá para mandar o conteúdo inteiro, sem escolher a aula. */
  readonly podeInteiro = input(true);

  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly estado = inject(PortalEstado);
  private readonly injector = inject(Injector);
  private readonly aqui = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly conteudo = signal('');
  protected readonly inteiro = signal(false);
  protected readonly aula = signal<Aula | null>(null);
  protected readonly minuto = signal('');
  protected readonly tempo = tempoDoVideo;

  protected readonly titulo = computed(() => {
    const t = this.conteudo() ? this.catalogo.titulo(this.conteudo()) : null;
    return t && disponivel(t) ? t : null;
  });
  protected readonly aulas = computed(() => {
    const t = this.titulo();
    return t ? aulasDe(t) : [];
  });
  /** Onde você parou nesta aula (nulo: não começou, ou já terminou). */
  protected readonly parou = computed(() => {
    const p = this.estado.progresso()[this.conteudo()];
    const a = this.aula();
    if (!a || !p) return null;
    return p.aula === a.id || (!p.aula && this.aulas().length === 1)
      ? this.ondeParou(p.segundos, a)
      : null;
  });
  /** As aulas que você viu há pouco, com o ponto em que parou: quase sempre é uma delas que a pessoa quer mandar. */
  protected readonly recentes = computed(() =>
    Object.entries(this.estado.progresso())
      .sort(([, a], [, b]) => b.quando - a.quando)
      .flatMap(([id, p]): Recente[] => {
        const titulo = this.catalogo.titulo(id);
        if (!titulo || !disponivel(titulo)) return [];
        const aulas = aulasDe(titulo);
        const aula = aulas.find((a) => a.id === p.aula) ?? aulas[0];
        if (!aula) return [];
        return [
          {
            titulo,
            aula,
            segundos: this.ondeParou(p.segundos, aula),
            foto: fotoDaAula(titulo, aula),
            deOnde: umVideoSo(titulo)
              ? titulo.nome
              : `${nomeEmPartes(titulo.nome)[0]}\u00a0· ${qualAula(titulo, aula)}`,
          },
        ];
      })
      .slice(0, RECENTES),
  );
  /** A escolhida entre as recentes (ou a de antes de a janela fechar), enquanto o conteúdo dela entra no lugar. */
  private vinda: Pick<Trecho, 'conteudo' | 'aula' | 'segundos'> | null = null;
  private readonly segundos = computed(() => (this.minuto().trim() ? lerTempo(this.minuto()) : 0));
  protected readonly foraDoTempo = computed(() => {
    const [s, a] = [this.segundos(), this.aula()];
    return s === null || (!!a && s > 0 && s >= this.dura(a));
  });

  constructor() {
    // Trocou de conteúdo: a aula e o minuto recomeçam (o de um vídeo só já vem com a aula escolhida).
    effect(() => {
      const t = this.titulo();
      untracked(() => {
        const vinda = t && this.vinda?.conteudo === t.id ? this.vinda : null;
        // O catálogo ainda pode estar chegando: a que veio de fora espera por ele.
        if (t) this.vinda = null;
        const aulas = t ? aulasDe(t) : [];
        const aula = aulas.find((a) => a.id === vinda?.aula) ?? null;
        this.inteiro.set(!!vinda && !vinda.aula && this.podeInteiro());
        this.minuto.set(aula && vinda?.segundos ? tempoDoVideo(vinda.segundos) : '');
        this.aula.set(aula ?? (t && umVideoSo(t) ? (aulas[0] ?? null) : null));
        this.mudou();
      });
    });
  }

  ngOnInit(): void {
    const t = this.trecho();
    if (!t) return;
    this.vinda = t;
    this.conteudo.set(t.conteudo);
  }

  protected usarRecente(r: Recente): void {
    this.vinda = { conteudo: r.titulo.id, aula: r.aula.id, segundos: r.segundos };
    this.conteudo.set(r.titulo.id);
  }

  private ondeParou(segundos: number, a: Aula): number | null {
    return segundos >= COMECOU_MESMO && segundos < this.dura(a) - 5 ? Math.floor(segundos) : null;
  }

  /** Escolheu a aula (ou o conteúdo inteiro), ou voltou para a lista. O foco segue para o que entrou no lugar. */
  protected escolher(a: Aula | null, inteiro = false, foco = '.escolhida button'): void {
    this.inteiro.set(inteiro);
    this.aula.set(a);
    this.minuto.set('');
    this.mudou();
    afterNextRender(
      () => this.aqui.querySelector<HTMLElement>(foco)?.focus({ preventScroll: true }),
      {
        injector: this.injector,
      },
    );
  }

  protected digitouOMinuto(texto: string): void {
    this.minuto.set(texto);
    this.mudou();
  }

  protected usar(segundos: number): void {
    this.minuto.set(tempoDoVideo(segundos));
    this.mudou();
  }

  /** "4" vira "4:00" só depois que a pessoa sai do campo. */
  protected arrumar(): void {
    const s = this.segundos();
    if (s && !this.foraDoTempo()) this.minuto.set(tempoDoVideo(s));
  }

  protected mudou(): void {
    const t = this.titulo();
    const a = this.aula();
    if (!t || (!a && !this.inteiro()) || (a && this.foraDoTempo())) {
      this.trecho.set(null);
      return;
    }
    this.trecho.set({
      conteudo: t.id,
      conteudoNome: t.nome,
      aula: a?.id ?? null,
      // O número corrido do conteúdo, como o servidor devolve (num curso de módulos, a.numero conta só o módulo).
      numero: a ? aulasDe(t).findIndex((x) => x.id === a.id) + 1 : null,
      nome: a?.nome ?? null,
      segundos: (a && this.segundos()) || null,
    });
  }

  protected dura(a: Aula): number {
    return a.segundos ?? a.minutos * 60;
  }

  protected qual(a: Aula): string {
    return qualAula(this.titulo()!, a);
  }

  protected minutos(a: Aula): string {
    return formatarMinutos(a.minutos);
  }

  protected foto(a: Aula): string {
    return fotoDaAula(this.titulo()!, a);
  }
}
