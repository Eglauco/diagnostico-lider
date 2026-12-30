import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import { geometriaCurva, posicaoNaCurva } from '../../compartilhado/curva-carreira';
import { SISTEMA } from '../../compartilhado/enderecos';
import { DIAGNOSTICO, PORTAL } from '../../compartilhado/nomes';
import cadeira from '../imagens/cadeira-em-pe.avif' with { loader: 'file' };
import sala from '../imagens/portas-largo.avif' with { loader: 'file' };
import mesa from '../imagens/mesa-em-pe.avif' with { loader: 'file' };
import manha from '../imagens/manha-em-pe.avif' with { loader: 'file' };
import { daRaiz, lerAparelho, reto, suave } from '../motor/aparelho';
import { ApareceEm } from '../motor/aparece-em';
import { escritor } from '../motor/escritor';
import { Rolagem } from '../motor/rolagem';
import { Telefone } from '../telefone/telefone';

/**
 * Os três passos até o portal, no telefone: a pergunta (a primeira do diagnóstico), o resultado de exemplo, com o PDF saindo
 * de trás do aparelho, e a entrada no portal, quando a câmera passa para dentro da tela. Só existe com o diagnóstico individual
 * ligado (compartilhado/nomes.ts).
 */
@Component({
  selector: 'app-passos-do-diagnostico',
  imports: [ApareceEm, Telefone],
  templateUrl: './passos.html',
  styleUrls: ['../pagina.css', './passos.css'],
})
export class PassosDoDiagnostico {
  private readonly cena = viewChild.required<ElementRef<HTMLElement>>('cena');
  private readonly giro = viewChild.required<ElementRef<HTMLElement>>('giro');

  protected readonly diagnostico = SISTEMA + DIAGNOSTICO;
  protected readonly agora = signal(0);
  protected readonly fotos = {
    cadeira: daRaiz(cadeira),
    sala: daRaiz(sala),
    mesa: daRaiz(mesa),
    manha: daRaiz(manha),
  };
  /** Em "e-mail", um sinal invisível depois do hífen não deixa a palavra quebrar de linha. */
  protected readonly passos = [
    {
      nome: 'Responda 3 perguntas',
      texto: 'Leva uns 2 minutos. A gente pede o seu nome, o seu e-\u2060mail e o seu WhatsApp.',
    },
    {
      nome: 'Veja o resultado na hora',
      texto:
        'Ele aparece na tela e vai em PDF para o seu e-\u2060mail. Se a carreira travou, ele diz.',
    },
    {
      nome: `Entre ${PORTAL.no}`,
      texto:
        'Crie a sua senha e comece a primeira semana. É\u00a0grátis, e a gente não pede cartão.',
    },
  ];
  /** A primeira pergunta do diagnóstico, como ela é. */
  protected readonly opcoes = [
    'Tenho um plano claro, com metas e prazos.',
    'Sei aonde quero chegar, mas não sei como.',
    'Tenho algumas ideias, nada concreto.',
    'Sinceramente, não sei para onde estou indo.',
  ];
  protected readonly dimensoes = [
    { nome: 'Direção', nota: 48 },
    { nome: 'Desenvolvimento', nota: 41 },
    { nome: 'Visibilidade', nota: 67 },
  ];
  protected readonly g = geometriaCurva(360, 210);
  protected readonly voce = this.g.ponto(posicaoNaCurva(52));

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const cena = this.cena().nativeElement;
      const giro = this.giro().nativeElement;
      if (lerAparelho().semMovimento) {
        cena.classList.remove('anda');
        return;
      }
      const por = escritor(cena, {
        chega: '.giro, .luz',
        lugar: '.giro, .luz, .algarismo, .conta, .telas',
        reflexo: '.reflexo',
        conta: '.marcadores i',
        marca: '.marcada, .marcada span',
        risca: '.quadro .linha, .voce',
        folha: '.giro, .folha',
        voa: '.giro, .folha',
        entra: '.giro, .marcadores, .conta, .convite, .mergulho, .escurece',
      });
      const soltas = [
        rolagem.acompanhar(cena, 'chegada', (p) => por('chega', suave(p, 0.2, 1))),
        rolagem.acompanhar(cena, 'preso', (p) => {
          const lugar = suave(p, 0.24, 0.35) + suave(p, 0.6, 0.71);
          this.agora.set(Math.round(lugar));
          por('lugar', lugar);
          por('reflexo', lugar * 0.3);
          por('conta', reto(p, 0.02, 0.29) + reto(p, 0.29, 0.66) + reto(p, 0.66, 0.86));
          por('marca', suave(p, 0.1, 0.16));
          por('risca', suave(p, 0.32, 0.48));
          por('folha', suave(p, 0.38, 0.53));
          por('voa', suave(p, 0.58, 0.72));
          por('entra', suave(p, 0.85, 1));
        }),
      ];
      // No computador, o telefone acompanha o mouse.
      const olhar = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        giro.style.setProperty('--mouse-x', (e.clientX / innerWidth - 0.5).toFixed(3));
        giro.style.setProperty('--mouse-y', (e.clientY / innerHeight - 0.5).toFixed(3));
      };
      cena.addEventListener('pointermove', olhar, { passive: true });
      destruir.onDestroy(() => {
        soltas.forEach((solta) => solta());
        cena.removeEventListener('pointermove', olhar);
      });
    });
  }
}
