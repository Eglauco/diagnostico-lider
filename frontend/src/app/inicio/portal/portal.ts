import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import { SISTEMA } from '../../compartilhado/enderecos';
import { DIAGNOSTICO_INDIVIDUAL, PORTAL } from '../../compartilhado/nomes';
import { CONVITE } from '../convite';
import aula from '../imagens/manha-larga.avif' with { loader: 'file' };
import { daRaiz, lerAparelho, reto, suave } from '../motor/aparelho';
import { escritor } from '../motor/escritor';
import { Rolagem } from '../motor/rolagem';
import { Telefone } from '../telefone/telefone';

/** Quanto o telefone vira para cada lado, em graus: um dia para um lado, o seguinte para o outro. */
const VIRADA = 17;

/**
 * O portal contado como ele é usado: uma semana. A pessoa desce a página, e o telefone vira de segunda a sexta, com a tela de
 * cada dia acontecendo na frente dela.
 */
@Component({
  selector: 'app-portal-na-pagina',
  imports: [Telefone],
  templateUrl: './portal.html',
  styleUrls: ['../pagina.css', './portal.css', './telas.css'],
})
export class PortalNaPagina {
  private readonly medidas = viewChild.required<ElementRef<HTMLElement>>('medidas');
  private readonly cena = viewChild.required<ElementRef<HTMLElement>>('cena');
  private readonly giro = viewChild.required<ElementRef<HTMLElement>>('giro');

  protected readonly portal = PORTAL;
  protected readonly entrar = SISTEMA + '/portal-lider';
  protected readonly convite = CONVITE;
  protected readonly embaixo = DIAGNOSTICO_INDIVIDUAL
    ? `É por ele que você entra ${PORTAL.no}. É\u00a0grátis.`
    : CONVITE.embaixo;
  protected readonly aula = daRaiz(aula);
  protected readonly hoje = signal(0);
  protected readonly dias = [
    {
      nome: 'Segunda',
      titulo: 'Assista a uma aula',
      texto: 'Pare quando precisar. Na volta, a aula começa de onde você parou.',
    },
    {
      nome: 'Terça',
      titulo: 'Pergunte ao mentor',
      texto: 'Sua dúvida vai para quem deu a aula. O nome só aparece se você quiser.',
    },
    {
      nome: 'Quarta',
      titulo: 'Troque experiências',
      texto: 'Na comunidade, com todos. Nas mensagens, só com quem você escolher.',
    },
    {
      nome: 'Quinta',
      titulo: 'Cumpra um combinado',
      texto: 'Combine com outro líder, com dia marcado, e conte como foi.',
    },
    {
      nome: 'Sexta',
      titulo: 'Veja a sua semana',
      texto: 'O que você estudou, o que falta e um certificado para cada conteúdo concluído.',
    },
  ];
  protected readonly estudo = [
    { dia: 'S', minutos: 21 },
    { dia: 'T', minutos: 12 },
    { dia: 'Q', minutos: 3 },
    { dia: 'Q', minutos: 24 },
    { dia: 'S', minutos: 20 },
  ];
  protected readonly conteudos = [
    { nome: 'Conversas difíceis', feitas: 6, aulas: 6 },
    { nome: 'Fora do platô', feitas: 2, aulas: 6 },
  ];
  /** As abas do telefone, como as do app (app/src/ui/barra-de-abas.tsx), e os dias em que cada uma está acesa. */
  protected readonly abas = [
    { nome: 'Início', dias: [0, 1], desenho: 'M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z' },
    {
      nome: 'Comunidade',
      dias: [2, 3],
      desenho: 'M4 5h12v9H9.5L6 17v-3H4zM19 9h1.5v8H19v2.6L16 17h-4',
    },
    {
      nome: 'Buscar',
      dias: [],
      desenho: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM20 20l-4.6-4.6',
    },
    { nome: 'Jornada', dias: [4], desenho: 'M4 19c6-.6 8.6-3.4 11-7.4 1.5-2.5 3-4.6 5-5.6' },
  ] as { nome: string; dias: number[]; desenho: string }[];

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      if (lerAparelho().semMovimento) return;
      const medidas = this.medidas().nativeElement;
      const cena = this.cena().nativeElement;
      const giro = this.giro().nativeElement;
      cena.classList.add('anda');
      const por = escritor(cena, {
        chega: '.giro, .sombra',
        vira: '.giro, .sombra',
        lugar: '.telas, .solto, .dia, .conta',
        reflexo: '.reflexo',
        d0: '.andamento i, .s0',
        d1: '.s1',
        d2: '.s2',
        d3: '.subida path, .s3',
        d4: '.barras i, .s4',
      });
      const andamentos = ['d0', 'd1', 'd2', 'd3', 'd4'] as const;
      const soltas = [
        rolagem.acompanhar(medidas, 'passagem', (p) =>
          medidas.style.setProperty('--cresce', suave(p, 0.16, 0.5).toFixed(4)),
        ),
        rolagem.acompanhar(cena, 'chegada', (p) => por('chega', suave(p, 0.25, 1))),
        rolagem.acompanhar(cena, 'preso', (p) => {
          const ultimo = this.dias.length - 1;
          const dia = Math.min(ultimo, Math.floor(p * this.dias.length));
          const dentro = p * this.dias.length - dia;
          // Cada dia para um pouco na tela e só então passa.
          const lugar = dia + (dia < ultimo ? suave(dentro, 0.72, 1) : 0);
          this.hoje.set(Math.round(lugar));
          por('lugar', lugar);
          por('reflexo', lugar * 0.16);
          por('vira', Math.cos(Math.PI * lugar) * VIRADA);
          andamentos.forEach((nome, i) =>
            por(nome, i < dia ? 1 : i > dia ? 0 : reto(dentro, i ? 0 : 0.12, 0.6)),
          );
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
