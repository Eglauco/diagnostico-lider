import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { noMeioDaFrase } from '../catalogo';
import { Icone } from '../icone';
import { TelaDoPortal } from '../tela';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MenuFlutuante } from './menu-flutuante';
import { MesaDaConversa } from './mesa-da-conversa';
import {
  CARINHAS,
  COMBINADOS_ABERTOS,
  LIMITE_DA_MENSAGEM,
  LIMITE_DO_PEDIDO,
} from './regras-das-mensagens';
import type { Mensagem } from './tipos-das-mensagens';

/** A partir daqui, o contador aparece. */
const CONTAR_DESDE = LIMITE_DA_MENSAGEM - 400;
/** Numa tela mais estreita, o nome não cabe no campo (e já está no topo da conversa). */
const CABE_O_NOME = 600;

/**
 * O campo de escrever: uma linha com o "+" e o enviar ao lado e, quando o texto quebra, o campo toma a largura toda e os
 * botões descem. Guarda o rascunho enquanto a pessoa escreve. No computador, Enter envia e Shift + Enter pula a linha; no
 * celular, Enter pula a linha.
 */
@Component({
  selector: 'app-escrever-mensagem',
  imports: [Icone, MenuFlutuante],
  templateUrl: './escrever-mensagem.html',
  styleUrls: ['./mensagens-base.css', './menu-flutuante-itens.css', './escrever-mensagem.css'],
})
export class EscreverMensagem {
  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly injector = inject(Injector);
  private readonly documento = inject(DOCUMENT);
  private readonly tela = inject(TelaDoPortal);
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');
  /** Com o dedo não há Shift: o Enter do teclado do celular pula a linha. */
  protected readonly comDedo = this.documento.defaultView!.matchMedia('(pointer: coarse)').matches;
  private readonly cresceSozinho = CSS.supports('field-sizing', 'content');

  /** Corrigindo o pedido que ainda espera, vale o limite dele. */
  private readonly limite = computed(() =>
    this.mesa.esperando() ? LIMITE_DO_PEDIDO : LIMITE_DA_MENSAGEM,
  );
  protected readonly carinhas = CARINHAS;

  protected readonly texto = signal('');
  protected readonly aberto = signal(false);
  protected readonly comMais = signal(false);
  protected readonly comCarinhas = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly convite = computed(() => {
    const assunto = this.mesa.assunto();
    if (assunto) return `Sobre ${noMeioDaFrase(assunto)}…`;
    return this.tela.largura() < CABE_O_NOME ? 'Mensagem' : `Mensagem para ${this.mesa.nome()}`;
  });
  protected readonly vazio = computed(() => !this.texto().trim());
  protected readonly passou = computed(() => this.texto().length > this.limite());
  protected readonly faltam = computed(() =>
    this.mesa.esperando() || this.texto().length > CONTAR_DESDE
      ? this.limite() - this.texto().length
      : null,
  );
  /** "Faltam 120 letras", "Falta 1 letra" ou "3 letras a mais do que cabe numa mensagem". */
  protected readonly conta = computed(() => {
    const f = this.faltam() ?? 0;
    const onde = this.mesa.esperando() ? 'num pedido' : 'numa mensagem';
    if (f < 0) return `${numero(-f)} ${f === -1 ? 'letra' : 'letras'} a mais do que cabe ${onde}`;
    if (f === 0) return 'Chegou ao limite de letras';
    return f === 1 ? 'Falta 1 letra' : `Faltam ${numero(f)} letras`;
  });
  /** O leitor de tela ouve só quando muda de faixa, e não a cada letra. */
  protected readonly faixa = computed(() => {
    const f = this.faltam();
    if (f === null) return '';
    if (f < 0) return 'Passou do limite de letras.';
    const teto = [0, 10, 20, 50, 100].find((x) => f <= x);
    if (teto === undefined) return '';
    return teto ? `Faltam ${teto} letras ou menos.` : 'Chegou ao limite de letras.';
  });
  protected readonly combinadosCheios = computed(
    () => this.mesa.meusAbertos() >= COMBINADOS_ABERTOS,
  );
  /** Com quantas letras o campo abriu: ele só fecha com menos do que isso (senão pisca na beirada). */
  private abriuCom = 0;
  /** O que estava escrito antes de começar a editar outra mensagem. */
  private guardado = '';
  /** Muda quando a pessoa começa a editar, cancela ou passa para outra: o que ainda vinha da edição de antes não vale. */
  private edicao = 0;
  /** A pessoa já escreveu aqui: um rascunho que chega de outro aparelho não passa por cima. */
  private mexeu = false;

