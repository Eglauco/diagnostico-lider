import { Location, NgTemplateOutlet, ViewportScroller } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AoAparecer } from '../../compartilhado/ao-aparecer';
import { numero } from '../../compartilhado/formatos';
import { REGRAS_DA_COMUNIDADE } from '../../compartilhado/regras-da-comunidade';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { Icone } from '../icone';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { BlocosDasRegras } from './blocos-das-regras';
import { BuscaNaComunidade } from './busca-na-comunidade';
import { CabecaDaRoda } from './cabeca-da-roda';
import { CartaoDoPost } from './cartao-do-post';
import { JanelaDaConversa } from './janela-da-conversa';
import { JanelaDasRegras } from './janela-das-regras';
import { ABRIR_ESCREVER } from './abrir-escrever';
import { JanelaDeEscrever, PostPublicado } from './janela-de-escrever';
import {
  ComunidadeDoPortal,
  falhaDe,
  PaginaDoMural,
  PedidoDoMural,
  situacaoDe,
} from './comunidade-do-portal';
import {
  contar,
  ConteudoLigado,
  FILTROS_DO_MURAL,
  FiltroDoMural,
  PostResumo,
  quando,
} from './dados-da-comunidade';
import { LadoDaRoda } from './lado-da-roda';
import { MolduraDaComunidade } from './moldura-da-comunidade';
import { ParaOPerfil } from './para-o-perfil';
import { SugestaoDeConteudo } from './sugestao-de-conteudo';

/** As abas da roda de um conteúdo (?aba=; sem ela, as conversas). */
type AbaDaRoda = 'conversas' | 'sem-resposta';

/** Quantos posts vêm a cada página do servidor (a primeira e cada uma que a rolagem traz ao chegar perto do fim). */
const POR_VEZ = 6;
/** No mural inteiro, uma conversa em alta a cada 3 posts novos. */
const NOVOS_ENTRE_EM_ALTA = 3;

/**
 * O mural da comunidade: na primeira visita, as boas-vindas com quem vê o quê e as regras (aceitar grava no servidor);
 * depois, as regras ao lado, o escrever no topo, as fichas Tudo e os filtros (FILTROS_DO_MURAL, ?filtro=; a partir
 * de 1.440 px, no trilho da esquerda) e os posts, que vêm do servidor de página em página (GET /mural, com o cursor
 * da anterior). Com ?conteudo=id, a página vira a roda do conteúdo (aberta pelo "Entrar na roda" da capa do post ou
 * pela página do conteúdo): o topo dela, as abas Conversas e Sem resposta (?aba=) e a coluna com o seu progresso, quem
 * ensina e outras rodas. Com ?post=, a conversa abre por cima, na janela do "Responder" (janela-da-conversa.ts); com
 * ?escrever=, a janela de escrever (janela-de-escrever.ts). A equipe do painel só lê: sem escrever e sem filtros.
 */
@Component({
  selector: 'app-mural-pagina',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    AoAparecer,
    Icone,
    AvatarDaComunidade,
    BlocosDasRegras,
    CabecaDaRoda,
    CartaoDoPost,
    JanelaDaConversa,
    JanelaDasRegras,
    JanelaDeEscrever,
    LadoDaRoda,
    MolduraDaComunidade,
    ParaOPerfil,
    SugestaoDeConteudo,
  ],
  templateUrl: './mural-pagina.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    './comunidade-base.css',
    './estados-da-comunidade.css',
    './mural-pagina.css',
    './mural-conteudo.css',
  ],
})
export class MuralPagina {
  /** ?publicado=1: acabou de publicar (o aviso de que o post entrou). */
  readonly publicado = input<string | undefined>();
  /** ?conteudo=: o id de um conteúdo (as conversas sobre ele). */
  readonly conteudoNaUrl = input<string | undefined>(undefined, { alias: 'conteudo' });
  /** ?filtro=: "minhas" (Minhas postagens) ou "respostas" (Minhas respostas). */
  readonly filtroNaUrl = input<string | undefined>(undefined, { alias: 'filtro' });
  /** ?post=: a conversa aberta na janela, pelo "Responder" de um post. */
  readonly postNaUrl = input<string | undefined>(undefined, { alias: 'post' });
  /** ?aba=: a aba da roda de um conteúdo ("sem-resposta"; sem ela, as conversas). */
  readonly abaNaUrl = input<string | undefined>(undefined, { alias: 'aba' });
  /** ?escrever=: a janela de escrever aberta ("1", ou o id de um conteúdo para já vir marcado). */
  readonly escreverNaUrl = input<string | undefined>(undefined, { alias: 'escrever' });

