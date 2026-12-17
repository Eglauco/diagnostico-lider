import {
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { CampoDeResposta } from './campo-de-resposta';
import { CartaoDoPost } from './cartao-do-post';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { AlvoDaResposta, contar, PostResumo } from './dados-da-comunidade';
import { CampoDeBusca } from './campo-de-busca';
import { MolduraDaComunidade } from './moldura-da-comunidade';
import { RespostasDaConversa } from './respostas-da-conversa';

/**
 * Uma conversa em página própria (os links do conteúdo, da busca, do perfil e de "Mais conversas"; no mural, o
 * "Responder" abre a mesma conversa numa janela): o post inteiro, as respostas em dois níveis e o campo de responder
 * preso embaixo; ao lado (no celular, no fim), mais conversas para continuar. Tudo do servidor (GET /posts/{id} e a
 * primeira página do mural).
 */
@Component({
  selector: 'app-conversa-pagina',
  imports: [
    RouterLink,
    Icone,
    CampoDeBusca,
    CampoDeResposta,
    CartaoDoPost,
    MolduraDaComunidade,
    RespostasDaConversa,
  ],
  templateUrl: './conversa-pagina.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    './comunidade-base.css',
    './estados-da-comunidade.css',
    './conversa-pagina.css',
  ],
})
export class ConversaPagina {
  readonly id = input<string>();

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly contar = contar;
  /** O post como está agora (o da busca ou do perfil aparece antes das respostas chegarem). */
  protected readonly post = computed(() => this.estado.post(this.id()));
  protected readonly completa = computed(() => this.estado.conversa(this.id()));
  protected readonly sumico = computed(() => this.estado.sumico(this.id()));
  protected readonly lendo = signal(true);
  protected readonly falha = signal<string | null>(null);
  protected readonly quantas = computed(() => {
    const n = this.post()?.respostas ?? 0;
    return n ? contar(n, 'resposta', 'respostas') : 'Nenhuma resposta ainda';
  });
  /** Outras conversas do mural (a primeira página), sem esta, sem o ritual e sem o fixado. */
  private readonly doMural = signal<string[]>([]);
  /** Até três outras conversas, primeiro as que ainda esperam resposta. */
  protected readonly outras = computed(() => {
    const atual = this.id();
    return this.doMural()
      .map((id) => this.estado.post(id))
      .filter((p): p is PostResumo => !!p && p.id !== atual && !!p.autor && !p.fixado)
      .sort((a, b) => a.respostas - b.respostas)
      .slice(0, 3);
  });
  /** A resposta com o campo aberto no fio dela (o campo de baixo some enquanto isso). */
  protected readonly noFio = signal<AlvoDaResposta | null>(null);
  protected readonly nova = signal<string | null>(null);
  protected readonly anuncio = signal('');
  private readonly documento = inject(DOCUMENT);

  constructor() {
    effect(() => {
      const id = this.id();
      this.estado.versao();
      if (id) untracked(() => void this.ler(id));
    });
    effect(() => {
      this.estado.versao();
      untracked(() =>
        this.estado.lerMural({ limite: 6 }).then(
          (p) => this.doMural.set(p.posts.map((x) => x.id)),
          () => this.doMural.set([]),
        ),
      );
    });
  }

  protected async ler(id = this.id()): Promise<void> {
    if (!id) return;
    this.lendo.set(true);
    this.falha.set(null);
    const r = await this.estado.carregarConversa(id);
    if (id !== this.id()) return;
    this.lendo.set(false);
    if (typeof r === 'object') this.falha.set(r.erro);
  }

  protected respondeu(id: string): void {
    this.nova.set(id);
    this.anuncio.set('Sua resposta entrou na conversa.');
    setTimeout(() =>
      this.documento
        .getElementById(`resposta-${id}`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
  }
}
