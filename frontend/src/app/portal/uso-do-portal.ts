import { HttpClient } from '@angular/common/http';
import { DOCUMENT, effect, inject, Service, untracked } from '@angular/core';

import { ContaPortal } from './conta/conta-portal';

export type Aparelho = 'CELULAR' | 'COMPUTADOR';

/** De quanto em quanto tempo assistido o player avisa o servidor (e também ao pausar, terminar e sair). */
const AVISAR_A_CADA = 30;
/**
 * Entre dois sinais do vídeo conta no máximo isto: a aba dormindo ou o vídeo travado não viram tempo
 * assistido (o player manda o sinal umas quatro vezes por segundo enquanto toca).
 */
const MAIOR_INTERVALO = 5;
/** Com o portal aberto e nenhum vídeo tocando, a visita se mantém com no máximo um aviso a cada 5 minutos. */
const PRESENCA_A_CADA = 5 * 60_000;
/** Abaixo deste lado menor (em pixels de tela), uma tela de toque é celular; o tablet conta como computador. */
const LADO_DO_CELULAR = 600;

/** Celular ou computador, pelo jeito da tela: de toque e pequena é celular. */
export function aparelhoDe(janela: Window | null): Aparelho {
  if (!janela) return 'COMPUTADOR';
  const toque = janela.matchMedia?.('(pointer: coarse)').matches ?? false;
  const lado = Math.min(janela.screen?.width ?? Infinity, janela.screen?.height ?? Infinity);
  return toque && lado < LADO_DO_CELULAR ? 'CELULAR' : 'COMPUTADOR';
}

/**
 * O uso do Portal do Líder para o painel acompanhar o desenvolvimento (a aba Desenvolvimento do
 * painel do administrador; nenhuma empresa vê): o tempo realmente assistido, conteúdo a conteúdo e aula a aula (pular para a frente
 * não conta, só o tempo de vídeo tocando), e as visitas ao portal. O player chama {@link assistindo} a cada
 * sinal do vídeo e {@link parou} quando ele para; o portal chama {@link presente} ao abrir e ao mudar de página.
 */
@Service()
export class UsoDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly documento = inject(DOCUMENT);
  private readonly aparelho = aparelhoDe(this.documento.defaultView);
  /** O conteúdo (o endereço do título) e a aula ("a" + id) do tempo juntado. */
  private conteudo: string | null = null;
  private aula: string | null = null;
  /** Segundos assistidos que ainda não foram para o servidor. */
  private juntado = 0;
  private ultimoSinal: number | null = null;
  private ultimoAviso = 0;

  constructor() {
    // Quem entra (ou já estava conectado ao abrir o portal) começa a visita.
    effect(() => {
      if (this.conta.pessoa()) untracked(() => this.presente());
    });
    // A pessoa trocou de aba, de app ou fechou o portal: o tempo juntado vai antes (e chega mesmo com
    // a página fechando).
    this.documento.addEventListener('visibilitychange', () => {
      if (this.documento.visibilityState === 'hidden') this.enviar(true);
    });
  }

  /** O vídeo da aula andou (com ele tocando): soma o tempo de verdade desde o sinal anterior. */
  assistindo(conteudo: string, aula: string): void {
    const agora = performance.now();
    if (conteudo !== this.conteudo || aula !== this.aula) {
      this.enviar();
      this.conteudo = conteudo;
      this.aula = aula;
      this.ultimoSinal = null;
    }
    if (this.ultimoSinal !== null) {
      this.juntado += Math.min(MAIOR_INTERVALO, Math.max(0, (agora - this.ultimoSinal) / 1000));
    }
    this.ultimoSinal = agora;
    if (this.juntado >= AVISAR_A_CADA) this.enviar();
  }

  /** O vídeo parou de tocar (pausou, carregando, terminou, trocou de aula, saiu do player). */
  parou(): void {
    this.ultimoSinal = null;
    this.enviar();
  }

  /** O vídeo está carregando: o tempo parado não conta, mas ainda não há o que mandar. */
  esperando(): void {
    this.ultimoSinal = null;
  }

  /** A pessoa está no portal (abriu ou mudou de página): mantém a visita aberta. */
  presente(): void {
    if (Date.now() - this.ultimoAviso < PRESENCA_A_CADA) return;
    this.mandar(null, null, 0, false);
  }

  private enviar(saindo = false): void {
    const segundos = Math.floor(this.juntado);
    if (!this.conteudo || segundos < 1) return;
    this.juntado -= segundos;
    this.mandar(this.conteudo, this.aula, segundos, saindo);
  }

  private mandar(conteudo: string | null, aula: string | null, segundos: number, saindo: boolean): void {
    if (!this.conta.pessoa()) return;
    this.ultimoAviso = Date.now();
    this.http
      .post('/api/portal/uso', { conteudo, aula, segundos, aparelho: this.aparelho }, { keepalive: saindo })
      .subscribe({ error: () => undefined });
  }
}