  constructor() {
    this.texto.set(this.mesa.conversa()?.rascunho ?? '');
    let editava: Mensagem | null = null;
    effect(() => {
      const editando = this.mesa.editando();
      untracked(() => {
        this.edicao++;
        this.salvando.set(false);
        this.falha.set(null);
        if (editando) {
          // De uma edição direto para outra: o que estava escrito antes delas continua guardado.
          if (!editava) this.guardado = this.texto();
          this.trocar(editando.texto ?? '');
        } else if (editava) {
          this.trocar(this.guardado);
          this.guardado = '';
        }
        editava = editando;
      });
    });
    // O rascunho deixado em outro aparelho chega com a leitura: entra no campo se a pessoa ainda não mexeu nele.
    effect(() => {
      const rascunho = this.mesa.conversa()?.rascunho ?? '';
      untracked(() => {
        if (!this.mexeu && !this.mesa.editando() && rascunho !== this.texto())
          this.trocar(rascunho);
      });
    });
    effect(() => {
      if (this.mesa.foco()) untracked(() => this.focar());
    });
    afterNextRender(() => {
      this.campo().nativeElement.value = this.texto();
      this.medir();
      // No computador, a conversa abre pronta para escrever; no celular, o teclado não sobe sozinho.
      if (!this.comDedo && !this.mesa.destino())
        this.campo().nativeElement.focus({ preventScroll: true });
    });
  }

  protected escreveu(): void {
    this.texto.set(this.campo().nativeElement.value);
    this.falha.set(null);
    this.medir();
    if (this.mesa.editando()) return;
    this.mexeu = true;
    this.mensagens.guardarRascunho(this.mesa.codigo(), this.texto());
    if (!this.vazio()) this.mensagens.escrevendo(this.mesa.codigo());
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

  private trocar(texto: string): void {
    this.texto.set(texto);
    this.aberto.set(false);
    afterNextRender(
      () => {
        const c = this.campo().nativeElement;
        c.value = texto;
        this.medir();
        c.setSelectionRange(texto.length, texto.length);
      },
      { injector: this.injector },
    );
  }

  private focar(): void {
    afterNextRender(() => this.campo().nativeElement.focus(), { injector: this.injector });
  }

  protected tecla(e: KeyboardEvent): void {
    // Quem escreve com acento composto (ou em outra língua) usa o Enter para terminar a letra.
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey && !this.comDedo) {
      e.preventDefault();
      void this.enviar();
    } else if (e.key === 'Escape' && (this.mesa.editando() || this.mesa.respondendo())) {
      e.preventDefault();
      e.stopPropagation();
      this.cancelar();
    } else if (e.key === 'ArrowUp' && !this.texto() && !this.mesa.editando()) {
      const minhas = this.mesa.conversa()?.mensagens.filter((m) => m.minha) ?? [];
      const ultima = minhas[minhas.length - 1];
      if (ultima && this.mesa.podeEditar(ultima)) {
        e.preventDefault();
        this.mesa.editar(ultima);
      }
    }
  }

  protected cancelar(): void {
    const editando = this.mesa.editando();
    this.mesa.respondendo.set(null);
    if (editando) this.pararDeEditar(editando);
    else this.focar();
  }

  /** No pedido que espera, o campo some junto: o foco volta para a mensagem. */
  private pararDeEditar(m: Mensagem): void {
    this.mesa.editando.set(null);
    if (this.mesa.esperando()) this.mesa.irPara(m.seq);
    else this.focar();
  }

  protected async enviar(e?: Event): Promise<void> {
    e?.preventDefault();
    const texto = this.texto().trim();
    if (!texto || this.passou() || this.salvando()) return;
    const codigo = this.mesa.codigo();
    const editando = this.mesa.editando();
    if (editando) {
      if (texto !== editando.texto) {
        const edicao = this.edicao;
        this.salvando.set(true);
        const falha = await this.mensagens.editar(codigo, editando.seq, texto);
        // Enquanto guardava, a pessoa cancelou ou foi editar outra: o campo já é dela.
        if (edicao !== this.edicao || this.mesa.editando() !== editando) {
          if (falha) this.mensagens.dizer(falha);
          return;
        }
        this.salvando.set(false);
        if (falha) {
          this.falha.set(falha);
          return;
        }
      }
      this.pararDeEditar(editando);
      return;
    }
    const r = this.mesa.respondendo();
    this.mensagens.enviar(
      codigo,
      { tipo: 'texto', texto, ...(r ? { respondeA: r.seq } : {}) },
      {
        responde: r
          ? {
              seq: r.seq,
              minha: r.minha,
              tipo: r.tipo,
              resumo: this.mesa.resumoDe(r),
              apagada: false,
            }
          : null,
      },
    );
    this.mesa.respondendo.set(null);
    this.mesa.assunto.set(null);
    this.limpar();
    this.focar();
  }

  private limpar(): void {
    this.campo().nativeElement.value = '';
    this.escreveu();
    this.aberto.set(false);
  }

  /** Põe a carinha onde está o cursor. */
  protected porCarinha(c: string): void {
    const campo = this.campo().nativeElement;
    campo.setRangeText(c, campo.selectionStart, campo.selectionEnd, 'end');
    this.escreveu();
  }

  protected abrir(qual: 'aula' | 'olhares' | 'combinado'): void {
    this.mesa.janela.set(qual === 'combinado' ? { qual, texto: '', trecho: null } : { qual });
  }

  /** No celular, tocar no enviar não pode fechar o teclado. */
  protected segurarOFoco(e: Event): void {
    e.preventDefault();
  }
}
