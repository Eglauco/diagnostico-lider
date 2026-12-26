import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { imagemColada, reduzirImagem } from '../../compartilhado/reduzir-imagem';
import { Icone } from '../../portal/icone';
import { CentralDoSuporte } from './central-do-suporte';
import { preencher } from './contas-do-suporte';
import type { ConversaAberta } from './conversa-aberta';
import { LIMITES, Pronta } from './dados-do-suporte';
import { escrevendoEmOutroCampo } from './foco';

/** O "/" no começo da linha, com o que já foi escrito do atalho. */
const ATALHO = /(?:^|\n)\/([^\s/]*)$/;
/** A partir daqui o contador aparece. */
const PERTO_DO_FIM = LIMITES.texto - 400;
const ALTURA_MAXIMA = 220;

/**
 * Onde a equipe escreve para o líder: Enter manda (no toque, pula a linha), "/" abre as respostas prontas e uma imagem pode ser
 * colada, arrastada ou escolhida. A imagem mostra a prévia antes de sair: um colar por engano não vai para o líder.
 */
@Component({
  selector: 'app-responder',
  imports: [Icone],
  styleUrls: ['./suporte.css', './responder.css'],
  templateUrl: './responder.html',
})
export class Responder {
  protected readonly central = inject(CentralDoSuporte);
  private readonly injetor = inject(Injector);
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');

  readonly conversa = input.required<ConversaAberta>();

  protected readonly limite = LIMITES.texto;
  protected readonly texto = linkedSignal(() => this.central.rascunho(this.conversa().id));
  protected readonly imagem = computed(() => this.conversa().imagem());
  protected readonly preparando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly restam = computed(() =>
    this.texto().length > PERTO_DO_FIM ? this.limite - this.texto().length : null,
  );
  /** O pedaço do atalho que está sendo escrito (nulo: a lista está fechada). */
  protected readonly procura = signal<string | null>(null);
  /** Com a lista de respostas aberta, nada sai: um "/atalho" digitado errado iria para o líder. */
  protected readonly podeMandar = computed(
    () =>
      (!!this.texto().trim() || !!this.imagem()) && !this.preparando() && this.procura() === null,
  );
  protected readonly marcada = signal(0);
  protected readonly achadas = computed(() => {
    const procura = this.procura();
    if (procura === null) return [];
    const alvo = semAcento(procura);
    const todas = this.central.prontas() ?? [];
    if (!alvo) return todas.slice(0, 8);
    const peso = (p: Pronta) =>
      semAcento(p.atalho).startsWith(alvo) ? 0 : semAcento(p.titulo).includes(alvo) ? 1 : 2;
    return todas
      .filter((p) => semAcento(`${p.atalho} ${p.titulo} ${p.texto}`).includes(alvo))
      .sort((a, b) => peso(a) - peso(b))
      .slice(0, 8);
  });

  /** No computador o cursor já vai para o campo; no toque, o teclado subiria sozinho. */
  protected readonly comMouse = matchMedia('(pointer: fine)').matches;

  constructor() {
    effect(() => {
      this.conversa();
      untracked(() => {
        this.procura.set(null);
        this.falha.set(null);
        afterNextRender(
          () => {
            this.ajustarAltura();
            // Quem está no meio de uma nota da equipe continua nela: o resto do texto iria para o líder.
            if (this.comMouse && !escrevendoEmOutroCampo(this.campo().nativeElement)) this.focar();
          },
          { injector: this.injetor },
        );
      });
    });
  }

  /** Um texto que não foi voltou para o campo. */
  voltarAEscrever(): void {
    this.texto.set(this.central.rascunho(this.conversa().id));
    afterNextRender(
      () => {
        this.ajustarAltura();
        this.focar();
      },
      { injector: this.injetor },
    );
  }

  focar(): void {
    const campo = this.campo().nativeElement;
    campo.focus();
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }

  // ——— Escrever ———

  protected escreveu(): void {
    const campo = this.campo().nativeElement;
    this.falha.set(null);
    this.guardar(campo.value);
    this.procurarAtalho(campo);
    if (campo.value.trim() && this.procura() === null) this.central.digitando(this.conversa());
  }

  private guardar(texto: string): void {
    this.texto.set(texto);
    this.central.guardarRascunho(this.conversa().id, texto);
    this.ajustarAltura();
  }

  private ajustarAltura(): void {
    const campo = this.campo().nativeElement;
    campo.style.height = 'auto';
    campo.style.height = `${Math.min(ALTURA_MAXIMA, campo.scrollHeight)}px`;
    campo.style.overflowY = campo.scrollHeight > ALTURA_MAXIMA ? 'auto' : 'hidden';
  }

