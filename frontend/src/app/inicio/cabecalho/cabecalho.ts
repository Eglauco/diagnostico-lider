import {
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { SISTEMA } from '../../compartilhado/enderecos';
import { MarcaDaLideranca } from '../../compartilhado/marca-da-lideranca';
import { CONVITE } from '../convite';
import { podeTocar, Som } from '../som/som';

/**
 * O cabeçalho da página inicial, por cima das cenas: letras claras no escuro e escuras no claro. Ele sai quando a pessoa
 * desce e volta quando ela sobe, para o celular ter a tela inteira. Depois que o botão da abertura sai da tela, leva o mesmo
 * convite junto. As partes escuras da página têm data-escuro. O botão do som é o primeiro da direita: ele só existe no
 * navegador, e assim não empurra os outros ao chegar.
 */
@Component({
  selector: 'app-cabecalho-do-inicio',
  imports: [MarcaDaLideranca, RouterLink],
  styleUrl: './cabecalho.css',
  host: {
    '[class.recolhido]': 'escondido()',
    '[class.escuro]': 'escuro()',
    '[class.solto]': 'solto()',
  },
  template: `
    <header>
      <a class="marca" routerLink="/" aria-label="Liderança Adulta, início">
        <app-marca-da-lideranca [nome]="comBotao() ? 'max-[500px]:hidden' : 'hidden'" />
      </a>
      @if (comSom()) {
        <button
          class="som"
          type="button"
          aria-label="Som da página"
          [attr.aria-pressed]="som.ligado()"
          [class.da-lugar]="comBotao() && !som.usado()"
          (click)="som.alternar()"
        >
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false">
            <path d="M4 9.6h3.4L12 5.8v12.4l-4.6-3.8H4z" />
            @if (som.ligado()) {
              <path class="onda" d="M15.4 9.4a3.7 3.7 0 0 1 0 5.2" />
              <path class="onda" d="M18.1 6.9a7.2 7.2 0 0 1 0 10.2" />
            } @else {
              <path d="m16 9.7 4.6 4.6m0-4.6L16 14.3" />
            }
          </svg>
        </button>
      }
      <nav aria-label="Nesta página">
        @for (a of atalhos; track a.para) {
          <a routerLink="/" [fragment]="a.para">{{ a.nome }}</a>
        }
      </nav>
      @if (!comBotao()) {
        <a class="empresas" routerLink="/" fragment="empresas">Empresas</a>
      }
      <a
        class="entrar"
        [class.cede]="comBotao()"
        [class.da-lugar]="comBotao() && som.usado()"
        [href]="portal"
        >Entrar</a
      >
      @if (comBotao()) {
        <!-- No celular, a palavra do meio sai: "Criar conta". -->
        <a class="botao-primario" [href]="convite.para"
          ><span
            >{{ palavras[0] }} <i>{{ palavras[1] }} </i>{{ palavras[2] }}</span
          ></a
        >
      }
    </header>
  `,
})
export class CabecalhoDoInicio {
  /** O botão da abertura já saiu da tela. */
  readonly comBotao = input(false);

  protected readonly portal = SISTEMA + '/portal-lider';
  protected readonly convite = CONVITE;
  protected readonly palavras = CONVITE.botao.split(' ');
  protected readonly som = inject(Som);
  protected readonly comSom = signal(false);
  protected readonly escondido = signal(false);
  protected readonly escuro = signal(true);
  protected readonly solto = signal(false);
  protected readonly atalhos = [
    { nome: 'As nove crianças', para: 'criancas' },
    { nome: 'O portal', para: 'portal' },
    { nome: 'Para empresas', para: 'empresas' },
  ];

  constructor() {
    const destruir = inject(DestroyRef);
    // A barra do navegador do celular acompanha: noite nas partes escuras, névoa nas claras.
    const meta = inject(Meta);
    const pintar = (cor: string) => meta.updateTag({ name: 'theme-color', content: cor });
    effect(() => pintar(this.escuro() ? '#050d0b' : '#edf2ef'));
    destruir.onDestroy(() => pintar('#edf2ef'));
    afterNextRender(() => {
      this.comSom.set(podeTocar());
      let antes = window.scrollY;
      let largura = window.innerWidth;
      const aoRolar = () => {
        const agora = window.scrollY;
        this.solto.set(agora > 40);
        // O aparelho girou, e a página se acertou sozinha (motor/mesmo-lugar.ts): não foi a pessoa que subiu.
        if (largura !== window.innerWidth) {
          largura = window.innerWidth;
          antes = agora;
          return;
        }
        // Uns poucos pixels de folga: o dedo treme, e o elástico do iPhone rola um pouco para trás no fim da página.
        if (Math.abs(agora - antes) < 8) return;
        this.escondido.set(agora > antes && agora > 120);
        antes = agora;
      };
      aoRolar();
      // Que parte da página está embaixo do cabeçalho: uma faixa fina, no alto da tela.
      const embaixo = new Set<Element>();
      const olho = new IntersectionObserver(
        (mudancas) => {
          for (const m of mudancas) {
            if (m.isIntersecting) embaixo.add(m.target);
            else embaixo.delete(m.target);
          }
          this.escuro.set(embaixo.size > 0);
        },
        { rootMargin: '-28px 0px -93% 0px' },
      );
      document.querySelectorAll('[data-escuro]').forEach((parte) => olho.observe(parte));
      window.addEventListener('scroll', aoRolar, { passive: true });
      destruir.onDestroy(() => {
        window.removeEventListener('scroll', aoRolar);
        olho.disconnect();
      });
    });
  }
}
