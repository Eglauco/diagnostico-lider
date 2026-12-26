import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { DenunciasDaComunidade } from './denuncias-da-comunidade';
import { FilaDoMentor } from './fila-do-mentor';
import { MensagensNoPainel } from './mensagens-no-painel';
import { PainelDaComunidade } from './painel-da-comunidade';
import { PerguntasDeSegundaNoPainel } from './perguntas-de-segunda';

/** As abas da página (?aba=). Sem nada, as perguntas das aulas. */
type AbaDaComunidade = 'mentor' | 'denuncias' | 'mensagens' | 'pergunta-de-segunda';

/**
 * /administrador/comunidade: as perguntas que os líderes fizeram nas aulas (as que esperam a equipe e as que
 * esperam os mentores), as denúncias (?aba=denuncias), as chaves e os números das mensagens entre líderes
 * (?aba=mensagens) e a lista da Pergunta de segunda (?aba=pergunta-de-segunda). Desde 19/12/2026 há uma só comunidade para todos os líderes do portal, e desde
 * 20/12/2026 sem empresa nenhuma. Os números das abas vêm de GET /contagens.
 */
@Component({
  selector: 'app-comunidade-pagina',
  imports: [
    RouterLink,
    FilaDoMentor,
    DenunciasDaComunidade,
    MensagensNoPainel,
    PerguntasDeSegundaNoPainel,
  ],
  styleUrl: './comunidade.css',
  styles: `
    .abas {
      display: inline-flex;
      max-width: 100%;
      gap: 2px;
      overflow-x: auto;
      padding: 4px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.7);
      box-shadow: inset 0 0 0 1px var(--color-linha);
      scrollbar-width: none;
    }
    /* A aba tem 44 px; o toque pega 48 (a borda invisível do ::before, dentro do respiro da faixa). */
    .abas a {
      position: relative;
      display: inline-flex;
      flex: none;
      min-height: 44px;
      align-items: center;
      gap: 8px;
      padding: 0 16px;
      border-radius: 999px;
      color: var(--color-abeto-2);
      font-size: 15px;
      font-weight: 600;
      white-space: nowrap;
      transition:
        background-color 160ms,
        color 160ms;
    }
    .abas a::before {
      content: '';
      position: absolute;
      inset: -2px -1px;
    }
    .abas a:hover {
      color: var(--color-abeto);
    }
    .abas a[aria-current='page'] {
      background: var(--color-abeto);
      color: #fff;
    }
    .abas a:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .abas a[aria-current='page'] .conta {
      background: #fff;
      color: var(--color-abeto);
    }
    @media (width < 24rem) {
      .abas a {
        padding: 0 12px;
        font-size: 14.5px;
      }
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:px-8">
      <div class="max-w-2xl">
        <p class="sobretitulo">Portal do Líder</p>
        <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Comunidade</h1>
        <p class="mt-3 text-[16px] leading-snug text-abeto-2">
          Uma comunidade só para todos os líderes do portal. Aqui você responde as perguntas à
          equipe, acompanha as dos mentores, revê as denúncias, cuida das mensagens entre líderes e
          escolhe as perguntas de segunda.
        </p>
      </div>

      <nav #abas class="abas mt-6" aria-label="Comunidade">
        <a
          routerLink="/administrador/comunidade"
          [state]="manter"
          [attr.aria-current]="abaAtual() === 'mentor' ? 'page' : null"
        >
          Perguntas das aulas
          @if (painel.contagens()?.perguntasAbertas; as n) {
            <span class="conta" aria-hidden="true">{{ numero(n) }}</span>
            <span class="sr-only"
              >({{ n === 1 ? '1 esperando a equipe' : numero(n) + ' esperando a equipe' }})</span
            >
          }
        </a>
        <a
          routerLink="/administrador/comunidade"
          [queryParams]="{ aba: 'denuncias' }"
          [state]="manter"
          [attr.aria-current]="abaAtual() === 'denuncias' ? 'page' : null"
        >
          Denúncias
          @if (naModeracao(); as n) {
            <span class="conta" aria-hidden="true">{{ numero(n) }}</span>
            <span class="sr-only"
              >({{ n === 1 ? '1 esperando a equipe' : numero(n) + ' esperando a equipe' }})</span
            >
          }
        </a>
        <a
          routerLink="/administrador/comunidade"
          [queryParams]="{ aba: 'mensagens' }"
          [state]="manter"
          [attr.aria-current]="abaAtual() === 'mensagens' ? 'page' : null"
        >
          Mensagens
        </a>
        <a
          routerLink="/administrador/comunidade"
          [queryParams]="{ aba: 'pergunta-de-segunda' }"
          [state]="manter"
          [attr.aria-current]="abaAtual() === 'pergunta-de-segunda' ? 'page' : null"
        >
          Pergunta de segunda
        </a>
      </nav>

      @switch (abaAtual()) {
        @case ('denuncias') {
          <app-denuncias-da-comunidade />
        }
        @case ('mensagens') {
          <app-mensagens-no-painel />
        }
        @case ('pergunta-de-segunda') {
          <app-perguntas-de-segunda />
        }
        @default {
          <app-fila-do-mentor />
        }
      }
    </main>
  `,
})
export class ComunidadePagina {
  protected readonly painel = inject(PainelDaComunidade);

  private readonly abas = viewChild.required<ElementRef<HTMLElement>>('abas');

  constructor() {
    void this.painel.atualizarContagens();
    // No celular as abas não cabem: a faixa rola de lado até a aba aberta (a página não rola). Os números chegam depois e
    // alargam as abas: a conta é refeita com eles.
    afterRenderEffect(() => {
      this.abaAtual();
      this.painel.contagens();
      const faixa = this.abas().nativeElement;
      const atual = faixa.querySelector<HTMLElement>('[aria-current="page"]');
      if (!atual) return;
      const f = faixa.getBoundingClientRect();
      const a = atual.getBoundingClientRect();
      if (a.left < f.left) faixa.scrollLeft += a.left - f.left - 8;
      else if (a.right > f.right) faixa.scrollLeft += a.right - f.right + 8;
    });
  }
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly numero = numero;

  /** ?aba=denuncias, ?aba=mensagens ou ?aba=pergunta-de-segunda (sem nada, as perguntas das aulas). */
  readonly aba = input<string | undefined>();

  protected readonly abaAtual = computed<AbaDaComunidade>(() => {
    const aba = this.aba();
    return aba === 'denuncias' || aba === 'mensagens' || aba === 'pergunta-de-segunda'
      ? aba
      : 'mentor';
  });
  /** As denúncias e as contestações que esperam alguém decidir, e as pessoas com bloqueio que a equipe ainda não viu. */
  protected readonly naModeracao = computed(() => {
    const c = this.painel.contagens();
    return c ? c.denunciasAbertas + c.contestacoesAbertas + (c.bloqueios ?? 0) : 0;
  });
}
