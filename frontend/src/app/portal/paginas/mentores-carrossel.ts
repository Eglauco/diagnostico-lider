import { NgOptimizedImage } from '@angular/common';
import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { semMovimento } from '../../compartilhado/util';
import { PortalCartao } from '../cartao/portal-cartao';
import { iniciais, Mentor, primeiroNome, rotaDoMentor, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { MentorMidia } from '../mentor-midia/mentor-midia';
import { Sobreposicoes } from '../sobreposicoes';

/** Quanto cada mentor fica no topo: o anel em volta do rosto dele enche nesse tempo. */
const TEMPO = 7000;
/** A troca de um mentor para o outro: o novo desliza por cima, e o que sai anda um pouco e escurece. */
const TROCA = 760;
/** Onde a última visita começou: cada visita começa no mentor seguinte. */
const CHAVE_INICIO = 'pl-mentores-inicio';
/** Quem estava no topo: o voltar do navegador reabre nele. */
const CHAVE_ATUAL = 'pl-mentores-atual';

interface Destaque {
  m: Mentor;
  primeiro: string;
  letras: string;
  contagem: string;
  /** Até 3 conteúdos dele, os mais vistos antes (no computador, entre o nome e o botão, quando cabem). */
  minis: Titulo[];
}

interface Arrasto {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  dx: number;
  /** Passou do limite e foi para o lado: o dedo leva o banner. */
  ativo: boolean;
  /** 1: puxando o próximo (da direita); -1: o anterior. */
  dir: 0 | 1 | -1;
  vizinho: HTMLElement | null;
}

/**
 * O carrossel do topo da tela Mentores: todos os mentores, na ordem do painel, um por vez num banner
 * grande (a capa, a capa montada com a foto ou as iniciais), com o nome, a especialidade, a frase, até
 * 3 conteúdos dele e o "Conhecer mais", que abre a página do mentor. Embaixo, os rostos escolhem o mentor
 * e mostram o tempo (o anel verde enche e o próximo entra).
 *
 * Para de trocar quando alguém está olhando de perto: mouse em cima, foco do teclado, dedo no banner,
 * janela de detalhes ou prévia aberta, aba escondida ou o banner fora da tela. O botão de pausa para
 * de vez; com "menos movimento" no aparelho, já começa parado e sem zoom. No celular, o dedo arrasta.
 */
@Component({
  selector: 'app-mentores-carrossel',
  imports: [NgOptimizedImage, RouterLink, Icone, FocoDaFoto, MentorMidia, PortalCartao],
  templateUrl: './mentores-carrossel.html',
  styleUrls: [
    '../portal-base.css',
    './mentores-carrossel.css',
    './mentores-carrossel-texto.css',
    './mentores-carrossel-conteudos.css',
    './mentores-carrossel-rostos.css',
  ],
  host: { '[style.--tempo]': 'tempo' },
})
export class MentoresCarrossel {
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly router = inject(Router);
  private readonly sobreposicoes = inject(Sobreposicoes);
  private readonly palco = viewChild.required<ElementRef<HTMLElement>>('palco');
  private readonly rostos = viewChild<ElementRef<HTMLElement>>('rostos');

  protected readonly tempo = `${TEMPO}ms`;
  protected readonly rota = rotaDoMentor;

  protected readonly destaques = computed<Destaque[]>(() =>
    this.catalogo.mentores().map((m) => {
      const conteudos = this.catalogo.conteudosDoMentor(m);
      return {
        m,
        primeiro: primeiroNome(m.nome),
        letras: iniciais(m.nome),
        contagem: conteudos.length === 1 ? '1 conteúdo' : `${conteudos.length} conteúdos`,
        minis: conteudos.slice(0, 3),
      };
    }),
  );
  protected readonly total = computed(() => this.destaques().length);

  /**
   * Por onde esta visita começa (a imagem dele carrega primeiro). O carrossel nasce na primeira
   * renderização da página, quando a navegação que a abriu já terminou: daí a última que deu certo.
   */
  protected readonly inicio = escolherInicio(
    this.destaques().map((d) => d.m.id),
    (this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation())?.trigger === 'popstate',
  );
  protected readonly atual = signal(this.inicio);
  /** Os já mostrados continuam montados; os vizinhos do atual já ficam prontos para o arrasto. */
  private readonly visitados = signal(new Set([this.inicio]));
  protected readonly montados = computed(() => {
    const n = this.total();
    const i = this.atual();
    return new Set([...this.visitados(), i, (i + 1) % n, (i - 1 + n) % n]);
  });

  /** O botão de pausa. Com "menos movimento" no aparelho, já começa parado. */
  protected readonly pausadoPelaPessoa = signal(semMovimento());
  private readonly mouseDentro = signal(false);
  private readonly tecladoDentro = signal(false);
  private readonly dedo = signal(false);
  private readonly naTela = signal(true);
  private readonly abaVisivel = signal(!document.hidden);
  protected readonly rodando = computed(
    () =>
      this.total() > 1 &&
      !this.pausadoPelaPessoa() &&
      !this.mouseDentro() &&
      !this.tecladoDentro() &&
      !this.dedo() &&
      this.naTela() &&
      this.abaVisivel() &&
      !this.sobreposicoes.janelaAberta() &&
      !this.sobreposicoes.previa(),
  );

  /** A troca em andamento: `fim` termina na hora (outra troca ou um arrasto começou). */
  private troca: { fim: () => void } | null = null;
  private arrasto: Arrasto | null = null;
  private cliqueBloqueado = false;

  constructor() {
    effect(() => {
      const d = this.destaques()[this.atual()];
      if (d) guardarNaSessao(CHAVE_ATUAL, d.m.id);
    });
    // O catálogo foi lido de novo e a lista encolheu: volta para o primeiro.
    effect(() => {
      if (untracked(this.atual) >= this.total()) this.atual.set(0);
    });
    // No celular os rostos rolam de lado: o da vez fica à vista.
    effect(() => {
      const i = this.atual();
      untracked(() => this.mostrarRosto(i));
    });

    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const palco = this.palco().nativeElement;
      this.mostrarRosto(this.atual(), false);
      const observador = new IntersectionObserver(([e]) => this.naTela.set(e.intersectionRatio >= 0.35), {
        threshold: [0, 0.35, 1],
      });
      observador.observe(palco);
      const aba = () => this.abaVisivel.set(!document.hidden);
      // O arrasto fica fora do Angular: a cada quadro só mexe no estilo dos dois banners.
      const apertar = (e: PointerEvent) => this.apertar(e);
      const mover = (e: PointerEvent) => this.mover(e);
      const soltar = (e: PointerEvent) => this.soltar(e);
      // Depois de arrastar, o clique que o navegador manda no fim não abre nada.
      const clique = (e: MouseEvent) => {
        if (!this.cliqueBloqueado) return;
        e.preventDefault();
        e.stopPropagation();
      };
      document.addEventListener('visibilitychange', aba);
      palco.addEventListener('pointerdown', apertar);
      palco.addEventListener('pointermove', mover);
      palco.addEventListener('pointerup', soltar);
      palco.addEventListener('pointercancel', soltar);
      palco.addEventListener('click', clique, true);
      destruir.onDestroy(() => {
        observador.disconnect();
        document.removeEventListener('visibilitychange', aba);
        palco.removeEventListener('pointerdown', apertar);
        palco.removeEventListener('pointermove', mover);
        palco.removeEventListener('pointerup', soltar);
        palco.removeEventListener('pointercancel', soltar);
        palco.removeEventListener('click', clique, true);
        this.troca?.fim();
      });
    });
  }

  protected proximo(): void {
    this.ir(this.atual() + 1, 1);
  }

  protected anterior(): void {
    this.ir(this.atual() - 1, -1);
  }

  /** Um rosto: o mentor dele entra pelo lado em que ele está na fila. */
  protected escolher(i: number): void {
    this.ir(i, i > this.atual() ? 1 : -1);
  }

  /** O mouse ou o foco num rosto já monta o banner dele: a troca não espera a imagem. */
  protected preparar(i: number): void {
    if (!this.visitados().has(i)) this.visitados.update((s) => new Set(s).add(i));
  }

  /** O anel encheu: o próximo entra. */
  protected tempoAcabou(e: AnimationEvent): void {
    if (e.animationName.endsWith('pl-tempo') && this.rodando()) this.proximo();
  }

  protected alternarPausa(): void {
    const pausar = !this.pausadoPelaPessoa();
    this.pausadoPelaPessoa.set(pausar);
    // Quem pediu para voltar a passar quer ver passando, mesmo com o mouse ou o foco aqui.
    if (!pausar) {
      this.mouseDentro.set(false);
      this.tecladoDentro.set(false);
    }
  }

  protected entrouMouse(): void {
    this.mouseDentro.set(true);
  }

  protected saiuMouse(): void {
    this.mouseDentro.set(false);
  }

  /** O foco do teclado entrou: para de trocar até ele sair (quem usa leitor de tela não perde o texto). */
  protected focou(e: FocusEvent): void {
    const secao = e.currentTarget as HTMLElement;
    const deFora = !(e.relatedTarget instanceof Node && secao.contains(e.relatedTarget));
    if (deFora && (e.target as HTMLElement).matches(':focus-visible')) this.tecladoDentro.set(true);
  }

  protected desfocou(e: FocusEvent): void {
    const secao = e.currentTarget as HTMLElement;
    if (!(e.relatedTarget instanceof Node && secao.contains(e.relatedTarget))) this.tecladoDentro.set(false);
  }

  /** Setas, Home e End na fila de rostos (como abas: uma parada só no Tab). */
  protected teclaNosRostos(e: KeyboardEvent): void {
    const n = this.total();
    const i = this.atual();
    const destinos: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 };
    const destino: number | undefined = destinos[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    const alvo = ((destino % n) + n) % n;
    this.ir(alvo, e.key === 'ArrowLeft' || (e.key === 'Home' && alvo < i) ? -1 : 1);
    (this.rostos()?.nativeElement.children[alvo] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }

  /** Um toque ou clique no banner, fora dos botões e dos conteúdos, abre a página do mentor. */
  protected abrir(m: Mentor, e: MouseEvent): void {
    if ((e.target as Element).closest('a, button')) return;
    void this.router.navigate(rotaDoMentor(m));
  }

  /** Vai para o mentor `destino`; dir 1: o novo entra pela direita; -1, pela esquerda. */
  private ir(destino: number, dir: 1 | -1): void {
    const n = this.total();
    if (n < 2) return;
    const alvo = ((destino % n) + n) % n;
    const de = this.atual();
    if (alvo === de) return;
    this.troca?.fim();
    this.preparar(alvo);
    if (semMovimento()) {
      this.atual.set(alvo);
      return;
    }
    const banners = this.banners();
    posicionar(banners[alvo], `${dir * 100}%`, 0);
    banners[alvo].classList.add('pl-em-cena');
    this.animar(banners[de], banners[alvo], dir, alvo, TROCA);
  }

  /** O que entra desliza até o lugar, por cima; o que sai anda um terço e escurece. */
  private animar(sai: HTMLElement, entra: HTMLElement, dir: 1 | -1, alvo: number, duracao: number): void {
    sai.classList.add('pl-saindo');
    void entra.offsetWidth; // o ponto de partida vale antes de a animação começar
    posicionar(entra, '0px', duracao);
    posicionar(sai, `${dir * -30}%`, duracao, 0.6);
    this.atual.set(alvo);
    let espera: ReturnType<typeof setTimeout> | undefined;
    const terminou = (e: TransitionEvent) => {
      if (e.target === entra && e.propertyName === 'transform') fim();
    };
    const fim = () => {
      clearTimeout(espera);
      entra.removeEventListener('transitionend', terminou);
      limpar(entra);
      limpar(sai);
      entra.classList.remove('pl-em-cena');
      sai.classList.remove('pl-saindo');
      this.troca = null;
    };
    entra.addEventListener('transitionend', terminou);
    espera = setTimeout(fim, duracao + 150);
    this.troca = { fim };
  }

  private apertar(e: PointerEvent): void {
    // O mouse não arrasta (tem os rostos e as setas); o dedo e a caneta, sim.
    if (e.pointerType === 'mouse' || !e.isPrimary || this.total() < 2) return;
    this.dedo.set(true);
    this.troca?.fim();
    this.arrasto = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, dx: 0, ativo: false, dir: 0, vizinho: null };
  }

  private mover(e: PointerEvent): void {
    const a = this.arrasto;
    if (!a || e.pointerId !== a.id) return;
    const dx = e.clientX - a.x0;
    if (!a.ativo) {
      const dy = e.clientY - a.y0;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        // Na vertical: é a página rolando (o navegador cuida).
        this.arrasto = null;
        this.dedo.set(false);
        return;
      }
      a.ativo = true;
      this.palco().nativeElement.setPointerCapture(e.pointerId);
    }
    a.dx = dx;
    const banners = this.banners();
    const n = this.total();
    const dir: 1 | -1 = dx < 0 ? 1 : -1;
    if (dir !== a.dir) {
      if (a.vizinho) {
        limpar(a.vizinho);
        a.vizinho.classList.remove('pl-em-cena');
      }
      a.vizinho = banners[(this.atual() + dir + n) % n];
      a.vizinho.classList.add('pl-em-cena');
      a.dir = dir;
    }
    const largura = this.palco().nativeElement.clientWidth || 1;
    posicionar(banners[this.atual()], `${dx * 0.3}px`, 0, Math.min(Math.abs(dx) / largura, 1) * 0.6);
    if (a.vizinho) posicionar(a.vizinho, `calc(${dir * 100}% + ${dx}px)`, 0);
  }

  private soltar(e: PointerEvent): void {
    const a = this.arrasto;
    if (!a || e.pointerId !== a.id) return;
    this.arrasto = null;
    this.dedo.set(false);
    const vizinho = a.vizinho;
    if (!a.ativo || !vizinho || !a.dir) return;
    // O clique que chega depois do arrasto não abre o mentor nem o botão em que o dedo parou.
    this.cliqueBloqueado = true;
    setTimeout(() => (this.cliqueBloqueado = false));
    const largura = this.palco().nativeElement.clientWidth || 1;
    const rapido = Math.abs(a.dx) / Math.max(1, e.timeStamp - a.t0) > 0.5;
    const atual = this.banners()[this.atual()];
    if (e.type !== 'pointercancel' && (Math.abs(a.dx) > largura * 0.18 || rapido)) {
      const n = this.total();
      const alvo = (this.atual() + a.dir + n) % n;
      const falta = 1 - Math.min(Math.abs(a.dx) / largura, 1);
      this.preparar(alvo);
      this.animar(atual, vizinho, a.dir, alvo, Math.max(280, Math.round(TROCA * falta)));
      return;
    }
    // Arrastou pouco: os dois voltam para o lugar.
    posicionar(atual, '0px', 320);
    posicionar(vizinho, `${a.dir * 100}%`, 320);
    const fim = () => {
      clearTimeout(espera);
      limpar(atual);
      limpar(vizinho);
      vizinho.classList.remove('pl-em-cena');
      this.troca = null;
    };
    const espera = setTimeout(fim, 340);
    this.troca = { fim };
  }

  private banners(): HTMLElement[] {
    return Array.from(this.palco().nativeElement.children) as HTMLElement[];
  }

  /** Centraliza o rosto da vez na fila, quando ela rola (no celular). Nunca rola a página. */
  private mostrarRosto(i: number, suave = true): void {
    const lista = this.rostos()?.nativeElement;
    const rosto = lista?.children[i] as HTMLElement | undefined;
    if (!lista || !rosto || lista.scrollWidth <= lista.clientWidth) return;
    const esquerda = rosto.offsetLeft - (lista.clientWidth - rosto.offsetWidth) / 2;
    lista.scrollTo({ left: esquerda, behavior: suave && !semMovimento() ? 'smooth' : 'auto' });
  }
}