  protected readonly estado = inject(ComunidadeDoPortal);
  private readonly busca = inject(BuscaNaComunidade);
  protected readonly fmt = numero;
  protected readonly contar = contar;
  protected readonly quando = quando;
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly abrirEscrever = ABRIR_ESCREVER;
  protected readonly regras = REGRAS_DA_COMUNIDADE;
  /** A janela com todas as regras, aberta pelo cartão do lado. */
  protected readonly todasAsRegras = signal(false);
  /** Os cartões do "Em alta" abrem a conversa na janela, como o "Responder" (fechar volta ao mesmo ponto do mural). */
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly rolagem = inject(ViewportScroller);

  /** A conversa aberta na janela (?post=), depois das boas-vindas da primeira visita. */
  protected readonly conversaAberta = computed(() =>
    this.estado.pronta() && !this.estado.boasVindas() ? (this.postNaUrl() ?? null) : null,
  );

  /** Aberta pelo "Responder", a janela fecha voltando uma página (o voltar do celular faz o mesmo); aberta por
   *  um link direto, tira o ?post= da URL sem mexer na rolagem. */
  protected fecharConversa(): void {
    if ((history.state as { abriuConversa?: boolean } | null)?.abriuConversa) {
      this.location.back();
      return;
    }
    void this.router.navigate([], {
      queryParams: { post: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  /** A janela de escrever (nunca junto com a conversa, nem antes de aceitar as regras, nem para a equipe). */
  protected readonly escrevendo = computed(
    () => !!this.escreverNaUrl() && this.estado.podeEscrever(),
  );
  /** O conteúdo que a janela já traz marcado: na roda, o dela (fixo); no mural, o do botão que a abriu. */
  protected readonly conteudoParaEscrever = computed(() => {
    const roda = this.naRoda();
    if (roda) return roda.titulo.id;
    const pedido = this.escreverNaUrl();
    if (pedido && this.estado.conteudo(pedido)) return pedido;
    return this.doConteudo()?.titulo.id ?? '';
  });

  /** Como a conversa: aberta por um "Escrever" daqui, fechar volta uma página; por um link direto, só tira o ?escrever=. */
  protected fecharEscrever(): void {
    if ((history.state as { abriuEscrever?: boolean } | null)?.abriuEscrever) {
      this.location.back();
      return;
    }
    void this.router.navigate([], {
      queryParams: { escrever: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  /**
   * Publicou: se o post aparece aqui (no mural ou na mesma roda), a janela fecha e você o vê no topo, com o
   * aviso; se não (você marcou outro conteúdo), a página vai até a roda dele.
   */
  protected publicou(destino: PostPublicado): void {
    if (this.mostraAqui(destino)) {
      // O post novo entra no alto da lista (depois do fixado), sem ler a página de novo.
      // Só o fixado que está no alto fica em cima dele (num filtro, o fixado está na data dele, mais para baixo).
      this.ids.update((ids) => {
        const outros = ids.filter((id) => id !== destino.post.id);
        let topo = 0;
        while (topo < outros.length && this.estado.post(outros[topo])?.fixado) topo++;
        return [...outros.slice(0, topo), destino.post.id, ...outros.slice(topo)];
      });
      void this.router.navigate([], {
        queryParams: { escrever: null, publicado: 1 },
        queryParamsHandling: 'merge',
        fragment: 'publicado',
        replaceUrl: true,
      });
      return;
    }
    void this.router.navigate(['/portal-lider/comunidade'], {
      queryParams: { conteudo: destino.conteudo, publicado: 1 },
      fragment: 'publicado',
      replaceUrl: true,
    });
  }

  private mostraAqui(destino: PostPublicado): boolean {
    const um = this.doConteudo()?.titulo.id;
    if (um) return destino.conteudo === um;
    switch (this.filtro()) {
      // Nas suas respostas e nas conversas que você segue o post novo não entra: a página vai para o mural.
      case 'respostas':
      case 'conversas-que-sigo':
        return false;
      case 'conteudos-que-sigo':
        return this.estado.seguindoRoda(destino.conteudo ?? '');
      default:
        return true;
    }
  }

  /** O conteúdo cujo mural está aberto (?conteudo=id), ou nulo. */
  protected readonly doConteudo = computed(() => this.estado.conteudo(this.conteudoNaUrl()));
  protected readonly filtros = FILTROS_DO_MURAL;
  /** O filtro do mural aberto (nas conversas sobre um conteúdo, nenhum; a equipe, que só lê, vê o mural inteiro). */
  protected readonly filtro = computed<FiltroDoMural | null>(() =>
    this.doConteudo() || this.estado.somenteLeitura()
      ? null
      : (FILTROS_DO_MURAL.find((f) => f.id === this.filtroNaUrl())?.id ?? null),
  );
  /** Aceitando as regras da primeira visita (o botão diz "Entrando…") e o que deu errado. */
  protected readonly entrando = signal(false);
  protected readonly falhaAoEntrar = signal<string | null>(null);

  protected async aceitar(): Promise<void> {
    if (this.entrando()) return;
    this.entrando.set(true);
    const falha = await this.estado.aceitarRegras();
    this.falhaAoEntrar.set(falha);
    this.entrando.set(false);
    // O botão fica no fim das boas-vindas: o mural abre do começo, com o título e o campo de escrever.
    if (!falha) this.rolagem.scrollToPosition([0, 0]);
  }

  /** A roda aberta (fora das boas-vindas da primeira visita, que vêm antes de tudo). */
  protected readonly naRoda = computed(() => (this.estado.boasVindas() ? null : this.doConteudo()));

  constructor() {
    // O aviso de publicado some sozinho depois de alguns segundos: sai da URL (e não volta ao recarregar nem
    // fica preso nos links que levam o ?publicado= junto), sem mexer na rolagem.
    effect((aoLimpar) => {
      if (!this.publicado()) return;
      const espera = setTimeout(() => {
        void this.router.navigate([], {
          queryParams: { publicado: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
          state: MANTER_ROLAGEM,
        });
      }, 6000);
      aoLimpar(() => clearTimeout(espera));
    });
    // A comunidade pronta (e as regras aceitas), e a cada troca de conteúdo, de filtro, de aba ou de comunidade (a
    // equipe), a primeira página do servidor.
    effect(() => {
      const chave = this.chave();
      this.estado.versao();
      const pode =
        this.estado.pronta() &&
        !this.estado.boasVindas() &&
        (!this.conteudoNaUrl() || this.estado.catalogoPronto());
      if (pode) untracked(() => void this.lerPrimeira(chave));
    });
    // Abrir a roda de um conteúdo a põe nos "Recentes" da busca da comunidade.
    effect(() => {
      const id = this.naRoda()?.titulo.id;
      if (id) untracked(() => this.busca.registrarVisto({ tipo: 'roda', id }));
    });
    // No celular, a fila de fichas rola de lado: a ficha do filtro aberto vem para o meio (aberto por um link, ela
    // podia ficar fora da tela, à direita). Só a fila rola, nunca a página.
    afterRenderEffect(() => {
      const fila = this.filaDeFichas()?.nativeElement;
      this.filtro();
      const ativa = fila?.querySelector<HTMLElement>('[aria-current]');
      if (!fila || !ativa || fila.scrollWidth <= fila.clientWidth) return;
      const inicio =
        ativa.getBoundingClientRect().left - fila.getBoundingClientRect().left + fila.scrollLeft;
      const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      fila.scrollTo({
        left: Math.max(0, inicio - (fila.clientWidth - ativa.offsetWidth) / 2),
        behavior: suave ? 'smooth' : 'instant',
      });
    });
  }
  private readonly filaDeFichas = viewChild<ElementRef<HTMLElement>>('filaDeFichas');
  protected readonly aba = computed<AbaDaRoda>(() => {
    if (!this.doConteudo()) return 'conversas';
    return this.abaNaUrl() === 'sem-resposta' ? 'sem-resposta' : 'conversas';
  });
  /** Os números da roda (as abas e o "3 conversas"), do servidor. */
  protected readonly infoDaRoda = computed(() => this.estado.infoDe(this.naRoda()?.titulo.id));
  protected readonly semResposta = computed(() => this.infoDaRoda()?.semResposta ?? 0);
  protected readonly titulo = computed(() => {
    if (this.doConteudo()) return this.doConteudo()!.titulo.nome;
    return FILTROS_DO_MURAL.find((f) => f.id === this.filtro())?.nome ?? 'Mural';
  });
  protected readonly descricao = computed(() => {
    switch (this.filtro()) {
      case 'respostas':
        return 'As conversas de colegas em que você respondeu, para acompanhar o que vem depois.';
      case 'conteudos-que-sigo':
        return this.estado.conteudosQueSigo().length
          ? 'As conversas sobre os conteúdos que você segue. Escolha um conteúdo para ver só as dele.'
          : '';
      default:
        return '';
    }
  });
  /** A linha embaixo do último post. */
  protected readonly fimDaLista = computed(() => {
    if (this.naRoda()) return 'Você viu todas as conversas sobre este conteúdo.';
    switch (this.filtro()) {
      case 'minhas':
        return 'Essas são todas as suas postagens.';
      case 'respostas':
        return 'Essas são todas as conversas em que você respondeu.';
      case 'conversas-que-sigo':
        return 'Essas são todas as conversas que você segue.';
      case 'conteudos-que-sigo':
        return 'Essas são todas as conversas sobre os conteúdos que você segue.';
      default:
        return 'Você viu todas as conversas do mural.';
    }
  });
  /** O que vai ao servidor: trocar de conteúdo, de filtro ou de aba lê de novo a partir da primeira página. */
  private readonly chave = computed(() =>
    JSON.stringify({
      conteudo: this.doConteudo()?.titulo.id ?? null,
      filtro: this.filtro(),
      aba: this.doConteudo() && this.aba() === 'sem-resposta' ? 'sem-resposta' : null,
    }),
  );

  // ——— As páginas do servidor ———

  /** Os posts na ordem em que aparecem (os em alta já misturados). Os que você excluiu somem sozinhos. */
  private readonly ids = signal<string[]>([]);
  /** Os que estão ali por estarem em alta (a etiqueta "Em alta"). */
  protected readonly emAlta = signal<ReadonlySet<string>>(new Set());
  private readonly cursor = signal<string | null>(null);
  /** A primeira página chegou (antes disso, o esqueleto). */
  protected readonly lida = signal(false);
  protected readonly lendo = signal(false);
  protected readonly falha = signal<string | null>(null);
  /** A página pedida não existe mais (o cursor venceu, 400): o "Tentar de novo" lê o mural desde o começo. */
  protected readonly recomecar = signal(false);
  /** As conversas em alta que ainda vão entrar (uma a cada 3 posts novos) e quantos novos entraram desde a última. */
  private filaEmAlta: PostResumo[] = [];
  private seguidos = 0;
  /** A leitura em andamento: a resposta de uma leitura antiga (outro filtro) é ignorada. */
  private leitura = 0;
  private pedidoAtual: PedidoDoMural = {};

  protected readonly temMais = computed(() => this.cursor() !== null);

  private async lerPrimeira(chave: string): Promise<void> {
    const { conteudo, filtro, aba } = JSON.parse(chave) as {
      conteudo: string | null;
      filtro: FiltroDoMural | null;
      aba: 'sem-resposta' | null;
    };
    const minha = ++this.leitura;
    this.pedidoAtual = { conteudo, filtro, aba, limite: POR_VEZ };
    this.ids.set([]);
    this.emAlta.set(new Set());
    this.cursor.set(null);
    this.filaEmAlta = [];
    this.seguidos = 0;
    this.lida.set(false);
    this.falha.set(null);
    await this.ler(minha, null);
  }

  /**
   * A próxima página, quando o fim da lista chega perto da tela (rolagem infinita, sem botão).
   */
  protected carregarMais(): void {
    if (this.lendo() || this.falha() || !this.cursor()) return;
    void this.ler(this.leitura, this.cursor());
  }

  /** Tenta de novo a página que falhou (a primeira ou a próxima). */
  protected tentarDeNovo(): void {
    if (this.lendo()) return;
    this.falha.set(null);
    if (!this.lida() || this.recomecar()) void this.lerPrimeira(this.chave());
    else void this.ler(this.leitura, this.cursor());
  }

  private async ler(minha: number, antes: string | null): Promise<void> {
    this.lendo.set(true);
    this.recomecar.set(false);
    let pagina: PaginaDoMural;
    try {
      pagina = await this.estado.lerMural({ ...this.pedidoAtual, antes });
    } catch (e) {
      if (minha === this.leitura) {
        this.lendo.set(false);
        this.recomecar.set(antes !== null && situacaoDe(e) === 400);
        this.falha.set(
          falhaDe(
            e,
            this.lida()
              ? 'Não deu para trazer mais conversas. Confira a internet e tente de novo.'
              : 'Não deu para abrir as conversas agora. Confira a internet e tente de novo.',
          ),
        );
      }
      return;
    }
    if (minha !== this.leitura) return;
    this.lendo.set(false);
    this.misturar(pagina, antes === null);
    this.cursor.set(pagina.cursor);
    this.lida.set(true);
  }

  /**
   * Junta a página à lista. No mural inteiro, as conversas mais em alta que estavam para baixo (o servidor manda na
   * primeira página) sobem para o meio dos novos, uma a cada 3, e não se repetem quando chegam de novo mais abaixo; as
   * que sobrarem entram no fim do mural.
   */
  private misturar(pagina: PaginaDoMural, primeira: boolean): void {
    if (primeira && pagina.emAlta.length) {
      this.filaEmAlta = [...pagina.emAlta];
      this.emAlta.set(new Set(pagina.emAlta.map((p) => p.id)));
    }
    const emAlta = this.emAlta();
    const ids = [...this.ids()];
    const ja = new Set(ids);
    for (const p of pagina.posts) {
      if (emAlta.has(p.id) || ja.has(p.id)) continue;
      ids.push(p.id);
      ja.add(p.id);
      if (++this.seguidos === NOVOS_ENTRE_EM_ALTA && this.filaEmAlta.length) {
        ids.push(this.filaEmAlta.shift()!.id);
        this.seguidos = 0;
      }
    }
    if (pagina.cursor === null) ids.push(...this.filaEmAlta.splice(0).map((p) => p.id));
    this.ids.set(ids);
  }

  /** Os posts como estão agora (o "Ajudou" de uma janela já aparece aqui; os excluídos saem). */
  protected readonly visiveis = computed(() =>
    this.ids()
      .map((id) => this.estado.post(id))
      .filter((p): p is PostResumo => p !== null),
  );
  /**
   * Lista vazia: a tela vazia já tem o botão da ação (Escrever, Ver o mural…), e no celular o flutuante ficava em cima
   * dele. Então, sem posts, o "Escrever" flutuante some.
   */
  protected readonly listaVazia = computed(() => this.lida() && this.visiveis().length === 0);

  /**
   * Um conteúdo sugerido no meio do mural, com a cara de um post (só no mural inteiro, sem filtro nem conteúdo aberto):
   * sorteado quando a página abre, entre os conteúdos que você não segue nem dispensou (os que você está fazendo valem
   * por três no sorteio), depois do 3º, 4º ou 5º post. Fica a mesma durante a visita (ir a um filtro e voltar não
   * troca): seguir ou dispensar pelo cartão também não, o cartão mostra o que aconteceu.
   */
  private readonly sorteio = { conteudo: Math.random(), posicao: Math.random() };
  protected readonly sugestao = linkedSignal<
    ConteudoLigado[],
    { conteudo: ConteudoLigado; depoisDe: number } | null
  >({
    source: () => (this.estado.pronta() ? this.estado.conteudos() : []),
    computation: (conteudos, anterior) =>
      untracked(() => {
        // O catálogo recarregou: a mesma sugestão, se o conteúdo continua lá.
        const mesma = conteudos.find((c) => c.titulo.id === anterior?.value?.conteudo.titulo.id);
        if (mesma && anterior?.value) return { ...anterior.value, conteudo: mesma };
        const dispensadas = this.estado.sugestoesDispensadas();
        const comecados = new Set(this.estado.meusConteudos().map((c) => c.titulo.id));
        const sorteaveis = conteudos
          .filter((c) => !this.estado.seguindoRoda(c.titulo.id) && !dispensadas.has(c.titulo.id))
          .flatMap((c) => (comecados.has(c.titulo.id) ? [c, c, c] : [c]));
        if (!sorteaveis.length) return null;
        return {
          conteudo: sorteaveis[Math.floor(this.sorteio.conteudo * sorteaveis.length)],
          depoisDe: 3 + Math.floor(this.sorteio.posicao * 3),
        };
      }),
  });
  /** Antes de qual post (índice) a sugestão entra; com menos posts, no fim da lista. -1 sem sugestão. */
  protected readonly lugarDaSugestao = computed(() => {
    const s = this.sugestao();
    if (!s || this.naRoda() || this.filtro() || !this.estado.podeEscrever()) return -1;
    return Math.min(s.depoisDe, this.visiveis().length);
  });
  /** A posição de cada post no feed (aria-posinset), contando a sugestão que veio antes dele. */
  protected posicaoNoFeed(i: number): number {
    const lugar = this.lugarDaSugestao();
    return i + 1 + (lugar >= 0 && i >= lugar ? 1 : 0);
  }
  /** Quantos itens a lista tem (aria-setsize), ou -1 enquanto há mais para vir do servidor. */
  protected readonly tamanhoDoFeed = computed(() =>
    this.temMais() ? -1 : this.visiveis().length + (this.lugarDaSugestao() >= 0 ? 1 : 0),
  );
  /** "2 conversas", em cima da lista da roda. */
  protected readonly conversas = computed(() => {
    const n = this.infoDaRoda()?.conversas ?? this.visiveis().length;
    return n ? contar(n, 'conversa', 'conversas') : 'Nenhuma conversa ainda';
  });
}
