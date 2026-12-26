import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
  viewChildren,
} from '@angular/core';

import { BotaoDeCopiar } from '../../compartilhado/botao-de-copiar';
import { EmailDeContato } from '../../compartilhado/email-de-contato';
import { EMAIL_DE_CONTATO, MARCA } from '../../compartilhado/nomes';
import aleFalando from '../imagens/ale-falando.avif' with { loader: 'file' };
import treinamento from '../imagens/treinamento.avif' with { loader: 'file' };
import { daRaiz, entre, lerAparelho } from '../motor/aparelho';
import { escritor } from '../motor/escritor';
import { Rolagem } from '../motor/rolagem';
import { Colina } from './colina';

/**
 * O que a empresa pode levar, em três cartões que se empilham: o de baixo recua enquanto o próximo chega. Depois, o e-mail da
 * equipe e uma mensagem pronta para quem precisa convencer outra pessoa.
 */
@Component({
  selector: 'app-para-empresas',
  imports: [BotaoDeCopiar, Colina, EmailDeContato],
  styleUrls: ['../pagina.css', './para-empresas.css'],
  templateUrl: './para-empresas.html',
})
export class ParaEmpresas {
  private readonly pilha = viewChild.required<ElementRef<HTMLElement>>('pilha');
  private readonly cartoes = viewChildren<ElementRef<HTMLElement>>('cartao');

  protected readonly fotos = { falando: daRaiz(aleFalando), treinamento: daRaiz(treinamento) };
  protected readonly email = EMAIL_DE_CONTATO;
  protected readonly assunto = encodeURIComponent(MARCA + ' na minha empresa');
  protected readonly recado =
    'Achei uma ideia que serve para nós: Liderança Adulta é exigir com respeito. Sem passar a mão na cabeça e sem grosseria. Tem palestra, treinamento e um diagnóstico grátis para os líderes.';

  /** Com o endereço do site, que só existe no navegador (a página sai pronta do build). */
  protected readonly comLink = () => `${this.recado}\n${location.origin}`;

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      if (lerAparelho().semMovimento) return;
      const pilha = this.pilha().nativeElement;
      const cartoes = this.cartoes().map((c) => c.nativeElement);
      const cobrir = cartoes.map((c) => escritor(c, { sob: '.dentro, .coberto' }));
      const passar = escritor(pilha, { anda: '.passa' });
      let total = 1;
      let alto = 1;
      let passo = 1;
      let topos: number[] = [];
      const medir = () => {
        total = pilha.offsetHeight;
        alto = cartoes[0].offsetHeight;
        passo = alto + parseFloat(getComputedStyle(pilha).rowGap);
        topos = cartoes.map((c) => parseFloat(getComputedStyle(c).top));
      };
      const medidor = new ResizeObserver(medir);
      medidor.observe(pilha);
      const solta = rolagem.acompanhar(pilha, 'preso', (p) => {
        if (!topos.length) return;
        const desceu = p * (total - innerHeight);
        cartoes.forEach((_, i) => {
          if (i === cartoes.length - 1) return;
          // Do instante em que o próximo encosta neste até ficar por cima dele.
          const fim = (i + 1) * passo - topos[i + 1];
          const comeco = fim - alto + topos[i + 1] - topos[i];
          cobrir[i]('sob', entre((desceu - comeco) / (fim - comeco), 0, 1));
        });
        passar('anda', p);
      });
      destruir.onDestroy(() => {
        medidor.disconnect();
        solta();
      });
    });
  }

  protected noWhatsApp(): void {
    window.open('https://wa.me/?text=' + encodeURIComponent(this.comLink()), '_blank', 'noopener');
  }
}
