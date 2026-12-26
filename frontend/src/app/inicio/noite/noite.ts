import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

import { SISTEMA } from '../../compartilhado/enderecos';
import { AoSair } from '../ao-sair';
import funduraEmPe from '../imagens/fundura-em-pe.webp' with { loader: 'file' };
import funduraLarga from '../imagens/fundura-larga.webp' with { loader: 'file' };
import emPe1080 from '../imagens/noite-em-pe-1080.avif' with { loader: 'file' };
import emPe720 from '../imagens/noite-em-pe-720.avif' with { loader: 'file' };
import emPeAntiga from '../imagens/noite-em-pe.webp' with { loader: 'file' };
import larga1280 from '../imagens/noite-larga-1280.avif' with { loader: 'file' };
import larga1920 from '../imagens/noite-larga-1920.avif' with { loader: 'file' };
import larga2560 from '../imagens/noite-larga-2560.avif' with { loader: 'file' };
import largaAntiga from '../imagens/noite-larga.webp' with { loader: 'file' };
import olhoEmPe from '../imagens/olho-em-pe.avif' with { loader: 'file' };
import olhoLargo from '../imagens/olho-largo.avif' with { loader: 'file' };
import viagemEmPe from '../imagens/viagem-em-pe.filme' with { loader: 'file' };
import viagemLarga from '../imagens/viagem-larga.filme' with { loader: 'file' };
import { daRaiz, lerAparelho, reto, suave } from '../motor/aparelho';
import { ApareceEm } from '../motor/aparece-em';
import { Rolagem } from '../motor/rolagem';
import { ATE_ONDE_HA_TITULO, Projetor } from './projetor';

/** Uma frase que se acende palavra por palavra enquanto a câmera anda: de quando a quando ela entra e sai. */
interface Fala {
  palavras: string[];
  entra: [number, number];
  sai: [number, number];
}

/**
 * A abertura: 22h47 numa sala de reunião, e na cadeira do presidente há um urso de pelúcia. A pessoa rola a página, a câmera
 * atravessa a mesa, entra pelo olho do urso (que reflete a mesma sala) e a luz se apaga.
 */
@Component({
  selector: 'app-noite',
  imports: [AoSair, ApareceEm],
  templateUrl: './noite.html',
  styleUrl: './noite.css',
})
export class Noite {
  /** O botão saiu da tela (true) ou voltou (false): o cabeçalho leva um igual. */
  readonly botaoFora = output<boolean>();

  protected readonly diagnostico = SISTEMA + '/diagnostico';
  protected readonly pronta = signal(false);
  protected readonly fotos = {
    larga: `${daRaiz(larga1280)} 1280w, ${daRaiz(larga1920)} 1920w, ${daRaiz(larga2560)} 2560w`,
    largaAntiga: daRaiz(largaAntiga),
    emPe: `${daRaiz(emPe720)} 720w, ${daRaiz(emPe1080)} 1080w`,
    emPeAntiga: daRaiz(emPeAntiga),
  };
  protected readonly falas: Fala[] = [
    {
      palavras: 'As empresas estão infantilizando as pessoas'.split(' '),
      entra: [0.11, 0.23],
      sai: [0.3, 0.35],
    },
    { palavras: 'e chamando isso de cuidado.'.split(' '), entra: [0.43, 0.53], sai: [0.62, 0.67] },
    { palavras: 'Poupar pessoas é desistir delas.'.split(' '), entra: [0.905, 0.97], sai: [2, 3] },
  ];

  private readonly cena = viewChild.required<ElementRef<HTMLElement>>('cena');
  private readonly preso = viewChild.required<ElementRef<HTMLElement>>('preso');
  private readonly foto = viewChild.required<ElementRef<HTMLImageElement>>('foto');
  private readonly fundo = viewChild.required<ElementRef<HTMLCanvasElement>>('fundo');
  private readonly frente = viewChild.required<ElementRef<HTMLCanvasElement>>('frente');
  private readonly textos = viewChildren<ElementRef<HTMLElement>>('fala');
  private projetor?: Projetor;

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      if (lerAparelho().semMovimento) return;
      const solta = rolagem.acompanhar(this.cena().nativeElement, 'preso', (p, vendo) => {
        this.mover(p);
        this.projetor?.andar(p, vendo);
      });
      // Girar o tablet troca a foto, o filme e as medidas.
      const emPe = matchMedia('(orientation: portrait)');
      const projetar = () => this.projetar(emPe.matches);
      projetar();
      emPe.addEventListener('change', projetar);
      // O navegador tomou o WebGL de volta (falta de memória): fica a foto.
      const telas = [this.fundo().nativeElement, this.frente().nativeElement];
      const perdeu = () => {
        this.projetor?.fechar(false);
        this.projetor = undefined;
        this.pronta.set(false);
      };
      telas.forEach((tela) => tela.addEventListener('webglcontextlost', perdeu));
      destruir.onDestroy(() => {
        solta();
        telas.forEach((tela) => tela.removeEventListener('webglcontextlost', perdeu));
        emPe.removeEventListener('change', projetar);
        this.projetor?.fechar(true);
      });
    });
  }

  private projetar(emPe: boolean): void {
    this.projetor?.fechar(false);
    this.pronta.set(false);
    try {
      this.projetor = new Projetor(
        this.preso().nativeElement,
        { fundo: this.fundo().nativeElement, frente: this.frente().nativeElement },
        this.foto().nativeElement,
        emPe,
        emPe
          ? { fundura: funduraEmPe, olho: olhoEmPe, filme: viagemEmPe }
          : { fundura: funduraLarga, olho: olhoLargo, filme: viagemLarga },
        () => this.pronta.set(true),
      );
    } catch {
      // Sem WebGL: fica a foto, e as frases passam por cima dela.
      this.projetor = undefined;
    }
  }

  /** O que anda junto com a rolagem fora da tela de WebGL: o título, o convite e as frases. */
  private mover(p: number): void {
    const palco = this.preso().nativeElement;
    palco.style.setProperty('--abre', reto(p, 0.003, 0.08).toFixed(4));
    palco.style.setProperty('--convite', (1 - suave(p, 0.006, 0.045)).toFixed(4));
    palco.classList.toggle('longe', p >= ATE_ONDE_HA_TITULO);
    // Uma sombra atrás de cada frase, do lado em que ela está.
    palco.style.setProperty(
      '--sombra',
      Math.max(
        ...this.falas.map(
          (f) => suave(p, f.entra[0] - 0.02, f.entra[1]) * (1 - suave(p, ...f.sai)),
        ),
      ).toFixed(3),
    );
    palco.classList.toggle('lado-direito', p > 0.38);
    this.textos().forEach((el, i) => {
      const { palavras, entra, sai } = this.falas[i];
      const dentro = reto(p, entra[0], entra[1]) * (palavras.length + 1);
      const fora = suave(p, sai[0], sai[1]);
      const { style } = el.nativeElement;
      style.setProperty('--dentro', dentro.toFixed(3));
      style.opacity = (1 - fora).toFixed(3);
      style.translate = `0 ${(-fora * 40).toFixed(1)}px`;
    });
  }
}
