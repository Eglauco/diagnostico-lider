import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { SeloDoMentor } from './selo-do-mentor';
import { CampoDeResposta } from './campo-de-resposta';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { AlvoDaResposta, contar, quando, reacaoDo, TIPOS } from './dados-da-comunidade';
import { DenunciaDialogo } from './denuncia-dialogo';
import { ExcluirDialogo } from './excluir-dialogo';
import { MotivoDaDenuncia } from './motivos-da-denuncia';
import { ParaOPerfil } from './para-o-perfil';
import { RespostasDaConversa } from './respostas-da-conversa';
import { SobreOConteudo } from './sobre-o-conteudo';

/**
 * A conversa numa janela, aberta pelo "Responder" do mural (?post=id). Uma coluna só, para os textos longos: a
 * barra fixa com o "Seguir" e o ⋯ ("Excluir" no seu post, "Denunciar" no de um colega) e, rolando, quem escreveu, o texto, o conteúdo de
 * que ele fala ("Sobre o conteúdo"), as reações, o campo de responder (no computador; no celular ele fica preso
 * embaixo) e as respostas. No computador, uma janela de 880 px no meio da tela; no celular, a tela inteira. Esc, o ✕, o
 * voltar e o toque fora fecham. O post do mural aparece na hora; as respostas chegam do servidor (GET /posts/{id}).
 */
@Component({
  selector: 'app-janela-da-conversa',
  imports: [
    RouterLink,
    Icone,
    AvatarDaComunidade,
    SeloDoMentor,
    CampoDeResposta,
    DenunciaDialogo,
    ExcluirDialogo,
    ParaOPerfil,
    RespostasDaConversa,
    SobreOConteudo,
  ],
  templateUrl: './janela-da-conversa.html',
  styleUrls: ['./janela-da-conversa.css', './link-do-perfil.css', './estados-da-comunidade.css'],
  host: { '(document:click)': 'fecharMenuFora($event)' },
})
export class JanelaDaConversa {
  /** A conversa (o ?post= da URL). */
  readonly postId = input.required<string>();
  /** Aberta na roda do conteúdo: o "Sobre o conteúdo" não leva de novo à roda. */
  readonly naRoda = input(false);
  readonly fechou = output<void>();

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly fmt = numero;
  protected readonly tipos = TIPOS;
  protected readonly quando = quando;

  /** No computador (64rem ou mais), a janela no meio da tela; abaixo disso, a tela cheia. */
  protected readonly largo = signal(false);
  /** A resposta com o campo aberto no fio dela (no celular, o campo preso embaixo some enquanto isso). */
  protected readonly noFio = signal<AlvoDaResposta | null>(null);
  protected readonly nova = signal<string | null>(null);
  protected readonly anuncio = signal('');
  protected readonly lendo = signal(true);
  protected readonly falhaAoLer = signal<string | null>(null);
  protected readonly falha = signal<string | null>(null);
  protected readonly menuAberto = signal(false);
  protected readonly excluindo = signal(false);
  protected readonly denunciando = signal(false);