/** Põe o banner em x (com a sombra que escurece o que sai), animando em `duracao` ms (0: na hora). */
function posicionar(banner: HTMLElement, x: string, duracao: number, sombra = 0): void {
  banner.style.setProperty('--dur', `${duracao}ms`);
  banner.style.setProperty('--sombra', String(sombra));
  banner.style.transition = duracao ? `transform ${duracao}ms var(--pl-curva)` : 'none';
  banner.style.transform = `translate3d(${x}, 0, 0)`;
}

function limpar(banner: HTMLElement): void {
  for (const propriedade of ['transition', 'transform', '--dur', '--sombra']) banner.style.removeProperty(propriedade);
}

/**
 * O mentor por onde a visita começa: no voltar do navegador, o que estava no topo; senão, o seguinte
 * ao da visita anterior (todos ganham a primeira posição de vez em quando). Na primeira visita, o
 * primeiro da ordem do painel.
 */
function escolherInicio(ids: string[], voltando: boolean): number {
  if (ids.length < 2) return 0;
  try {
    if (voltando) {
      const i = ids.indexOf(sessionStorage.getItem(CHAVE_ATUAL) ?? '');
      if (i >= 0) return i;
    }
    const anterior = ids.indexOf(localStorage.getItem(CHAVE_INICIO) ?? '');
    const inicio = anterior >= 0 ? (anterior + 1) % ids.length : 0;
    localStorage.setItem(CHAVE_INICIO, ids[inicio]);
    return inicio;
  } catch {
    return 0; // sem armazenamento (aba privada, bloqueado): começa pelo primeiro
  }
}

function guardarNaSessao(chave: string, valor: string): void {
  try {
    sessionStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento: o voltar só não reabre no mesmo mentor.
  }
}
