import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { CampoDeConteudo } from './campo-de-conteudo';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { PERGUNTA_PARA_COMECAR, PostResumo } from './dados-da-comunidade';

/** O post que acabou de entrar e para onde ele foi: o mural decide se ele aparece ali ou se leva você até a roda dele. */
export interface PostPublicado {
  post: PostResumo;
  conteudo?: string;
}

/** O tamanho máximo do texto (o do servidor) e de quando o contador aparece. */
const LIMITE = 3000;
const AVISAR_EM = 2700;

/** As dicas do "Como escrever bem". Servem para qualquer post: não há tipos. */
const DICAS = [
  'Conte o contexto em uma ou duas frases: a equipe e o que está em jogo.',
  'Pedindo ajuda? Diga o que você já tentou e termine com uma pergunta clara.',
  'Deu certo? Conte o que você fez de diferente: é isso que ajuda quem lê.',
  'Se veio de um conteúdo, marque qual: a conversa aparece também na página dele.',
];

/**
 * O "Escrever" numa janela por cima do mural (?escrever=1, ou ?escrever=<conteúdo> para já marcar um), como o "Começar
 * um post" do LinkedIn: você continua onde estava. Quem escreve e para onde vai, o campo grande (já com o cursor), o
 * conteúdo de que o post fala (a busca do servidor; na roda, o dela, fixo) e o aviso de quem lê. No computador, 720 px no meio da tela e o
 * "Publicar" embaixo; no celular, a tela inteira e o "Publicar" no alto, à direita (o teclado não o cobre). Esc, o ✕,
 * o voltar e o toque fora fecham; o texto fica guardado até você voltar. Publicar manda para o servidor (POST /posts):
 * enquanto vai, "Publicando…"; se não vai, a janela fica aberta com o texto e o que deu errado.
 */
@Component({
  selector: 'app-janela-de-escrever',
  imports: [FormField, Icone, AvatarDaComunidade, CampoDeConteudo],
  templateUrl: './janela-de-escrever.html',
  styleUrls: ['../jornada/jornada-base.css', './comunidade-base.css', './janela-de-escrever.css'],
})
export class JanelaDeEscrever {
  /** O conteúdo já marcado: o da roda aberta ou o do botão que abriu a janela ('' para nenhum). */
  readonly conteudoInicial = input('');
  /** Na roda de um conteúdo: ele fica fixo (sem trocar nem tirar), porque a conversa da roda é sobre ele. */
  readonly conteudoFixo = input(false);
  readonly fechou = output<void>();
  readonly publicou = output<PostPublicado>();

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly dicas = DICAS;

  /** No computador (64rem ou mais), a janela no meio da tela; abaixo disso, a tela cheia. */
  protected readonly largo = signal(false);

  /** O id do conteúdo de que o post fala, ou '' para nenhum. */
  protected readonly conteudo = linkedSignal(() => this.conteudoInicial());
  protected readonly conteudoEscolhido = computed(() => this.estado.conteudo(this.conteudo()));
  /** Fixo só quando há mesmo um conteúdo: sem ele, a busca aparece como no mural. */
  protected readonly fixo = computed(() => this.conteudoFixo() && !!this.conteudoEscolhido());
  protected readonly paraComecar = computed(() => {
    const c = this.conteudoEscolhido();
    if (!c) return '';
    return this.estado.infoDe(c.titulo.id)?.perguntaParaComecar ?? PERGUNTA_PARA_COMECAR;
  });
  /** A linha embaixo do seu nome: onde a conversa vai aparecer. */
  protected readonly destino = computed(() => {
    const c = this.conteudoEscolhido();
    return c ? `Sobre ${c.titulo.nome}` : `No mural da ${this.estado.comunidade().titulo}`;
  });

  private readonly modelo = signal({ texto: this.estado.rascunho() });
  protected readonly campos = form(this.modelo, (c) => {
    maxLength(c.texto, LIMITE);
  });
  protected readonly pronto = computed(() => this.modelo().texto.trim().length > 9);
  protected readonly publicando = signal(false);
  protected readonly falha = signal<string | null>(null);
  /** Perto do limite, quantos caracteres ainda cabem. */
  protected readonly restam = computed(() => {
    const usados = this.modelo().texto.length;
    return usados >= AVISAR_EM ? LIMITE - usados : null;
  });
  protected readonly fmt = numero;
  protected readonly limite = LIMITE;

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly texto = viewChild.required<ElementRef<HTMLTextAreaElement>>('texto');
  private readonly documento = inject(DOCUMENT);
  /** O "Escrever" que abriu a janela: o foco volta para ele quando ela fecha. */
  private readonly origem =
    this.documento.activeElement instanceof HTMLElement &&
    this.documento.activeElement !== this.documento.body
      ? this.documento.activeElement
      : null;
  private aberta = true;
  private publicado = false;

  constructor() {
    const consulta = this.documento.defaultView?.matchMedia('(min-width: 64rem)');
    this.largo.set(!!consulta?.matches);
    const mudou = (e: MediaQueryListEvent) => this.largo.set(e.matches);
    consulta?.addEventListener('change', mudou);

    // A página atrás não rola com a janela aberta (o espaço da barra fica, para nada pular de lugar).
    const raiz = this.documento.documentElement;
    const antes = { overflow: raiz.style.overflow, calha: raiz.style.scrollbarGutter };
    raiz.style.overflow = 'hidden';
    raiz.style.scrollbarGutter = 'stable';

    inject(DestroyRef).onDestroy(() => {
      this.aberta = false;
      consulta?.removeEventListener('change', mudou);
      raiz.style.overflow = antes.overflow;
      raiz.style.scrollbarGutter = antes.calha;
      // Fechou sem publicar: o texto fica guardado para a próxima vez.
      if (!this.publicado) this.estado.rascunho.set(this.modelo().texto);
      if (this.origem?.isConnected) this.origem.focus({ preventScroll: true });
    });

    afterNextRender(() => {
      this.dialogo().nativeElement.showModal();
      // O cursor já fica no campo, no fim do rascunho (no celular, o teclado abre no primeiro toque).
      const campo = this.texto().nativeElement;
      campo.focus();
      campo.setSelectionRange(campo.value.length, campo.value.length);
    });
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  /** Fechou pelo ✕, pelo Esc ou pelo toque fora: quem abriu tira o ?escrever= da URL. */
  protected fechouADialogo(): void {
    if (this.aberta) this.fechou.emit();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  protected async publicar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (!this.pronto() || this.publicando()) return;
    const conteudo = this.conteudoEscolhido()?.titulo.id;
    this.publicando.set(true);
    this.falha.set(null);
    const r = await this.estado.publicar(this.modelo().texto.trim(), conteudo ?? null);
    this.publicando.set(false);
    if ('erro' in r) {
      this.falha.set(r.erro);
      return;
    }
    this.publicado = true;
    this.estado.rascunho.set('');
    this.publicou.emit({ post: r.post, conteudo });
  }
}