  /** O post como está agora (o do mural chega antes das respostas). */
  protected readonly post = computed(() => this.estado.post(this.postId()));
  protected readonly completa = computed(() => this.estado.conversa(this.postId()));
  protected readonly sumiu = computed(() => this.estado.sumico(this.postId()) === 'sumiu');
  protected readonly conteudo = computed(() => this.estado.conteudo(this.post()?.conteudo));
  protected readonly reacao = computed(() => {
    const p = this.post();
    return p ? reacaoDo(p) : null;
  });
  protected readonly respostas = computed(() => {
    const n = this.post()?.respostas ?? 0;
    return n ? contar(n, 'resposta', 'respostas') : 'Nenhuma resposta ainda';
  });
  /** Excluir de fato (a janela de confirmação chama). */
  protected readonly excluir = () => this.estado.excluirPost(this.postId());
  /** Denunciar de fato (a janela da denúncia chama). */
  protected readonly enviarDenuncia = (motivo: MotivoDaDenuncia, nota: string) =>
    this.estado.denunciar('post', this.postId(), motivo, nota);

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly campo = viewChild(CampoDeResposta);
  private readonly documento = inject(DOCUMENT);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  /** O "Responder" que abriu a janela: o foco volta para ele quando ela fecha pelo ✕, pelo Esc ou pelo voltar. No
   *  toque (e no Safari, até no clique) o link não fica com o foco: aí ele é achado pelo data-conversa. */
  private readonly origem =
    this.documento.activeElement instanceof HTMLElement &&
    this.documento.activeElement !== this.documento.body
      ? this.documento.activeElement
      : null;
  private aberta = true;
  /** Saiu por um link de dentro (as conversas do conteúdo): o foco fica na página nova. */
  protected saiuPorLink = false;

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
      if (this.saiuPorLink) return;
      const volta = this.origem?.isConnected
        ? this.origem
        : this.documento.querySelector<HTMLElement>(
            `[data-conversa="${CSS.escape(this.postId())}"]`,
          );
      volta?.focus({ preventScroll: true });
    });

    afterNextRender(() => {
      this.dialogo().nativeElement.showModal();
      // No computador, o cursor já fica no campo (como no LinkedIn); no celular, o teclado só abre no toque.
      if (this.largo()) this.campo()?.focar();
    });

    // As respostas vêm do servidor ao abrir (e de novo se o ?post= mudar com a janela aberta).
    effect(() => {
      this.postId();
      untracked(() => void this.ler());
    });
  }

  protected async ler(): Promise<void> {
    this.lendo.set(true);
    this.falhaAoLer.set(null);
    const r = await this.estado.carregarConversa(this.postId());
    this.lendo.set(false);
    if (typeof r === 'object') this.falhaAoLer.set(r.erro);
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  /** Fechou pelo ✕, pelo Esc ou pelo toque fora: quem abriu tira o ?post= da URL. */
  protected fechouADialogo(): void {
    if (this.aberta) this.fechou.emit();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  protected async reagir(): Promise<void> {
    this.falha.set(await this.estado.reagirAoPost(this.postId()));
  }

  protected async seguir(): Promise<void> {
    this.falha.set(await this.estado.alternarSeguir(this.postId()));
  }

  /** O Esc fecha só o menu ⋯ (e não a janela). */
  protected fecharMenuComEsc(evento: Event): void {
    if (!this.menuAberto()) return;
    evento.preventDefault();
    evento.stopPropagation();
    this.menuAberto.set(false);
    this.elemento.nativeElement.querySelector<HTMLElement>('.barra .mais')?.focus();
  }

  protected fecharMenuFora(evento: Event): void {
    if (!this.menuAberto()) return;
    const menu = this.elemento.nativeElement.querySelector('.barra .menu');
    if (!menu?.contains(evento.target as Node)) this.menuAberto.set(false);
  }

  protected pedirExclusao(): void {
    this.menuAberto.set(false);
    this.excluindo.set(true);
  }

  /** Desistiu de excluir: o foco volta para o ⋯ da barra. */
  protected fechouExcluir(): void {
    this.excluindo.set(false);
    setTimeout(() =>
      this.elemento.nativeElement.querySelector<HTMLElement>('.barra .mais')?.focus(),
    );
  }

  protected pedirDenuncia(): void {
    this.menuAberto.set(false);
    this.denunciando.set(true);
  }

  /** Denunciou: a janela fecha e, no mural, o aviso fica no lugar do post. Desistiu: o foco volta para o ⋯. */
  protected fechouDenuncia(): void {
    this.denunciando.set(false);
    if (this.estado.denuncia('post', this.postId())) {
      this.fechar();
      return;
    }
    setTimeout(() =>
      this.elemento.nativeElement.querySelector<HTMLElement>('.barra .mais')?.focus(),
    );
  }

  /** Excluiu a conversa: a janela fecha e o post sai do mural. */
  protected excluiuOPost(): void {
    this.excluindo.set(false);
    this.fechar();
  }

  protected excluiuResposta(): void {
    this.anuncio.set('Sua resposta foi excluída.');
  }

  protected respondeu(id: string): void {
    this.nova.set(id);
    this.anuncio.set('Sua resposta entrou na conversa.');
    // Depois de desenhar a resposta nova, a rolagem vai até ela.
    setTimeout(() =>
      this.documento
        .getElementById(`resposta-${id}`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
    );
  }
}
