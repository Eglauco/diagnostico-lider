import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';

import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { CONVITE } from '../convite';
import { Atitude, ATITUDES, CRIANCAS, GRUPOS, IdDaCrianca, NENHUMA } from './criancas';
import desfocada from '../imagens/limpa-desfocada.avif' with { loader: 'file' };
import nitida from '../imagens/limpa-larga.avif' with { loader: 'file' };
import { daRaiz } from '../motor/aparelho';
import { Rolagem } from '../motor/rolagem';
import { Som } from '../som/som';
import { OBJETOS } from './objetos';
import { podeGirar, Roda } from './roda';

/** Quanto levam as que saem: a última começa depois das outras, e a sala fica um instante vazia. */
const SAIDA_MS = 1500;
const ENTRE_DUAS_MS = 150;
/** Depois de marcar, o objeto dá uma volta e a roda passa para o próximo. */
const PASSA_SOZINHA_MS = 1250;
/** Até aqui (px) é um toque; mais que isto, o dedo está girando a roda. */
const TOQUE = 8;

const lista = new Intl.ListFormat('pt-BR');

/**
 * "Quantas crianças há na sua sala?": os nove comportamentos são nove objetos em volta da mesa do presidente. A pessoa gira a
 * roda, acende os que reconhece e pede para tirar: eles saem, e a sala fica limpa. Tudo fica na página: nada é enviado.
 */
@Component({
  selector: 'app-quantas-criancas',
  templateUrl: './quantas-criancas.html',
  styleUrl: './quantas-criancas.css',
})
export class QuantasCriancas {
  private readonly injector = inject(Injector);
  private readonly som = inject(Som);
  private readonly palco = viewChild.required<ElementRef<HTMLElement>>('palco');
  private readonly mesa = viewChild.required<ElementRef<HTMLElement>>('mesa');
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');
  private readonly resultado = viewChild<ElementRef<HTMLElement>>('resultado');
  private readonly lugar = viewChild<ElementRef<HTMLElement>>('lugar');
  private roda?: Roda;
  private espera?: ReturnType<typeof setTimeout>;
  private dedo?: {
    id: number;
    x: number;
    y: number;
    ultimo: number;
    quando: number;
    anda: number;
    gira: boolean;
  };

  protected readonly sala = { nitida: daRaiz(nitida), desfocada: daRaiz(desfocada) };
  protected readonly criancas = CRIANCAS;
  protected readonly convite = CONVITE;
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  /** O botão de quem acabou de tirar as crianças da sala. */
  protected readonly agora = DIAGNOSTICO_INDIVIDUAL
    ? 'Agora, o meu diagnóstico'
    : 'Agora, criar minha conta';
  protected readonly objetos = OBJETOS;
  /** A roda em 3D está ligada. */
  protected readonly gira = signal(false);
  protected readonly atual = signal(0);
  protected readonly crianca = computed(() => CRIANCAS[this.atual()]);
  protected readonly marcadas = signal<ReadonlySet<IdDaCrianca>>(NENHUMA);
  protected readonly fase = signal<'marcando' | 'saindo' | 'adulta'>('marcando');
  /** Pediu para tirar sem marcar nenhuma. */
  protected readonly faltaMarcar = signal(false);
  protected readonly tiradas = computed(() => CRIANCAS.filter((c) => this.marcadas().has(c.id)));

  protected readonly quantasNaSala = computed(() => {
    const quantas = this.marcadas().size;
    if (!quantas) return 'Nenhuma marcada.';
    return quantas === 1 ? '1 criança na sala.' : `${quantas} crianças na sala.`;
  });

