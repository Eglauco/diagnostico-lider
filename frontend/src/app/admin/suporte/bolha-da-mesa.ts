import { Component, computed, DOCUMENT, inject, input, output } from '@angular/core';

import { pedacosDoTexto } from '../../compartilhado/links-no-texto';
import { Icone } from '../../portal/icone';
import { ContasDeTeste } from '../acesso/contas-de-teste';
import { hora } from './contas-do-suporte';
import type { MensagemSaindo } from './conversa-aberta';
import type { Imagem, MensagemNaMesa } from './dados-do-suporte';

/** O maior tamanho de uma imagem dentro da conversa (px). */
const LARGURA_DA_FOTO = 320;
const ALTURA_DA_FOTO = 300;

/** Uma mensagem na mesa: a do líder à esquerda, a da equipe à direita e os avisos do sistema no meio. */
@Component({
  selector: 'app-bolha-da-mesa',
  imports: [Icone],
  host: {
    '[class.da-equipe]': 'de() === "equipe"',
    '[class.do-sistema]': 'de() === "sistema"',
    '[class.continua]': 'continua()',
    '[class.falhou]': 'saindo()?.estado === "falhou"',
  },
  styleUrl: './bolha-da-mesa.css',
  template: `
    @if (de() === 'sistema') {
      <p class="aviso">
        {{ mensagem()?.texto }} <span>· {{ quando() }}</span>
      </p>
    } @else {
      @if (nome(); as n) {
        <p class="autor">{{ n }}</p>
      }
      <div class="bolha" [class.so-imagem]="!!foto()">
        <span class="sr-only">{{ de() === 'equipe' ? 'Equipe' : 'Líder' }}: </span>
        @if (foto(); as f) {
          @if (f.url) {
            <button
              type="button"
              class="imagem"
              aria-label="Ver a imagem maior"
              (click)="verImagem.emit(f)"
            >
              <img
                [src]="f.url"
                alt="Imagem enviada na conversa"
                loading="lazy"
                decoding="async"
                [style.width.px]="larguraDaFoto()"
                [style.aspect-ratio]="f.largura + ' / ' + f.altura"
              />
            </button>
          } @else {
            <p class="apagada">
              <app-icone nome="imagem" [tamanho]="18" /> A imagem já foi apagada: o prazo de guarda
              acabou.
            </p>
          }
        } @else {
          <!-- Sem espaço entre os pedaços: o texto aparece como foi escrito. -->
          <!-- prettier-ignore -->
          <p class="texto">@for (p of pedacos(); track $index) {@if (p.link) {<a [href]="p.link" target="_blank" rel="noopener noreferrer nofollow">{{ p.texto }}</a>} @else {<ng-container>{{ p.texto }}</ng-container>}}</p>
        }
      </div>
      @if (saindo(); as s) {
        @if (s.estado === 'enviando') {
          <p class="pe">Enviando…</p>
        } @else {
          <p class="pe" role="alert">
            <strong>Não foi enviada.</strong>
            {{ s.falha || 'Confira a internet.' }}
          </p>
          <p class="o-que-fazer">
            <button type="button" (click)="deNovo.emit()">Tentar de novo</button>
            <button type="button" (click)="descartar.emit()">
              {{ s.texto && podeEditar() ? 'Editar' : 'Apagar' }}
            </button>
          </p>
        }
      } @else if (ultima()) {
        <p class="pe">
          {{ quando() }}
          @if (marca(); as m) {
            <span>· {{ m }}</span>
          }
        </p>
      }
    }
  `,
})
export class BolhaDaMesa {
  private readonly origem = inject(DOCUMENT).defaultView!.location.origin;
  private readonly contas = inject(ContasDeTeste);

  /** Uma das duas: a que o servidor já tem ou a que ainda está saindo. */
  readonly mensagem = input<MensagemNaMesa | null>(null);
  readonly saindo = input<MensagemSaindo | null>(null);
  /** Da mesma pessoa que a de cima, logo depois. */
  readonly continua = input(false);
  /** A última do grupo: leva a hora. */
  readonly ultima = input(true);
  /** Quem escreveu, quando não fui eu (nulo: não mostra). */
  readonly nome = input<string | null>(null);
  /** "Lida" ou "Enviada", só na última da equipe. */
  readonly marca = input<string | null>(null);
  /** O campo de escrever está na tela: um texto que não foi pode voltar para ele. */
  readonly podeEditar = input(false);

  readonly verImagem = output<Imagem>();
  readonly deNovo = output();
  readonly descartar = output();

  protected readonly de = computed(() => this.mensagem()?.de ?? 'equipe');
  protected readonly quando = computed(() =>
    hora(this.mensagem()?.em ?? this.saindo()?.em ?? new Date().toISOString()),
  );
  protected readonly foto = computed<Imagem | null>(() => {
    const s = this.saindo()?.imagem;
    if (s) return { url: s.previa, largura: s.largura, altura: s.altura };
    const i = this.mensagem()?.imagem;
    return i ? { ...i, url: i.url && this.contas.endereco(i.url) } : null;
  });
  /** O tamanho em que ela aparece, já reservado: a conversa não pula quando a imagem chega. */
  protected readonly larguraDaFoto = computed(() => {
    const f = this.foto();
    if (!f) return 0;
    const escala = Math.min(1, LARGURA_DA_FOTO / f.largura, ALTURA_DA_FOTO / f.altura);
    return Math.max(72, Math.round(f.largura * escala));
  });
  protected readonly pedacos = computed(() =>
    pedacosDoTexto(this.mensagem()?.texto ?? this.saindo()?.texto ?? '', this.origem),
  );
}
