import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import paredeDoPalco from '../imagens/palco-parede.avif' with { loader: 'file' };
import aleNoPalco from '../imagens/palco-ale.avif' with { loader: 'file' };
import plateiaDaDireita from '../imagens/palco-direita.avif' with { loader: 'file' };
import plateiaDaEsquerda from '../imagens/palco-esquerda.avif' with { loader: 'file' };
import retratoMenor from '../imagens/retrato-menor.avif' with { loader: 'file' };
import relevo from '../imagens/retrato-relevo.avif' with { loader: 'file' };
import retrato from '../imagens/retrato.avif' with { loader: 'file' };
import { daRaiz, lerAparelho, reto, suave } from '../motor/aparelho';
import { Ciclo } from '../motor/ciclo';
import { escritor } from '../motor/escritor';
import { abrirImagem } from '../motor/gl';
import { Rolagem } from '../motor/rolagem';
import { LuzDoRetrato, TelaDoRetrato } from './tela-do-retrato';

/**
 * Quem está por trás. Primeiro a palestra: a câmera sobe por trás da plateia, a luz do palco acende e a frase que abre a
 * palestra vai aparecendo. Depois o retrato: a luz desenha o contorno do Alê, passa pelo rosto, e o nome dele sobe por trás.
 */
@Component({
  selector: 'app-quem-e-o-ale',
  styleUrls: ['../pagina.css', './quem-e-o-ale.css'],
  templateUrl: './quem-e-o-ale.html',
})
export class QuemEOAle {
  private readonly palestra = viewChild.required<ElementRef<HTMLElement>>('palestra');
  private readonly quem = viewChild.required<ElementRef<HTMLElement>>('quem');
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');

  protected readonly palco = {
    parede: daRaiz(paredeDoPalco),
    ale: daRaiz(aleNoPalco),
    direita: daRaiz(plateiaDaDireita),
    esquerda: daRaiz(plateiaDaEsquerda),
  };
  protected readonly retrato = { menor: daRaiz(retratoMenor), maior: daRaiz(retrato) };
  protected readonly frase = [
    '“Hoje a gente vai tirar algumas crianças desta sala.'.split(' '),
    'Calma: nenhuma delas é você.”'.split(' '),
  ];
  /** A luz própria já está no lugar da foto. */
  protected readonly acesa = signal(false);
  private luz: LuzDoRetrato = { contra: 0, frente: 0 };

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const [palestra, quem] = [this.palestra().nativeElement, this.quem().nativeElement];
      if (lerAparelho().semMovimento) {
        palestra.classList.remove('anda');
        quem.classList.remove('anda');
        return;
      }
      const [primeira, segunda] = this.frase.map((f) => f.length + 1);
      // Metade da luz do palco já acende enquanto a cena chega: ninguém passa por uma tela preta.
      const por = escritor(palestra, { chegando: '.escuro' });
      const soltaChegada = rolagem.acompanhar(palestra, 'chegada', (p) =>
        por('chegando', suave(p, 0.3, 1)),
      );
      const soltaPalestra = rolagem.acompanhar(palestra, 'preso', (p) => {
        const { style } = palestra;
        style.setProperty('--sobe', suave(p, 0, 0.6).toFixed(4));
        style.setProperty('--acende', suave(p, 0.14, 0.44).toFixed(3));
        style.setProperty('--dentro-0', (reto(p, 0.03, 0.34) * primeira).toFixed(3));
        style.setProperty('--dentro-1', (reto(p, 0.54, 0.72) * segunda).toFixed(3));
        style.setProperty('--assim', suave(p, 0.78, 0.86).toFixed(3));
      });
      const soltaRetrato = rolagem.acompanhar(quem, 'passagem', (p, vendo) => {
        const frente = suave(p, 0.3, 0.56);
        this.luz = { contra: suave(p, 0.13, 0.32) * (1 - frente * 0.55), frente };
        quem.style.setProperty('--fundo', suave(p, 0.18, 0.44).toFixed(3));
        quem.style.setProperty('--nome', suave(p, 0.22, 0.47).toFixed(4));
        quem.style.setProperty('--texto', suave(p, 0.5, 0.6).toFixed(3));
        quem.style.setProperty('--sai', suave(p, 0.58, 0.74).toFixed(4));
        quem.style.setProperty('--perto', reto(p, 0.1, 0.8).toFixed(4));
        this.vendo = vendo;
        this.ciclo?.ver(vendo);
      });
      const chegando = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          chegando.disconnect();
          void this.acender(quem, destruir);
        },
        { rootMargin: '150% 0px' },
      );
      chegando.observe(quem);
      destruir.onDestroy(() => {
        chegando.disconnect();
        soltaChegada();
        soltaPalestra();
        soltaRetrato();
        this.ciclo?.fechar();
        this.desenho?.fechar();
      });
    });
  }

  private vendo = false;
  private ciclo?: Ciclo;
  private desenho?: TelaDoRetrato;

  /** Troca a foto parada pela que tem luz própria. Sem WebGL, ou se algo não chegar, a foto continua lá. */
  private async acender(quem: HTMLElement, destruir: DestroyRef): Promise<void> {
    const canvas = this.tela().nativeElement;
    try {
      const desenho = new TelaDoRetrato(canvas);
      this.desenho = desenho;
      const grande = canvas.clientWidth * Math.min(devicePixelRatio, 2) > 1000;
      desenho.poe(
        ...(await Promise.all([
          abrirImagem(grande ? this.retrato.maior : this.retrato.menor),
          abrirImagem(daRaiz(relevo)),
        ])),
      );
      await desenho.pronta;
      if (destruir.destroyed) return;
      const medidor = new ResizeObserver(() => desenho.medir());
      medidor.observe(canvas);
      const alvo: [number, number] = [0, 0];
      const olhar: [number, number] = [0, 0];
      let mouse = 0;
      const apontar = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        mouse = 1;
        alvo[0] = (e.clientX / innerWidth) * 2 - 1;
        alvo[1] = (e.clientY / innerHeight) * 2 - 1;
      };
      this.ciclo = new Ciclo((agora) => {
        // Sem mouse, a luz e a câmera balançam devagar, como numa câmera na mão.
        const t = agora / 1000;
        const x = mouse ? alvo[0] : Math.sin(t * 0.55) * 0.6;
        const y = mouse ? alvo[1] : Math.sin(t * 0.41 + 1) * 0.5;
        olhar[0] += (x - olhar[0]) * 0.05;
        olhar[1] += (y - olhar[1]) * 0.05;
        desenho.desenhar(this.luz, olhar);
      });
      const perdeu = (e: Event) => {
        e.preventDefault();
        this.ciclo?.fechar();
        this.ciclo = undefined;
        this.acesa.set(false);
      };
      quem.addEventListener('pointermove', apontar, { passive: true });
      canvas.addEventListener('webglcontextlost', perdeu);
      desenho.medir();
      this.acesa.set(true);
      this.ciclo.ver(this.vendo);
      destruir.onDestroy(() => {
        medidor.disconnect();
        quem.removeEventListener('pointermove', apontar);
        canvas.removeEventListener('webglcontextlost', perdeu);
      });
    } catch {
      this.acesa.set(false);
    }
  }
}
