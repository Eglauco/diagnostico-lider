import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { aulasDe, fotoDaAula } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { MesaDaConversa } from './mesa-da-conversa';
import { tempoDoVideo } from './regras-das-mensagens';
import type { Olhares } from './tipos-das-mensagens';

/**
 * Mesma aula, dois olhares: os dois veem o mesmo trecho e respondem à mesma pergunta sem ver a resposta do outro. As duas
 * abrem juntas, para ninguém responder "o mesmo que você".
 */
@Component({
  selector: 'app-cartao-dos-olhares',
  imports: [RouterLink, NgOptimizedImage, FocoDaFoto, AvatarDaComunidade, Icone],
  template: `
    <a
      class="aula"
      [routerLink]="para().rota"
      [queryParams]="para().query"
      [attr.aria-label]="rotulo()"
      draggable="false"
    >
      @if (foto(); as f) {
        <img
          [ngSrc]="f"
          [focoDe]="f"
          fill
          ngSrcset="480w, 960w"
          sizes="360px"
          alt=""
          draggable="false"
        />
      }
      <span class="play"><app-icone nome="play" [tamanho]="20" /></span>
      <span class="onde">
        <b>{{ olhares().trecho.nome ?? olhares().trecho.conteudoNome ?? 'Conteúdo fora do ar' }}</b>
        @if (tempo(); as t) {
          <span>a partir de {{ t }}</span>
        }
      </span>
    </a>
    <div class="dentro">
      <p class="tipo">
        <app-icone nome="olhares" [tamanho]="18" [espessura]="1.9" /> Mesma aula, dois olhares
      </p>
      <p class="pergunta">{{ olhares().pergunta }}</p>

      @if (aberto()) {
        @for (r of respostas(); track r.quem) {
          <div class="resposta">
            <app-avatar-da-comunidade
              [nome]="r.nome"
              [cor]="r.cor"
              [foto]="r.foto"
              [foco]="r.foco"
              [tamanho]="32"
            />
            <div>
              <b>{{ r.quem }}</b>
              <p>{{ r.texto }}</p>
            </div>
          </div>
        }
      } @else {
        @if (olhares().minhaResposta; as m) {
          <div class="resposta">
            <app-avatar-da-comunidade
              [nome]="eu().nome"
              [cor]="eu().cor"
              [foto]="eu().foto"
              [foco]="eu().foco"
              [tamanho]="32"
            />
            <div>
              <b>Você</b>
              <p>{{ m.texto }}</p>
            </div>
          </div>
          <p class="espera">
            <app-icone nome="cadeado" [tamanho]="16" [espessura]="1.9" />
            @if (mesa.conversa()?.pessoa) {
              <span>As duas respostas abrem juntas, quando {{ mesa.nomeNoMeio() }} responder.</span>
            } @else {
              <span>A conta foi excluída antes da outra resposta.</span>
            }
          </p>
        } @else {
          @if (olhares().outraResposta) {
            <div class="resposta fechada">
              <app-avatar-da-comunidade
                [nome]="outra().nome"
                [cor]="outra().cor"
                [foto]="outra().foto"
                [foco]="outra().foco"
                [tamanho]="32"
              />
              <div>
                <b>{{ mesa.nome() }} já respondeu</b>
                <span class="riscos" aria-hidden="true"><i></i><i></i></span>
                <p class="espera">
                  <app-icone nome="cadeado" [tamanho]="16" [espessura]="1.9" /> Abre quando você
                  responder
                </p>
              </div>
            </div>
          } @else {
            <p class="espera">
              <app-icone nome="cadeado" [tamanho]="16" [espessura]="1.9" />
              <span>Cada um responde sem ver a resposta do outro. As duas abrem juntas.</span>
            </p>
          }
          @if (mesa.podeEscrever()) {
            <button
              type="button"
              class="botao"
              (click)="mesa.janela.set({ qual: 'responder-olhares', olhares: olhares() })"
            >
              Escrever a minha resposta
            </button>
          }
        }
      }
    </div>
  `,
  styleUrl: './cartao-dos-olhares.css',
})
export class CartaoDosOlhares {
  readonly olhares = input.required<Olhares>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly catalogo = inject(CatalogoDoPortal);

  protected readonly aberto = computed(() => {
    const o = this.olhares();
    return !!o.minhaResposta && !!o.outraResposta?.texto;
  });
  protected readonly eu = this.mesa.eu;
  protected readonly outra = computed(() => {
    const p = this.mesa.conversa()?.pessoa;
    return {
      nome: this.mesa.conversa()?.nome ?? '',
      cor: p?.cor ?? '#4a4d55',
      foto: p?.foto ?? null,
      foco: p?.foco ?? null,
    };
  });
  /** Quem perguntou aparece primeiro. */
  protected readonly respostas = computed(() => {
    const o = this.olhares();
    const minha = { ...this.eu(), quem: 'Você', texto: o.minhaResposta?.texto ?? '' };
    const dela = { ...this.outra(), quem: this.mesa.nome(), texto: o.outraResposta?.texto ?? '' };
    return o.meu ? [minha, dela] : [dela, minha];
  });

  protected readonly foto = computed(() => {
    const t = this.catalogo.titulo(this.olhares().trecho.conteudo);
    if (!t) return null;
    const aula = aulasDe(t).find((a) => a.id === this.olhares().trecho.aula);
    return aula ? fotoDaAula(t, aula) : `${t.foto}?ar=16:9`;
  });
  protected readonly tempo = computed(() => {
    const s = this.olhares().trecho.segundos;
    return s ? tempoDoVideo(s) : null;
  });
  protected readonly para = computed(() => {
    const t = this.olhares().trecho;
    return {
      rota: ['/portal-lider/assistir', t.conteudo],
      query: {
        ...(t.aula ? { aula: t.aula } : {}),
        ...(t.segundos ? { em: t.segundos } : {}),
      },
    };
  });
  protected readonly rotulo = computed(
    () =>
      `Abrir a aula ${this.mesa.aulaPorExtenso(this.olhares().trecho)}${this.tempo() ? `, a partir de ${this.tempo()}` : ''}`,
  );
}
