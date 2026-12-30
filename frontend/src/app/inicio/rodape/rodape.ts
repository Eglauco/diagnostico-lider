import {
  afterNextRender,
  booleanAttribute,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmailDeContato } from '../../compartilhado/email-de-contato';
import { SISTEMA } from '../../compartilhado/enderecos';
import { DIAGNOSTICO_INDIVIDUAL, EMAIL_DE_CONTATO, MARCA } from '../../compartilhado/nomes';
import { RESPONSAVEL } from '../../privacidade/responsavel';
import { CONVITE } from '../convite';
import giro from '../imagens/giro-urso.filme' with { loader: 'file' };
import urso from '../imagens/objeto-urso.webp' with { loader: 'file' };
import { daRaiz, lerAparelho, suave } from '../motor/aparelho';
import { Filme } from '../motor/filme';
import { Rolagem } from '../motor/rolagem';

/**
 * O rodapé. O urso da abertura terminou aqui, do lado de fora da sala: ele está de costas e, quando a pessoa chega ao fim,
 * vira para olhar para ela.
 */
@Component({
  selector: 'app-rodape-do-inicio',
  imports: [EmailDeContato, RouterLink],
  styleUrls: ['../pagina.css', './rodape.css'],
  template: `
    <footer class="escura" [class.simples]="simples()" data-escuro>
      <p class="frase">Exigir com respeito: verdade, cobrança e confiança.</p>
      <nav class="so-no-site" aria-label="Rodapé">
        @for (l of links; track l.nome) {
          @if (l.aqui) {
            <a [routerLink]="l.para">{{ l.nome }}</a>
          } @else {
            <a [href]="l.para">{{ l.nome }}</a>
          }
        }
      </nav>
      <!-- O símbolo da acessibilidade, à vista em todas as páginas do site (Lei 13.146/2015, artigo 63). -->
      <p class="acesso">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.6" />
          <circle cx="12" cy="6.3" r="1.7" fill="currentColor" />
          <path
            d="M6 9.3l6 1.1 6-1.1M12 10.4v3.8M12 14.2l-2.6 5M12 14.2l2.6 5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <span>
          <strong>Site acessível.</strong> Encontrou uma barreira nesta página? Escreva para
          <a [href]="'mailto:' + email"><app-email-de-contato /></a>.
        </span>
      </p>
      <p class="direitos">
        <span>© 2026 {{ marca }}</span>
        @if (razaoSocial) {
          <span class="empresa">{{ razaoSocial }}</span>
        }
        <span>CNPJ {{ cnpj }}</span>
      </p>
      @if (!simples()) {
        <div class="letreiro" #letreiro aria-hidden="true">
          <span class="banco"
            >Liderança<i class="urso"
              ><img
                [src]="urso"
                width="800"
                height="770"
                alt=""
                loading="lazy"
                decoding="async"
                [class.saiu]="girando()" /><canvas
                #tela
                width="456"
                height="440"
              ></canvas></i></span
          >&ngsp;<span>Adulta</span>
        </div>
      }
    </footer>
  `,
})
export class RodapeDoInicio {
  /** Sem o letreiro e o urso: nas páginas de texto (a política, os Termos e o suporte). */
  readonly simples = input(false, { transform: booleanAttribute });

  private readonly letreiro = viewChild<ElementRef<HTMLElement>>('letreiro');
  private readonly tela = viewChild<ElementRef<HTMLCanvasElement>>('tela');

  protected readonly girando = signal(false);
  protected readonly urso = daRaiz(urso);
  protected readonly marca = MARCA;
  protected readonly razaoSocial = RESPONSAVEL.razaoSocial;
  protected readonly cnpj = RESPONSAVEL.cnpj;
  protected readonly email = EMAIL_DE_CONTATO;
  /** aqui: a página é deste mesmo pacote. As outras são do sistema, em outro endereço (compartilhado/enderecos.ts). */
  protected readonly links = [
    { nome: 'Entrar no portal', para: SISTEMA + '/portal-lider', aqui: false },
    {
      nome: DIAGNOSTICO_INDIVIDUAL ? 'Fazer o diagnóstico' : 'Criar a conta',
      para: CONVITE.para,
      aqui: false,
    },
    { nome: 'Conferir certificado', para: SISTEMA + '/certificado', aqui: false },
    { nome: 'Suporte', para: '/suporte', aqui: true },
    { nome: 'Termos de uso', para: '/termos', aqui: true },
    { nome: 'Privacidade e cookies', para: '/privacidade', aqui: true },
    { nome: 'Excluir a minha conta', para: SISTEMA + '/excluir-conta', aqui: false },
  ];

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const { semMovimento, economia } = lerAparelho();
      const el = this.letreiro()?.nativeElement;
      const tela = this.tela()?.nativeElement;
      if (!el || !tela) return;
      const desenho = tela.getContext('2d', { willReadFrequently: true });
      if (semMovimento || economia || !desenho) return;
      /** Meia volta (de costas) quando ele aparece, nenhuma quando a página termina. */
      let volta = 0.5;
      let mostrado = -1;
      const mostrar = () => {
        if (!filme.total) return;
        const n = filme.total;
        const achado = filme.perto((Math.round(volta * n) + n) % n);
        if (!achado || achado.indice === mostrado) return;
        mostrado = achado.indice;
        recortar(achado.imagem, desenho);
        this.girando.set(true);
      };
      const filme = new Filme(daRaiz(giro), { vagas: 20, circular: true, aoAbrir: mostrar });
      const chegando = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          chegando.disconnect();
          filme.baixar().catch(() => undefined);
        },
        { rootMargin: '150% 0px' },
      );
      chegando.observe(el);
      let desvio = 0;
      const solta = rolagem.acompanhar(el, 'chegada', (p, vendo) => {
        if (!vendo) return;
        // A página termina antes de o letreiro chegar ao alto da tela: a volta se completa quando ele aparece inteiro.
        volta = 0.5 * (1 - suave((p * innerHeight) / el.offsetHeight, 0.42, 0.98)) + desvio;
        mostrar();
      });
      // No computador, depois de virar, ele segue o mouse.
      const olhar = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        const novo = (0.5 - e.clientX / innerWidth) * 0.2;
        volta += novo - desvio;
        desvio = novo;
        mostrar();
      };
      const rodape = el.parentElement as HTMLElement;
      rodape.addEventListener('pointermove', olhar, { passive: true });
      destruir.onDestroy(() => {
        chegando.disconnect();
        rodape.removeEventListener('pointermove', olhar);
        solta();
        filme.fechar();
      });
    });
  }
}

/**
 * Cada quadro traz a cor à esquerda (dois terços da largura) e, ao lado dela, a silhueta com metade do tamanho: juntas, viram o
 * urso recortado.
 */
function recortar(quadro: ImageBitmap, desenho: CanvasRenderingContext2D): void {
  const { width: l, height: a } = desenho.canvas;
  const cor = (quadro.width * 2) / 3;
  desenho.clearRect(0, 0, l, a);
  desenho.drawImage(quadro, cor, 0, quadro.width / 3, quadro.height / 2, 0, 0, l, a);
  const silhueta = desenho.getImageData(0, 0, l, a).data;
  desenho.drawImage(quadro, 0, 0, cor, quadro.height, 0, 0, l, a);
  const urso = desenho.getImageData(0, 0, l, a);
  for (let i = 0; i < silhueta.length; i += 4) urso.data[i + 3] = silhueta[i];
  desenho.putImageData(urso, 0, 0);
}
