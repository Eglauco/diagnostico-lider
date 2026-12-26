import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import cestaBaixa from '../imagens/cesta-baixa.avif' with { loader: 'file' };
import cestaFilme from '../imagens/cesta-desce.filme' with { loader: 'file' };
import cestaFoto from '../imagens/cesta-desce.avif' with { loader: 'file' };
import paoDeBaixo from '../imagens/pao-de-baixo.avif' with { loader: 'file' };
import paoDeCima from '../imagens/pao-de-cima.avif' with { loader: 'file' };
import capaEmPeAv1 from '../imagens/resgate-em-pe.av1.mp4' with { loader: 'file' };
import resgateEmPe from '../imagens/resgate-em-pe.avif' with { loader: 'file' };
import capaEmPeH264 from '../imagens/resgate-em-pe.h264.mp4' with { loader: 'file' };
import capaLargaAv1 from '../imagens/resgate-largo.av1.mp4' with { loader: 'file' };
import resgateLargo from '../imagens/resgate-largo.avif' with { loader: 'file' };
import capaLargaH264 from '../imagens/resgate-largo.h264.mp4' with { loader: 'file' };
import { daRaiz, lerAparelho, reto, suave } from '../motor/aparelho';
import { CenaDeFilme } from '../motor/cena-de-filme';
import { Rolagem, Trecho } from '../motor/rolagem';
import { VideoDeFundo, VideoDeFundoDirective } from '../motor/video-de-fundo';

/** As cem janelas, na ordem em que acendem: espalhadas, como num prédio de verdade (e sempre as mesmas, no build e aqui). */
const JANELAS = Array.from({ length: 100 }, (_, i) => (i * 37 + 11) % 100);

/**
 * As três cenas em que poupar parece cuidado, cada uma presa na tela enquanto a pessoa desce: o sanduíche que esmaga a
 * verdade, a meta que escorrega pelo poste e a capa do herói às 22:47. As mesmas três voltam na mesa da manhã, do jeito adulto.
 */
@Component({
  selector: 'app-cuidados',
  imports: [VideoDeFundoDirective],
  templateUrl: './cuidados.html',
  styleUrls: ['../pagina.css', './cuidados.css'],
})
export class Cuidados {
  private readonly frase = viewChild.required<ElementRef<HTMLElement>>('frase');
  private readonly pao = viewChild.required<ElementRef<HTMLElement>>('pao');
  private readonly meta = viewChild.required<ElementRef<HTMLElement>>('meta');
  private readonly telaDaCesta = viewChild.required<ElementRef<HTMLCanvasElement>>('telaDaCesta');
  private readonly resgate = viewChild.required<ElementRef<HTMLElement>>('resgate');
  private readonly pesquisa = viewChild.required<ElementRef<HTMLElement>>('pesquisa');

  protected readonly dito =
    'Ninguém faz por mal: a gente aprendeu que cuidar é proteger. Só que o time aprende outra coisa.'.split(
      ' ',
    );
  protected readonly fatias = { cima: daRaiz(paoDeCima), baixo: daRaiz(paoDeBaixo) };
  /** Parada, a cena mostra o fim dela: a cesta embaixo e o 80. Com movimento, ela começa no alto. */
  protected readonly cesta = signal(daRaiz(cestaBaixa));
  protected readonly metas = [100, 90, 80];
  protected readonly noite = { deitada: daRaiz(resgateLargo), emPe: daRaiz(resgateEmPe) };
  protected readonly capa: VideoDeFundo = {
    deitado: { av1: capaLargaAv1, h264: capaLargaH264 },
    emPe: { av1: capaEmPeAv1, h264: capaEmPeH264 },
  };
  protected readonly janelas = JANELAS;
  protected readonly dados = [
    { numero: 62, texto: 'dos gestores se sentem na obrigação de proteger a equipe.' },
    {
      numero: 39,
      texto: 'dos profissionais dizem que o gestor dá um retorno claro para eles se desenvolverem.',
    },
  ];
  /** As janelas começam a acender quando a pesquisa aparece. */
  protected readonly acesas = signal(false);

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const apareceu = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          this.acesas.set(true);
          apareceu.disconnect();
        },
        { threshold: 0.35 },
      );
      apareceu.observe(this.pesquisa().nativeElement);
      destruir.onDestroy(() => apareceu.disconnect());
      if (lerAparelho().semMovimento) return;
      this.cesta.set(daRaiz(cestaFoto));

      const cena = (
        el: HTMLElement,
        trecho: Trecho,
        conta: (p: number) => Record<string, number>,
      ) => {
        el.classList.add('anda');
        destruir.onDestroy(
          rolagem.acompanhar(el, trecho, (p) => {
            for (const [nome, valor] of Object.entries(conta(p))) {
              el.style.setProperty(`--${nome}`, valor.toFixed(4));
            }
          }),
        );
      };
      cena(this.frase().nativeElement, 'passagem', (p) => ({ a: reto(p, 0.24, 0.62) }));
      cena(this.pao().nativeElement, 'preso', (p) => ({
        recheio: suave(p, 0.02, 0.14),
        baixo: suave(p, 0.12, 0.3),
        fecha: suave(p, 0.46, 0.68),
        aperta: Math.sin(reto(p, 0.67, 0.78) * Math.PI),
        moral: suave(p, 0.76, 0.86),
      }));
      const filme = new CenaDeFilme(
        this.telaDaCesta().nativeElement,
        { deitado: cestaFilme, emPe: cestaFilme },
        [0.5, 1],
      );
      destruir.onDestroy(() => filme.fechar());
      cena(this.meta().nativeElement, 'preso', (p) => {
        const desce = reto(p, 0.12, 0.72);
        filme.ir(desce);
        return { desce, fala: suave(p, 0.42, 0.52), moral: suave(p, 0.76, 0.86) };
      });
      cena(this.resgate().nativeElement, 'preso', (p) => ({
        perto: p,
        m1: suave(p, 0.08, 0.14),
        m2: suave(p, 0.24, 0.3),
        m3: suave(p, 0.4, 0.46),
        m4: suave(p, 0.54, 0.6),
        moral: suave(p, 0.74, 0.84),
      }));
    });
  }
}
