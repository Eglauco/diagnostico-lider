import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { fracaoDaAula, posicaoAtual } from '../aulas-na-ordem';
import { vistasDe } from '../aulas-vistas';
import { aulasDe, iniciais, rotaDoMentor } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PortalEstado, revendo } from '../portal-estado';
import { CapaDoConteudo } from './capa-do-conteudo';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { contar, ConteudoLigado } from './dados-da-comunidade';

/** Quantas outras rodas a coluna sugere. */
const OUTRAS = 4;

/** Uma aula na lista da roda: já vista, a que você está (ou a primeira, se ainda não começou) ou uma das próximas. */
type Situacao = 'feita' | 'atual' | 'proxima';

/**
 * As colunas da roda de um conteúdo, só com o que é dele.
 * - A da direita (`coluna="direita"`): o seu progresso (só no computador: no celular, o topo já leva à aula), as aulas
 *   (só entre 1.024 e 1.440 px), quem ensina (até 1.440 px) e outras rodas para continuar a conversa (os conteúdos
 *   mais parecidos, com quantas conversas cada um tem). No celular, vem depois das conversas: o fim da página leva a outra roda.
 * - A da esquerda (`coluna="esquerda"`, que a moldura só mostra a partir de 1.440 px): as aulas, com as que você já
 *   viu e onde parou, cada uma levando à aula (onde ficam as dúvidas ao mentor), e quem ensina.
 */
