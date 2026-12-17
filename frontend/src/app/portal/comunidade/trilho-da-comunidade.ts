import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { Icone } from '../icone';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { CapaDoPerfil } from './capa-do-perfil';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { FILTROS_DO_MURAL, MOMENTOS } from './dados-da-comunidade';

/** O trilho fica preso logo abaixo do topo do portal (80 px) e para 16 px antes do pé da tela. */
const TOPO = 96;
const FOLGA = 16;

type Pagina = 'mural' | 'conversa';

/** As páginas pelo caminho da rota (portal.routes.ts). */
const PAGINAS: Record<string, Pagina> = {
  comunidade: 'mural',
  'comunidade/conversa/:id': 'conversa',
};

/**
 * A coluna da esquerda da Comunidade no computador largo (a partir de 1.440 px), como nas comunidades de
 * referência: o seu perfil no alto (o cartão do LinkedIn: capa, foto, nome, a sua linha e a empresa) e, embaixo, o
 * mural com os filtros dele (as suas postagens e respostas e o que você segue). Escrever fica no campo do alto do mural.
 * Abaixo dessa largura, as fichas do mural fazem esse papel.
 */
@Component({
  selector: 'app-trilho-da-comunidade',
  host: { '[style.--trilho-topo.px]': 'topo()' },
  imports: [RouterLink, Icone, AvatarDaComunidade, CapaDoPerfil],
  template: `
    <!-- O seu cartão, como o do LinkedIn: tocar na foto ou no nome abre o seu perfil (a equipe do painel não tem). -->
    @if (estado.voce(); as eu) {
      <section class="perfil" aria-label="Seu perfil">
        <app-capa-do-perfil [cor]="eu.cor" />
        <a class="quem" [routerLink]="['/portal-lider/comunidade/lider', eu.codigo]">
          <app-avatar-da-comunidade
            class="foto"
            [nome]="eu.nome"
            [cor]="eu.cor"
            [foto]="estado.fotoDeVoce()"
            [tamanho]="72"
          />
          <span class="nome"><span class="sr-only">Ver o seu perfil: </span>{{ eu.nome }}</span>
        </a>
        @if (eu.linha) {
          <p class="papel">{{ eu.linha }}</p>
        }
        <!-- Na comunidade aberta a empresa não aparece: fica o momento de liderança. -->
        @if (estado.empresa(); as empresa) {
          <p class="onde"><app-icone nome="predio" [tamanho]="16" /> {{ empresa }}</p>
        } @else if (eu.momento) {
          <p class="onde"><app-icone nome="pessoas" [tamanho]="16" /> {{ momentos[eu.momento] }}</p>
        }
      </section>
    } @else if (!estado.pronta()) {
      <span class="perfil-esqueleto" aria-hidden="true"></span>
    }

    <!-- O mural inteiro e, embaixo, os filtros dele (os posts não têm tema). -->
    <nav class="secao" aria-label="Mural">
      <a
        routerLink="/portal-lider/comunidade"
        [state]="manter"
        [class.ativa]="pagina() === 'mural' && !filtro()"
        [attr.aria-current]="pagina() === 'mural' && !filtro() ? 'page' : null"
      >
        <span class="nome">Mural</span>
      </a>
      @for (f of filtros(); track f.id) {
        <a
          routerLink="/portal-lider/comunidade"
          [queryParams]="{ filtro: f.id }"
          [state]="manter"
          [class.ativa]="pagina() === 'mural' && filtro() === f.id"
          [attr.aria-current]="pagina() === 'mural' && filtro() === f.id ? 'page' : null"
        >
          <span class="nome">{{ f.nome }}</span>
        </a>
      }
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }
    .perfil {
      overflow: hidden;
      padding: 0 16px 16px;
      border-radius: 16px;
      background: var(--pl-superficie);
    }
    .perfil app-capa-do-perfil {
      --capa-altura: 60px;
      margin: 0 -16px;
    }
    .perfil-esqueleto {
      display: block;
      height: 196px;
      border-radius: 16px;
      background: var(--pl-superficie);
    }
    .quem {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
      margin-top: -36px;
      border-radius: 10px;
      color: #fff;
      text-decoration: none;
    }
    .foto {
      box-shadow: 0 0 0 3px var(--pl-superficie);
    }
    .nome {
      font: 700 18px/1.25 var(--pl-fonte-titulo);
    }
    .quem:hover .nome {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .quem:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 4px;
    }
    .papel {
      margin: 4px 0 0;
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.4;
    }
    .onde {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 10px 0 0;
      color: var(--pl-texto-3);
      font-size: 13px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    /* minmax(0, 1fr): um nome longo quebra a linha em vez de alargar a coluna e passar da borda do trilho. */
    .secao {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px solid var(--pl-linha);
    }
    .secao a {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      padding: 0 12px;
      border-radius: 12px;
      color: var(--pl-texto-2);
      font-size: 15px;
      font-weight: 600;
      text-decoration: none;
    }
    .secao a:hover {
      background: rgba(255, 255, 255, 0.06);
      color: #fff;
    }
    .secao a {
      font-weight: 500;
    }
    .secao a.ativa {
      background: rgba(47, 203, 107, 0.12);
      box-shadow: inset 3px 0 0 var(--pl-destaque);
      color: #fff;
      font-weight: 600;
    }
    .nome {
      flex: 1;
      min-width: 0;
    }
    a:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -2px;
    }
  `,
})
export class TrilhoDaComunidade {
  protected readonly estado = inject(ComunidadeDoPortal);

  /**
   * Onde o trilho fica preso (a moldura usa no position: sticky). Se ele cabe na tela, logo abaixo do topo do portal;
   * se é mais alto (tela baixa), ele rola junto com o mural até o fim dele aparecer e só então fica preso
   * pelo pé. Antes, ele rolava por dentro sem barra e o fim parecia cortado.
   */
  private readonly altura = signal(0);
  private readonly alturaDaTela = signal(0);
  protected readonly topo = computed(() =>
    Math.min(TOPO, Math.floor(this.alturaDaTela() - this.altura() - FOLGA)),
  );
  private readonly rota = inject(ActivatedRoute);
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly momentos = MOMENTOS;

  protected readonly pagina = computed<Pagina>(
    () => PAGINAS[this.rota.snapshot.routeConfig?.path ?? ''] ?? 'mural',
  );
  /** Os filtros falam do que é seu: a equipe do painel, que só lê, vê só o mural. */
  protected readonly filtros = computed(() =>
    this.estado.somenteLeitura() ? [] : FILTROS_DO_MURAL,
  );
  private readonly filtroNaUrl = toSignal(
    this.rota.queryParamMap.pipe(map((q) => q.get('filtro'))),
  );
  /** O filtro aberto no mural (?filtro=), ou nulo no mural inteiro. */
  protected readonly filtro = computed(
    () => FILTROS_DO_MURAL.find((f) => f.id === this.filtroNaUrl())?.id ?? null,
  );

  constructor() {
    const elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const janela = inject(DOCUMENT).defaultView;
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      if (!janela) return;
      const medirTela = () => this.alturaDaTela.set(janela.innerHeight);
      medirTela();
      janela.addEventListener('resize', medirTela);
      const observador = new ResizeObserver(([e]) =>
        this.altura.set(e.borderBoxSize[0]?.blockSize ?? elemento.offsetHeight),
      );
      observador.observe(elemento);
      destruir.onDestroy(() => {
        janela.removeEventListener('resize', medirTela);
        observador.disconnect();
      });
    });
  }
}