  /** A atitude (ou as atitudes) que mais tiraria criança dessa sala. */
  protected readonly oQueFaltava = computed(() => {
    const conta = new Map<Atitude, number>();
    for (const c of this.tiradas()) conta.set(c.atitude, (conta.get(c.atitude) ?? 0) + 1);
    const maior = Math.max(...conta.values());
    const atitudes = (Object.keys(ATITUDES) as Atitude[]).filter((a) => conta.get(a) === maior);
    const nomes = lista.format(atitudes.map((a) => ATITUDES[a].nome.toLowerCase()));
    return atitudes.length === 3
      ? {
          titulo: `Faltavam as três: ${nomes}.`,
          frases: ['Adulto não é duro. É honesto e confia na própria capacidade e na do outro.'],
        }
      : { titulo: `O que mais faltava: ${nomes}.`, frases: atitudes.map((a) => ATITUDES[a].oQueE) };
  });

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    destruir.onDestroy(() => clearTimeout(this.espera));
    // Um objeto chegou à frente.
    effect(() => {
      this.atual();
      this.som.tocar('gira');
    });
    afterNextRender(() => {
      if (!podeGirar()) return;
      // Só monta a roda quando a pessoa está chegando nela: são nove objetos para baixar.
      const chegando = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          chegando.disconnect();
          void this.montar(rolagem, destruir);
        },
        { rootMargin: '150% 0px' },
      );
      chegando.observe(this.palco().nativeElement);
      destruir.onDestroy(() => chegando.disconnect());
    });
  }

  private async montar(rolagem: Rolagem, destruir: DestroyRef): Promise<void> {
    let roda: Roda | undefined;
    try {
      const nova = (roda = new Roda(
        this.tela().nativeElement,
        CRIANCAS.map((c) => OBJETOS[c.id]),
        1920 / 1078,
        (i) => this.atual.set(i),
      ));
      destruir.onDestroy(() => nova.fechar());
      await nova.pronta;
      if (destruir.destroyed) return;
      this.roda = nova;
      this.gira.set(true);
      const mesa = this.mesa().nativeElement;
      destruir.onDestroy(
        rolagem.acompanhar(mesa, 'passagem', (p, vendo) =>
          nova.entrar(Math.min(1, p * 2.1), vendo),
        ),
      );
    } catch {
      // Sem WebGL: ficam as fotos, uma por vez.
      roda?.fechar();
    }
  }

  protected grupoDe(id: IdDaCrianca): string {
    return GRUPOS.find((g) => g.criancas.some((c) => c.id === id))!.de;
  }

  protected ir(passos: number): void {
    clearTimeout(this.espera);
    this.faltaMarcar.set(false);
    this.atual.update((i) => (i + passos + CRIANCAS.length) % CRIANCAS.length);
    this.roda?.mostrar(this.atual());
  }

  protected alternar(): void {
    if (this.fase() !== 'marcando') return;
    clearTimeout(this.espera);
    this.faltaMarcar.set(false);
    const { id } = this.crianca();
    const marcou = !this.marcadas().has(id);
    this.marcadas.update((antes) => {
      const agora = new Set(antes);
      if (!agora.delete(id)) agora.add(id);
      return agora;
    });
    this.roda?.marcar(this.atual(), marcou);
    this.som.tocar('bloco');
    if (marcou && this.marcadas().size < CRIANCAS.length) {
      this.espera = setTimeout(() => this.ir(this.ateAProxima()), PASSA_SOZINHA_MS);
    }
  }

  /** Quantos passos até a próxima que ainda não foi marcada. */
  private ateAProxima(): number {
    for (let n = 1; n < CRIANCAS.length; n++) {
      if (!this.marcadas().has(CRIANCAS[(this.atual() + n) % CRIANCAS.length].id)) return n;
    }
    return 1;
  }

  protected tirar(): void {
    if (this.fase() !== 'marcando') return;
    clearTimeout(this.espera);
    if (!this.marcadas().size) {
      this.faltaMarcar.set(true);
      return;
    }
    this.fase.set('saindo');
    this.roda?.tirar();
    this.som.tocar('sai');
    this.espera = setTimeout(
      () => {
        this.fase.set('adulta');
        afterNextRender(() => this.resultado()?.nativeElement.focus({ preventScroll: true }), {
          injector: this.injector,
        });
      },
      this.roda ? SAIDA_MS + ENTRE_DUAS_MS * this.marcadas().size : 250,
    );
  }

  protected verLista(): void {
    this.lugar()?.nativeElement.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  protected recomecar(): void {
    this.marcadas.set(NENHUMA);
    this.fase.set('marcando');
    this.roda?.voltar();
    this.atual.set(0);
    this.roda?.mostrar(0);
    afterNextRender(
      () =>
        this.palco()
          .nativeElement.querySelector<HTMLElement>('.tem')
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  protected teclar(e: KeyboardEvent): void {
    const passo = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!passo || this.fase() !== 'marcando') return;
    e.preventDefault();
    this.ir(passo);
  }

  protected pegar(e: PointerEvent): void {
    if (this.fase() !== 'marcando' || !e.isPrimary) return;
    this.dedo = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      ultimo: e.clientX,
      quando: e.timeStamp,
      anda: 0,
      gira: false,
    };
  }

  protected levar(e: PointerEvent): void {
    const { dedo, roda } = this;
    if (!dedo || dedo.id !== e.pointerId || !roda) return;
    if (!dedo.gira) {
      if (Math.abs(e.clientX - dedo.x) < TOQUE) return;
      dedo.gira = true;
      dedo.ultimo = e.clientX;
      clearTimeout(this.espera);
      this.mesa().nativeElement.setPointerCapture(e.pointerId);
    }
    const passou = Math.max(1, e.timeStamp - dedo.quando);
    const andou = e.clientX - dedo.ultimo;
    dedo.anda = dedo.anda * 0.6 + (andou / passou) * 1000 * 0.4;
    dedo.ultimo = e.clientX;
    dedo.quando = e.timeStamp;
    roda.arrastar(andou, this.mesa().nativeElement.clientWidth);
  }

  protected soltar(e: PointerEvent): void {
    const { dedo } = this;
    this.dedo = undefined;
    if (!dedo || dedo.id !== e.pointerId) return;
    if (dedo.gira) {
      this.roda?.soltar(e.timeStamp - dedo.quando > 90 ? 0 : dedo.anda);
    } else if (e.type === 'pointerup' && Math.abs(e.clientY - dedo.y) < TOQUE) {
      // Um toque no objeto da frente acende; do lado, traz o vizinho.
      const r = this.mesa().nativeElement.getBoundingClientRect();
      const onde = (e.clientX - r.left - r.width / 2) / Math.min(r.width, r.height * 1.4);
      if (Math.abs(onde) < 0.16) this.alternar();
      else this.ir(onde > 0 ? 1 : -1);
    }
  }
}