@Component({
  selector: 'app-lado-da-roda',
  imports: [NgOptimizedImage, RouterLink, Icone, FocoDaFoto, CapaDoConteudo],
  styleUrls: ['../jornada/jornada-base.css', './comunidade-base.css', './lado-da-roda.css'],
  template: `
    @let t = conteudo().titulo;
    @let p = progresso();
    @let direita = coluna() === 'direita';
    @if (direita) {
      <section class="cartao progresso" [attr.aria-labelledby]="coluna() + '-roda-progresso'">
        <h2 [id]="coluna() + '-roda-progresso'" class="c-titulo-pequeno">Seu progresso</h2>
        <div class="barra" aria-hidden="true"><span [style.width.%]="p.fracao * 100"></span></div>
        <p class="progresso-texto">{{ p.texto }}</p>
        <a
          class="j-link"
          [routerLink]="['/portal-lider/assistir', t.id]"
          [queryParams]="p.aula ? { aula: p.aula } : {}"
        >
          {{ p.botao }} <app-icone nome="seta-direita" [tamanho]="18" />
        </a>
      </section>
    }

    <!-- As aulas (o conteúdo de um vídeo só não tem lista: o topo já leva a ele). -->
    @if (modulos().length && aulas().length > 1) {
      <section
        class="cartao aulas"
        [class.so-no-meio]="direita"
        [attr.aria-labelledby]="coluna() + '-roda-aulas'"
      >
        <h2 [id]="coluna() + '-roda-aulas'" class="c-titulo-pequeno">As aulas</h2>
        <p class="aulas-dica">As dúvidas de cada aula ficam dentro dela, com o mentor.</p>
        @for (m of modulos(); track m.numero) {
          @if (modulos().length > 1) {
            <p class="modulo">Módulo {{ m.numero }} · {{ m.nome }}</p>
          }
          <ol class="lista-aulas">
            @for (a of m.aulas; track a.id) {
              @let s = situacao(a.id);
              <li>
                <a
                  class="aula"
                  [class.feita]="s === 'feita'"
                  [class.atual]="s === 'atual'"
                  [routerLink]="['/portal-lider/assistir', t.id]"
                  [queryParams]="{ aula: a.id }"
                  [attr.aria-current]="s === 'atual' ? 'step' : null"
                >
                  <span class="aula-marca" aria-hidden="true">
                    @switch (s) {
                      @case ('feita') {
                        <app-icone nome="ok" [tamanho]="16" />
                      }
                      @case ('atual') {
                        <app-icone nome="play" [tamanho]="14" />
                      }
                      @default {
                        {{ numeroDa(a.id) }}
                      }
                    }
                  </span>
                  <span class="aula-texto">
                    <b
                      ><span class="sr-only">Aula {{ numeroDa(a.id) }}: </span>{{ a.nome }}</b
                    >
                    <small
                      >{{ a.minutos ? a.minutos + ' min' : 'Vídeo'
                      }}{{
                        s === 'feita'
                          ? ' · vista'
                          : s === 'atual'
                            ? comecou()
                              ? ' · você parou aqui'
                              : ' · comece por aqui'
                            : ''
                      }}</small
                    >
                  </span>
                </a>
              </li>
            }
          </ol>
        }
      </section>
    }

    @if (conteudo().mentor; as m) {
      <section
        class="cartao"
        [class.ate-largo]="direita"
        [attr.aria-labelledby]="coluna() + '-roda-mentor'"
      >
        <h2 [id]="coluna() + '-roda-mentor'" class="c-titulo-pequeno">Quem ensina</h2>
        <a class="mentor" [routerLink]="m.id ? rotaDoMentor(m) : null">
          <span class="mentor-foto" aria-hidden="true">
            @if (m.foto) {
              <img
                [ngSrc]="m.foto"
                [focoDe]="m.foto"
                fill
                ngSrcset="240w, 640w"
                sizes="56px"
                alt=""
              />
            } @else {
              {{ iniciais(m.nome) }}
            }
          </span>
          <span class="mentor-texto">
            <b>{{ m.nome }}</b>
            @if (m.especialidade || m.miniBio; as sobre) {
              <small>{{ sobre }}</small>
            }
          </span>
          @if (m.id) {
            <app-icone nome="seta-direita" class="seta" [tamanho]="20" />
          }
        </a>
      </section>
    }

    @if (direita && outras().length) {
      <section class="cartao" [attr.aria-labelledby]="coluna() + '-roda-outras'">
        <h2 [id]="coluna() + '-roda-outras'" class="c-titulo-pequeno">Outros conteúdos</h2>
        <ul class="outras">
          @for (o of outras(); track o.conteudo.titulo.id) {
            <li>
              <a
                class="outra"
                routerLink="/portal-lider/comunidade"
                [queryParams]="{ conteudo: o.conteudo.titulo.id }"
              >
                <app-capa-do-conteudo
                  [titulo]="o.conteudo.titulo"
                  tamanhos="(min-width: 1024px) 8vw, 28vw"
                />
                <span class="outra-texto">
                  <b>{{ o.conteudo.titulo.nome }}</b>
                  <small>{{
                    o.conversas === null
                      ? ''
                      : o.conversas
                        ? contar(o.conversas, 'conversa', 'conversas')
                        : 'Abra a primeira conversa'
                  }}</small>
                </span>
              </a>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class LadoDaRoda {
  readonly conteudo = input.required<ConteudoLigado>();
  /** Qual das duas colunas da roda (ver acima). */
  readonly coluna = input<'direita' | 'esquerda'>('direita');

  private readonly estado = inject(ComunidadeDoPortal);
  private readonly portal = inject(PortalEstado);
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly contar = contar;
  protected readonly iniciais = iniciais;
  protected readonly rotaDoMentor = rotaDoMentor;

  protected readonly progresso = computed(() => {
    const t = this.conteudo().titulo;
    const aulas = aulasDe(t);
    const p = this.portal.progressoDe(t.id);
    if (!p)
      return {
        fracao: 0,
        texto: 'Você ainda não começou este conteúdo.',
        botao: 'Começar o conteúdo',
        aula: null,
      };
    if (p.concluido && !revendo(p))
      return { fracao: 1, texto: 'Você concluiu este conteúdo.', botao: 'Ver de novo', aula: null };
    const i = posicaoAtual(t, p);
    // Rever um concluído é percorrer de novo: vale o caminho até a aula da revisão.
    const visto = p.concluido
      ? i + (this.portal.fracao(t.id) ?? 0)
      : aulas.reduce((soma, a) => soma + (fracaoDaAula(t, a, p) ?? 0), 0);
    return {
      fracao: Math.min(1, visto / Math.max(1, aulas.length)),
      texto:
        aulas.length > 1
          ? `Aula ${i + 1} de ${aulas.length}: ${aulas[i].nome}`
          : 'Você começou este conteúdo.',
      botao: 'Continuar',
      aula: aulas[i]?.id ?? null,
    };
  });

  protected readonly modulos = computed(() => this.conteudo().titulo.modulos ?? []);
  protected readonly aulas = computed(() => aulasDe(this.conteudo().titulo));
  /** Se você já começou o conteúdo (sem progresso, a primeira aula é a "atual": comece por aqui). */
  protected readonly comecou = computed(() => !!this.portal.progressoDe(this.conteudo().titulo.id));
  /** As que você já viu, cada uma por si, e a em que está: antes de começar, a primeira; no concluído (e não revendo), nenhuma. */
  private readonly vistas = computed(() => {
    const t = this.conteudo().titulo;
    return vistasDe(t, this.portal.progressoDe(t.id));
  });
  private readonly aulaAtual = computed(() => {
    const t = this.conteudo().titulo;
    const p = this.portal.progressoDe(t.id);
    return p?.concluido && !revendo(p) ? null : (this.aulas()[posicaoAtual(t, p)]?.id ?? null);
  });

  /** O número da aula no conteúdo inteiro, como no "Continuar a aula 6 de 6" do topo (e não dentro do módulo). */
  protected numeroDa(aula: string): number {
    return this.aulas().findIndex((a) => a.id === aula) + 1;
  }

  protected situacao(aula: string): Situacao {
    if (aula === this.aulaAtual()) return 'atual';
    return this.vistas().has(aula) ? 'feita' : 'proxima';
  }

  /**
   * Os conteúdos mais parecidos que têm conversas (publicados, com aulas), na ordem do catálogo. As contagens chegam
   * de cada um (nulas enquanto isso: a linha guarda o lugar).
   */
  protected readonly outras = computed(() => {
    const atual = this.conteudo().titulo;
    return this.catalogo
      .semelhantes(atual, 12)
      .map((t) => this.estado.conteudo(t.id))
      .filter((c): c is ConteudoLigado => !!c && c.titulo.id !== atual.id)
      .slice(0, OUTRAS)
      .map((c) => ({ conteudo: c, conversas: this.estado.infoDe(c.titulo.id)?.conversas ?? null }));
  });
}
