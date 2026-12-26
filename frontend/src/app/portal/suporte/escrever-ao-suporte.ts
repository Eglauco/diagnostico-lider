import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import {
  imagemColada,
  type ImagemReduzida,
  reduzirImagem,
} from '../../compartilhado/reduzir-imagem';
import { Icone } from '../icone';
import type { AtendimentoNaTela } from './atendimento-na-tela';
import { LIMITE_DO_TEXTO } from './regras-do-suporte';
import { type Envio, SuporteDoPortal } from './suporte-do-portal';

/** A partir daqui, o contador aparece. */
const CONTAR_DESDE = LIMITE_DO_TEXTO - 400;

/**
 * Onde a pessoa escreve para o Suporte, com ou sem um atendimento aberto. No computador, Enter envia e Shift + Enter pula a
 * linha; no toque, Enter pula a linha. Uma imagem pode ser escolhida, colada ou arrastada, e mostra a prévia antes de sair. O que
 * foi escrito e não saiu fica guardado nesta aba.
 */
@Component({
  selector: 'app-escrever-ao-suporte',
  imports: [Icone],
  templateUrl: './escrever-ao-suporte.html',
  styleUrls: ['../mensagens/mensagens-base.css', './escrever-ao-suporte.css'],
})
export class EscreverAoSuporte {
  private readonly suporte = inject(SuporteDoPortal);
  private readonly injetor = inject(Injector);
  private readonly janela = inject(DOCUMENT).defaultView!;
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');

  /** Nulo: a primeira mensagem, que abre o atendimento. */
  readonly atendimento = input<AtendimentoNaTela | null>(null);
  readonly rotulo = input.required<string>();
  /** No computador, a tela abre pronta para escrever. */
  readonly comFoco = input(true);
  readonly mandou = output<Envio>();

  /** Com o dedo não há Shift: o Enter do teclado do celular pula a linha. */
  protected readonly comDedo = this.janela.matchMedia('(pointer: coarse)').matches;
  private readonly cresceSozinho = CSS.supports('field-sizing', 'content');

  protected readonly texto = signal('');
  protected readonly aberto = signal(false);
  protected readonly imagem = signal<(ImagemReduzida & { previa: string }) | null>(null);
  protected readonly preparando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly faltam = computed(() =>
    this.texto().length > CONTAR_DESDE ? LIMITE_DO_TEXTO - this.texto().length : null,
  );
  protected readonly conta = computed(() => {
    const f = this.faltam() ?? 0;
    if (f < 0)
      return `${numero(-f)} ${f === -1 ? 'letra' : 'letras'} a mais do que cabe numa mensagem`;
    return f === 1 ? 'Falta 1 letra' : `Faltam ${numero(f)} letras`;
  });
  protected readonly podeMandar = computed(
    () =>
      (!!this.texto().trim() || !!this.imagem()) &&
      this.texto().length <= LIMITE_DO_TEXTO &&
      !this.preparando(),
  );
  /** Com quantas letras o campo abriu: ele só fecha com menos do que isso (senão pisca na beirada). */
  private abriuCom = 0;

  constructor() {
    let antes: AtendimentoNaTela | null | undefined;
    effect(() => {
      const a = this.atendimento();
      untracked(() => {
        if (a === antes) return;
        antes = a;
        this.tirarImagem();
        this.falha.set(null);
        this.trocar(this.suporte.rascunho(a));
        if (this.comFoco() && !this.comDedo) this.focar();
      });
    });
    inject(DestroyRef).onDestroy(() => this.tirarImagem());
  }

  focar(): void {
    afterNextRender(
      { read: () => this.campo().nativeElement.focus({ preventScroll: true }) },
      {
        injector: this.injetor,
      },
    );
  }

  /** Põe um texto no campo (o de uma mensagem que não saiu, por exemplo). */
  trocar(texto: string): void {
    this.texto.set(texto);
    this.aberto.set(false);
    afterNextRender(
      () => {
        const c = this.campo().nativeElement;
        c.value = texto;
        this.medir();
        c.setSelectionRange(texto.length, texto.length);
      },
      { injector: this.injetor },
    );
  }

  protected escreveu(): void {
    this.texto.set(this.campo().nativeElement.value);
    this.falha.set(null);
    this.medir();
    const a = this.atendimento();
    this.suporte.guardarRascunho(a, this.texto());
    if (a && this.texto().trim()) this.suporte.escrevendo(a);
  }

  /** Aberto quando o texto não cabe mais numa linha ao lado dos botões. */
  private medir(): void {
    const c = this.campo().nativeElement;
    const tamanho = c.value.length;
    if (!this.cresceSozinho) {
      c.style.height = 'auto';
      c.style.height = `${c.scrollHeight}px`;
    }
    if (!this.aberto()) {
      if (c.value.includes('\n') || c.scrollHeight > 50) {
        this.abriuCom = tamanho;
        this.aberto.set(true);
      }
    } else if (!c.value.includes('\n') && tamanho < this.abriuCom) this.aberto.set(false);
  }

  protected tecla(e: KeyboardEvent): void {
    // Quem escreve com acento composto (ou em outra língua) usa o Enter para terminar a letra.
    if (e.isComposing || e.key !== 'Enter' || e.shiftKey || this.comDedo) return;
    e.preventDefault();
    this.mandar();
  }

  protected mandar(): void {
    if (!this.podeMandar()) return;
    const envio: Envio = { texto: this.texto().trim(), imagem: this.imagem() };
    // A prévia segue com a mensagem: quem a solta agora é a conversa.
    this.imagem.set(null);
    this.falha.set(null);
    this.suporte.guardarRascunho(this.atendimento(), '');
    this.trocar('');
    this.mandou.emit(envio);
    this.campo().nativeElement.focus({ preventScroll: true });
  }

  // ——— A imagem ———

  protected colou(e: ClipboardEvent): void {
    const imagem = imagemColada(e.clipboardData);
    if (!imagem) return;
    e.preventDefault();
    void this.porImagem(imagem);
  }

  protected escolheuArquivo(e: Event): void {
    const campo = e.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.porImagem(arquivo);
  }

  async porImagem(arquivo: File): Promise<void> {
    this.preparando.set(true);
    this.falha.set(null);
    const quem = this.atendimento();
    try {
      const pronta = await reduzirImagem(arquivo);
      if (this.atendimento() !== quem) return;
      this.tirarImagem();
      this.imagem.set({ ...pronta, previa: URL.createObjectURL(pronta.arquivo) });
      if (!this.comDedo) this.campo().nativeElement.focus({ preventScroll: true });
    } catch (e) {
      this.falha.set(e instanceof Error ? e.message : 'Não deu para abrir esta imagem.');
    } finally {
      this.preparando.set(false);
    }
  }

  protected tirarImagem(): void {
    const antes = this.imagem();
    if (antes) URL.revokeObjectURL(antes.previa);
    this.imagem.set(null);
  }
}
