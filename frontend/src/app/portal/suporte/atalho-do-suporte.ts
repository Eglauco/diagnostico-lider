import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { CAMINHO, SuporteDoPortal } from './suporte-do-portal';

/**
 * O caminho para o Suporte no alto das Mensagens: ali a equipe não lê nem responde. Com um atendimento aberto, conta como ele está.
 * Quando a vez é da pessoa, fica verde e preso no alto da lista, no lugar da barra que a acompanha pelo portal: ela cobriria o título.
 */
@Component({
  selector: 'app-atalho-do-suporte',
  imports: [RouterLink, Icone],
  host: { '[class.chama]': 'chama()' },
  template: `
    <a [routerLink]="para()">
      <app-icone nome="suporte" [tamanho]="21" [espessura]="1.7" />
      @if (barra(); as b) {
        <span class="texto"><b>Suporte</b> · {{ b.texto }}</span>
        @if (chama() && suporte.novas(); as n) {
          <span class="numero" aria-hidden="true">{{ n > 9 ? '9+' : n }}</span>
        }
      } @else {
        <span class="texto">Precisa de ajuda? <b>Fale com o Suporte</b></span>
      }
      <app-icone class="vai" nome="seta-direita" [tamanho]="17" [espessura]="2" />
    </a>
  `,
  styles: `
    :host {
      display: block;
    }
    :host(.chama) {
      position: sticky;
      top: 0;
      z-index: 2;
      margin-bottom: 8px;
    }
    a {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      box-sizing: border-box;
      padding: 6px 12px 6px 14px;
      border-radius: 14px;
      color: rgba(255, 255, 255, 0.7);
      font: 400 14.5px/1.35 var(--pl-fonte);
      text-decoration: none;
      transition: background-color 180ms;
    }
    a:hover {
      background: rgba(255, 255, 255, 0.06);
    }
    a:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -2px;
    }
    .texto {
      flex: 1;
      min-width: 0;
    }
    b {
      color: #8fe9b2;
      font-weight: 600;
    }
    app-icone {
      flex: none;
    }
    .vai {
      opacity: 0.7;
    }
    :host(.chama) a {
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
      font-weight: 600;
    }
    :host(.chama) a:hover {
      background: #4bdb82;
    }
    :host(.chama) a:focus-visible {
      outline-color: var(--pl-sobre-destaque);
    }
    :host(.chama) b {
      color: inherit;
      font-weight: 700;
    }
    .numero {
      display: grid;
      flex: none;
      place-items: center;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      box-sizing: border-box;
      border-radius: 999px;
      background: #07101f;
      color: #fff;
      font-size: 12px;
      font-weight: 800;
    }
  `,
})
export class AtalhoDoSuporte {
  protected readonly suporte = inject(SuporteDoPortal);

  /** A lista está atrás de uma conversa (celular): ele continua no lugar, mas ninguém o vê. */
  readonly atras = input(false);
  private readonly noLugar = signal(false);
  /** Com um atendimento aberto, conta como ele está mesmo depois de a pessoa fechar a barra. */
  protected readonly barra = computed(() => {
    const a = this.suporte.atual();
    return this.suporte.barra() ?? (a?.aberto() ? (a.estado()?.barra ?? null) : null);
  });
  /** O convite para avaliar não é urgente: ele fica no texto, sem o verde. */
  protected readonly chama = computed(
    () => this.suporte.barra()?.tom === 'chama' && !this.suporte.daParaFechar(),
  );
  protected readonly para = computed(() => {
    const id = this.barra() ? this.suporte.atual()?.id() : 0;
    return id ? [CAMINHO, id] : [CAMINHO];
  });

  constructor() {
    const no = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    destruir.onDestroy(() => this.suporte.atalhoNaTela.set(false));
    effect(() => this.suporte.atalhoNaTela.set(this.noLugar() && !this.atras()));
    afterNextRender(() => {
      const observador = new IntersectionObserver(([e]) => this.noLugar.set(e.isIntersecting), {
        threshold: 0.6,
      });
      observador.observe(no);
      destruir.onDestroy(() => observador.disconnect());
    });
  }
}
