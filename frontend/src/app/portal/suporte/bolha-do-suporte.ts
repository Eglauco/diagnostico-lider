import { Component, computed, DOCUMENT, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { pedacosDoTexto } from '../../compartilhado/links-no-texto';
import { Icone } from '../icone';
import { horaDe } from '../mensagens/regras-das-mensagens';
import type { Saindo } from './atendimento-na-tela';
import { RostoDaEquipe } from './rosto-da-equipe';
import type { ImagemDaConversa, Mensagem } from './tipos-do-suporte';

/** O maior tamanho de uma imagem dentro da conversa (px). */
const LARGURA_DA_FOTO = 280;
const ALTURA_DA_FOTO = 320;

/** Uma fala da conversa com o Suporte: a sua à direita, a da equipe à esquerda com o rosto, e os avisos no meio. */
@Component({
  selector: 'app-bolha-do-suporte',
  imports: [Icone, RostoDaEquipe, RouterLink],
  host: {
    '[class.minha]': 'de() === "eu"',
    '[class.do-sistema]': 'de() === "sistema"',
    '[class.primeira]': 'primeira()',
    '[class.nova]': 'nova()',
  },
  template: `
    @if (de() === 'sistema') {
      <p class="aviso">{{ mensagem()?.texto }}</p>
    } @else {
      @if (de() === 'equipe') {
        <span class="rosto">
          @if (ultima()) {
            <app-rosto-da-equipe
              [nome]="mensagem()?.nome ?? null"
              [foto]="mensagem()?.foto ?? null"
              [tamanho]="32"
            />
          }
        </span>
      }
      <div class="fala">
        @if (de() === 'equipe' && primeira()) {
          <p class="quem">{{ mensagem()?.nome }}</p>
        }
        <span class="sr-only">{{ de() === 'eu' ? 'Você' : mensagem()?.nome }}: </span>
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
                alt=""
                decoding="async"
                [style.width.px]="largura()"
                [style.aspect-ratio]="f.largura + ' / ' + f.altura"
              />
              @if (saindo()?.estado === 'enviando') {
                <span class="m-girando" aria-hidden="true"></span>
              }
            </button>
          } @else {
            <p class="balao apagada">
              <app-icone nome="imagem" [tamanho]="19" [espessura]="1.8" />
              Esta imagem já foi apagada: o prazo de guarda acabou.
            </p>
          }
        } @else {
          <!-- Sem espaço entre os pedaços: o texto aparece como foi escrito. -->
          <!-- prettier-ignore -->
          <p class="balao texto">@for (p of pedacos(); track $index) {@if (p.rota) {<a [routerLink]="p.rota">{{ p.texto }}</a>} @else if (p.link) {<a [href]="p.link" target="_blank" rel="noopener noreferrer nofollow">{{ p.texto }}</a>} @else {<ng-container>{{ p.texto }}</ng-container>}}</p>
        }
        @if (saindo(); as s) {
          @if (s.estado !== 'falhou') {
            <p class="pe">
              {{ s.estado === 'esperando' ? 'Sai quando a internet voltar' : 'Enviando…' }}
            </p>
          } @else if (ultima()) {
            <div class="pe nao-foi" role="alert">
              <span>
                <app-icone nome="alerta" [tamanho]="15" [espessura]="2" />
                {{ s.falha ?? 'Não foi enviada. Confira a internet.' }}
              </span>
              <span class="acoes">
                <button type="button" (click)="deNovo.emit()">Tentar de novo</button>
                <button type="button" (click)="descartar.emit(s.chave)">Apagar</button>
              </span>
            </div>
          }
        } @else if (ultima()) {
          <p class="pe">
            {{ hora() }}
            @if (marca(); as m) {
              <span class="marca">{{ m }}</span>
            }
          </p>
        }
      </div>
    }
  `,
  styleUrls: ['../mensagens/mensagens-base.css', './bolha-do-suporte.css'],
})
export class BolhaDoSuporte {
  private readonly origem = inject(DOCUMENT).defaultView!.location.origin;
  private readonly router = inject(Router);

  /** Uma das duas: a que o servidor já tem ou a que ainda está saindo. */
  readonly mensagem = input<Mensagem | null>(null);
  readonly saindo = input<Saindo | null>(null);
  /** A primeira e a última de falas seguidas da mesma pessoa. */
  readonly primeira = input(true);
  readonly ultima = input(true);
  /** Chegou com a conversa aberta. */
  readonly nova = input(false);
  /** "Enviada" ou "Lida", só na última sua. */
  readonly marca = input<string | null>(null);

  readonly verImagem = output<ImagemDaConversa>();
  readonly deNovo = output();
  readonly descartar = output<string>();

  protected readonly de = computed(() => this.mensagem()?.de ?? 'eu');
  protected readonly hora = computed(() => horaDe(this.mensagem()?.em ?? ''));
  protected readonly foto = computed<ImagemDaConversa | null>(() => {
    const i = this.saindo()?.imagem;
    return i
      ? { url: i.previa, largura: i.largura, altura: i.altura }
      : (this.mensagem()?.imagem ?? null);
  });
  /** O tamanho em que ela aparece, já reservado: a conversa não pula quando a imagem chega. */
  protected readonly largura = computed(() => {
    const f = this.foto();
    if (!f) return 0;
    const escala = Math.min(1, LARGURA_DA_FOTO / f.largura, ALTURA_DA_FOTO / f.altura);
    return Math.max(96, Math.round(f.largura * escala));
  });
  protected readonly pedacos = computed(() =>
    pedacosDoTexto(this.mensagem()?.texto ?? this.saindo()?.texto ?? '', this.origem).map((p) => ({
      ...p,
      rota: p.link && p.interno ? this.router.parseUrl(p.link) : null,
    })),
  );
}