  protected tecla(e: KeyboardEvent): void {
    if (e.isComposing) return;
    if (this.procura() !== null && this.teclaNaLista(e)) return;
    if (e.key === 'Enter' && !e.shiftKey && (this.comMouse || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      this.mandar();
    }
  }

  protected mandar(): void {
    const texto = this.texto().trim();
    const imagem = this.imagem();
    if (!this.podeMandar()) return;
    const c = this.conversa();
    if (imagem) this.central.mandarImagem(c, imagem);
    if (texto) this.central.escrever(c, texto);
    this.falha.set(null);
    this.procura.set(null);
    this.campo().nativeElement.value = '';
    this.guardar('');
    this.campo().nativeElement.focus();
  }

  // ——— As respostas prontas ———

  private procurarAtalho(campo: HTMLTextAreaElement): void {
    const antes = campo.value.slice(0, campo.selectionStart);
    const achado = ATALHO.exec(antes);
    this.procura.set(achado ? achado[1] : null);
    this.marcada.set(0);
  }

  private teclaNaLista(e: KeyboardEvent): boolean {
    const total = this.achadas().length;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.procura.set(null);
      return true;
    }
    if (!total) {
      // Sem nenhuma com este nome, o Enter não manda o "/atalho" para o líder.
      const enter = e.key === 'Enter' && !e.shiftKey;
      if (enter) e.preventDefault();
      return enter;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.marcada.update((n) => (n + (e.key === 'ArrowDown' ? 1 : total - 1)) % total);
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      this.usar(this.achadas()[this.marcada()]);
      return true;
    }
    return false;
  }

  protected abrirProntas(): void {
    this.procura.update((p) => (p === null ? '' : null));
    this.marcada.set(0);
    this.campo().nativeElement.focus();
  }

  /** Entra no lugar do "/atalho", com os nomes já preenchidos: dá para mudar antes de mandar. */
  protected usar(p: Pronta): void {
    const campo = this.campo().nativeElement;
    const d = this.conversa().dados();
    const pronta = preencher(p.texto, {
      lider: d?.resumo.nome ?? '',
      atendente: this.central.mesa()?.eu?.nome ?? '',
      protocolo: d?.resumo.protocolo ?? '',
    });
    const cursor = campo.selectionStart;
    const antes = campo.value.slice(0, cursor);
    const achado = ATALHO.exec(antes);
    const inicio = achado ? cursor - achado[1].length - 1 : cursor;
    const cola = !achado && inicio > 0 && !/\s$/.test(campo.value.slice(0, inicio)) ? ' ' : '';
    const novo = campo.value.slice(0, inicio) + cola + pronta + campo.value.slice(cursor);
    campo.value = novo.slice(0, this.limite);
    this.procura.set(null);
    this.guardar(campo.value);
    campo.focus();
    const fim = Math.min(campo.value.length, inicio + cola.length + pronta.length);
    campo.setSelectionRange(fim, fim);
    this.central.usouAPronta(p.id);
  }

  protected previa(p: Pronta): string {
    const d = this.conversa().dados();
    return preencher(p.texto, {
      lider: d?.resumo.nome ?? '',
      atendente: this.central.mesa()?.eu?.nome ?? '',
      protocolo: d?.resumo.protocolo ?? '',
    });
  }

  // ——— As imagens ———

  protected colou(e: ClipboardEvent): void {
    const imagem = imagemColada(e.clipboardData);
    if (!imagem) return;
    e.preventDefault();
    void this.escolheuImagem(imagem);
  }

  protected escolheuArquivo(e: Event): void {
    const campo = e.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.escolheuImagem(arquivo);
  }

  async escolheuImagem(arquivo: File): Promise<void> {
    this.preparando.set(true);
    this.falha.set(null);
    const c = this.conversa();
    try {
      const pronta = await reduzirImagem(arquivo);
      this.tirarImagem(c);
      c.imagem.set({ ...pronta, previa: URL.createObjectURL(pronta.arquivo) });
      if (this.conversa() === c) this.campo().nativeElement.focus();
    } catch (e) {
      this.falha.set(e instanceof Error ? e.message : 'Não deu para abrir esta imagem.');
    } finally {
      this.preparando.set(false);
    }
  }

  protected tirarImagem(c = this.conversa()): void {
    const antes = c.imagem();
    if (antes) URL.revokeObjectURL(antes.previa);
    c.imagem.set(null);
  }
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
