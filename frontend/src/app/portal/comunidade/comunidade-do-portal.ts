import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { PortalEstado } from '../portal-estado';
import {
  Cargo,
  ConteudoLigado,
  FiltroDoMural,
  Membro,
  Momento,
  Post,
  PostResumo,
  Resposta,
} from './dados-da-comunidade';
import { falhaDe, situacaoDe } from './falhas-da-comunidade';
import { AlvoDaDenuncia, MotivoDaDenuncia } from './motivos-da-denuncia';

export const API_DA_COMUNIDADE = '/api/portal/comunidade';
const API = API_DA_COMUNIDADE;
/** Por quanto tempo o perfil lido para o título da aba serve à página que abre logo depois (ms). */
const PERFIL_RECENTE = 10_000;

/** A comunidade, uma só para todos os líderes. lideres e ativos só a partir de 5 (senão, nulos). */
export interface Comunidade {
  chave: string;
  titulo: string;
  quemLe: string;
  lideres: number | null;
  ativos: number | null;
  regras: string[];
}

/** O que você escreve no seu perfil da comunidade. */
export interface MeuPerfil {
  linha: string;
  sobre: string;
  temas: string[];
  trajetoria: Cargo[];
  momento: Momento | null;
  mostrarCertificados: boolean;
}

/** GET /api/portal/comunidade: a comunidade, você e o que você segue. */
interface Inicio {
  comunidade: Comunidade;
  /** Nulo para a equipe do painel. */
  voce: Membro | null;
  aceitouRegras: boolean;
  /** A equipe do painel só lê. */
  somenteLeitura: boolean;
  /** Os conteúdos que você segue, o mais recente primeiro. */
  conteudosQueSigo: string[];
  sugestoesDispensadas: string[];
  meuPerfil: MeuPerfil | null;
  desde: string | null;
}

/** As conversas de um conteúdo nesta comunidade. lideres: quantos estão fazendo (só a partir de 5). */
export interface InfoDoConteudo {
  /** A que quem ensina escreveu no painel (conteudo.pergunta_para_comecar); nula: a tela usa a geral. */
  perguntaParaComecar: string | null;
  lideres: number | null;
  rostos: Membro[];
  conversas: number;
  semResposta: number;
}

export interface CertificadoDoPerfil {
  conteudo: string;
  nome: string;
  emitidoEm: string;
}

/** Uma resposta de alguém e a conversa em que ela está (a atividade do perfil). */
export interface RespostaNaConversa {
  post: PostResumo;
  resposta: Resposta;
}

export interface PerfilDoLider {
  membro: Membro;
  desde: string;
  sobre: string;
  temas: string[];
  trajetoria: Cargo[];
  certificados: CertificadoDoPerfil[] | null;
  conversas: PostResumo[];
  respostas: RespostaNaConversa[];
}

/** Uma dúvida que o mentor respondeu numa aula dele (sem o nome de quem perguntou). */
export interface DuvidaRespondida {
  id: string;
  pergunta: string;
  resposta: string;
  respondidaEm: string;
  /** Quantos marcaram "Resolveu minha dúvida". */
  resolveu: number;
  conteudo: string;
  conteudoNome: string;
  aula: string;
  aulaNome: string;
}

/** GET /mentores/{id}: o que a página de um mentor mostra além do catálogo. */
export interface PaginaDoMentor {
  /** O mentor entra na plataforma e recebe as perguntas das aulas dele. */
  responde: boolean;
  /** Você é este mentor. */
  suaPagina: boolean;
  /** As que mais resolveram antes. */
  duvidas: DuvidaRespondida[];
  /** O que ele faz na comunidade (nulo: sem acesso, bloqueado, escondido ou denunciado por você). */
  perfil: PerfilDoLider | null;
}

export interface PaginaDoMural {
  posts: PostResumo[];
  /** Só na 1ª página do mural inteiro: as conversas em alta que estavam mais para baixo. */
  emAlta: PostResumo[];
  /** De onde vem a próxima página (nulo: acabou). */
  cursor: string | null;
}

export interface PedidoDoMural {
  filtro?: FiltroDoMural | null;
  conteudo?: string | null;
  aba?: 'sem-resposta' | null;
  antes?: string | null;
  limite?: number;
}

export interface ConversaAchadaNaApi {
  post: PostResumo;
  trecho: string;
  respostaId: string | null;
}

/** GET /busca: os líderes e as conversas (os conteúdos a tela busca no catálogo). */
export interface BuscaNaApi {
  lideres: Membro[];
  conversas: ConversaAchadaNaApi[];
  totais: { lideres: number; conversas: number };
}

/** O que uma ação devolve: nulo quando deu certo, ou o que deu errado (para mostrar na tela). */
export type Falha = string | null;

/** Como terminou a leitura de uma conversa: lida, não está mais aqui (apagada ou de outra comunidade) ou a falha. */
export type LeituraDaConversa = 'ok' | 'sumiu' | { erro: string };

/** Como uma conversa saiu do mural: você excluiu, ou ela não está mais aqui (404). */
export type Sumico = 'excluida' | 'sumiu';

interface Reacao {
  total: number;
  reagiu: boolean;
}

const VAZIA: Comunidade = {
  chave: '',
  titulo: 'Comunidade',
  quemLe: '',
  lideres: null,
  ativos: null,
  regras: [],
};

// falhaDe e situacaoDe moram em falhas-da-comunidade.ts (o painel usa também); as telas do portal importam daqui.
export { falhaDe, situacaoDe };

/** O que a moderação decide: o que se denuncia na comunidade e as mensagens (sem o texto delas). */
export type AlvoDaModeracao = AlvoDaDenuncia | 'mensagens';

/** Quem você bloqueou (GET /bloqueios) e desde quando. */
export interface PessoaBloqueada {
  membro: Membro;
  desde: string;
}

/** A contestação de quem teve algo removido. situacao: aberta, restaurado ou mantido. */
export interface ContestacaoDoAutor {
  argumento: string;
  criadaEm: string;
  situacao: string;
  decididaEm: string | null;
}

/**
 * Uma decisão da moderação sobre algo seu (GET /moderacao/{id}, a página do aviso do sino): o trecho do que foi
 * denunciado, o motivo, a decisão (situacao: aberta, mantido ou removido) e até quando dá para contestar.
 */
export interface DecisaoDaModeracao {
  id: string;
  alvo: AlvoDaModeracao;
  /** O começo do que foi denunciado (as mensagens não se repetem aqui). */
  trecho: string | null;
  motivo: string;
  motivoNome?: string | null;
  /** O que a equipe contou, além do motivo (nula: nada). */
  explicacao?: string | null;
  situacao: string;
  decididaEm: string | null;
  contestavelAte: string | null;
  contestacao: ContestacaoDoAutor | null;
  /** Só nas mensagens: até quando a equipe as pausou (o ano 9999 é "até a equipe liberar"). */
  pausadaAte?: string | null;
  /** Só nas mensagens: quando a equipe acabou com a pausa antes do prazo. */
  liberadaEm?: string | null;
  /** Só nas mensagens: até quando outra decisão ainda as segura, depois desta (nula: nenhuma). */
  outraPausaAte?: string | null;
}

const enc = encodeURIComponent;

/** As respostas com uma delas trocada (em qualquer um dos dois níveis). */
function trocarResposta(
  lista: Resposta[],
  id: string,
  f: (r: Resposta) => Partial<Resposta>,
): Resposta[] {
  return lista.map((r) =>
    r.id === id
      ? { ...r, ...f(r) }
      : r.respostas?.length
        ? { ...r, respostas: trocarResposta(r.respostas, id, f) }
        : r,
  );
}

function acharResposta(lista: Resposta[], id: string): Resposta | null {
  for (const r of lista) {
    if (r.id === id) return r;
    const filha = acharResposta(r.respostas ?? [], id);
    if (filha) return filha;
  }
  return null;
}

function tirarResposta(lista: Resposta[], id: string): Resposta[] {
  return lista
    .filter((r) => r.id !== id)
    .map((r) => (r.respostas?.length ? { ...r, respostas: tirarResposta(r.respostas, id) } : r));
}

function contarComFilhas(r: Resposta): number {
  return 1 + (r.respostas ?? []).reduce((n, f) => n + contarComFilhas(f), 0);
}

/**
 * A Comunidade do Portal do Líder (/api/portal/comunidade): a comunidade de todos os líderes, você, as
 * regras, o que você segue e as conversas que já passaram pela tela (o mural, a janela e a página de cada conversa
 * leem do mesmo lugar: marcar "Ajudou" numa atualiza a outra). As páginas da comunidade chamam `carregar()` pela
 * moldura. A equipe do painel só lê.
 */
@Service()
export class ComunidadeDoPortal {
  private readonly http = inject(HttpClient);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly portal = inject(PortalEstado);

  private readonly inicio = signal<Inicio | null>(null);
  readonly carregando = signal(false);
  /** A falha da primeira leitura (com ela, a página mostra o "Tentar de novo"). */
  readonly erro = signal<string | null>(null);
  /** A conta não é de um líder nem da equipe do painel: a comunidade não abre para ela. */
  readonly semAcesso = signal<string | null>(null);
  private pedido: Promise<void> | null = null;

  /** O que o leitor de tela ouve depois de uma ação que tira algo da tela (a conversa excluída). */
  readonly anuncio = signal('');

  /** Muda quando o que aparece para você mudou (um bloqueio): as páginas leem tudo de novo. */
  readonly versao = signal(0);

  readonly pronta = computed(() => this.inicio() !== null);
  readonly comunidade = computed(() => this.inicio()?.comunidade ?? VAZIA);
  readonly voce = computed(() => this.inicio()?.voce ?? null);
  readonly somenteLeitura = computed(() => this.inicio()?.somenteLeitura ?? false);
  readonly aceitouRegras = computed(() => this.inicio()?.aceitouRegras ?? false);
  /** Na primeira visita, as boas-vindas aparecem até você aceitar as regras. */
  readonly boasVindas = computed(
    () => this.pronta() && !this.aceitouRegras() && !this.somenteLeitura(),
  );
  /** Escrever, responder, reagir e seguir: só quem é da comunidade e aceitou as regras (a equipe só lê). */
  readonly podeEscrever = computed(
    () => this.pronta() && this.aceitouRegras() && !this.somenteLeitura() && !!this.voce(),
  );
  /** Denunciar e bloquear: todo líder e todo mentor, mesmo antes de aceitar as regras (a equipe modera pelo painel). */
  readonly podeDenunciar = computed(() => this.pronta() && !this.somenteLeitura() && !!this.voce());
  readonly meuPerfil = computed(() => this.inicio()?.meuPerfil ?? null);
  /** Quando você entrou na comunidade (ISO). */
  readonly desde = computed(() => this.inicio()?.desde ?? null);
  readonly sugestoesDispensadas = computed<ReadonlySet<string>>(
    () => new Set(this.inicio()?.sugestoesDispensadas ?? []),
  );
  private readonly seguidos = computed(() => this.inicio()?.conteudosQueSigo ?? []);

  /** A sua foto pequena: a do Meu perfil, que muda na hora quando você a troca (a do mentor é a do cadastro dele). */
  readonly fotoDeVoce = computed(() =>
    this.voce()?.mentor
      ? (this.voce()?.foto ?? null)
      : (this.conta.pessoa()?.foto ?? this.voce()?.foto ?? null),
  );

  ehVoce(m: Pick<Membro, 'codigo'> | null | undefined): boolean {
    const eu = this.voce();
    return !!m && !!eu && m.codigo === eu.codigo;
  }

  /** A foto de um líder nos avatares (a sua, a do Meu perfil). */
  fotoDe(m: Membro): string | null {
    return this.ehVoce(m) ? this.fotoDeVoce() : m.foto;
  }

  // ——— A comunidade ———

  /**
   * Lê a comunidade. Sem `forcar`, só a primeira vez (ou depois de uma falha). Com `forcar` e uma leitura no caminho,
   * lê de novo quando ela termina.
   */
  carregar(forcar = false): Promise<void> {
    if (this.pedido) return forcar ? this.pedido.then(() => this.carregar(true)) : this.pedido;
    if (!forcar && this.inicio()) return Promise.resolve();
    this.carregando.set(true);
    this.pedido = firstValueFrom(this.http.get<Inicio>(API, { params: this.parametros() }))
      .then((i) => {
        this.inicio.set(i);
        this.erro.set(null);
        this.semAcesso.set(null);
      })
      .catch((e: unknown) => {
        if (situacaoDe(e) === 403) {
          this.semAcesso.set(falhaDe(e, 'A comunidade é dos líderes, dos mentores e da equipe.'));
        } else {
          this.erro.set(
            falhaDe(
              e,
              'Não deu para abrir a comunidade agora. Confira a internet e tente de novo.',
            ),
          );
        }
      })
      .finally(() => {
        this.carregando.set(false);
        this.pedido = null;
      });
    return this.pedido;
  }

  /** Aceita as regras da primeira visita: daí em diante você lê e escreve. */
  async aceitarRegras(): Promise<Falha> {
    try {
      this.inicio.set(await firstValueFrom(this.http.post<Inicio>(`${API}/regras`, {})));
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para entrar agora. Confira a internet e tente de novo.');
    }
  }

  /** Os parâmetros de uma leitura. */
  parametros(extra: Record<string, string | number | null | undefined> = {}): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(extra)) {
      if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
    }
    return p;
  }

  // ——— Os conteúdos (do catálogo) ———

  /** O catálogo já chegou (ou falhou): dá para saber se um ?conteudo= existe. */
  readonly catalogoPronto = computed(() => this.catalogo.carregado() || this.catalogo.erro());

  /** Os conteúdos publicados que têm aulas: os que um post pode citar. A busca do Escrever (CatalogoService.buscar) usa a mesma regra. */
  readonly conteudos = computed<ConteudoLigado[]>(() =>
    this.catalogo
      .disponiveis()
      .filter((t) => t.modulos?.some((m) => m.aulas.length))
      .map((t) => ({
        titulo: t,
        aula: t.modulos!.flatMap((m) => m.aulas)[0],
        mentor: t.mentores.length ? this.catalogo.mentor(t.mentores[0]) : null,
      })),
  );
  private readonly conteudosPorId = computed(
    () => new Map(this.conteudos().map((c) => [c.titulo.id, c])),
  );

  /** O conteúdo de um post (o id do catálogo), se ele ainda está publicado. */
  conteudo(id: string | null | undefined): ConteudoLigado | null {
    return id ? (this.conteudosPorId().get(id) ?? null) : null;
  }

  /** Os conteúdos que você começou ou terminou, do mais recente ao mais antigo. */
  readonly meusConteudos = computed<ConteudoLigado[]>(() => {
    const progresso = this.portal.progresso();
    return Object.keys(progresso)
      .sort((a, b) => progresso[b].quando - progresso[a].quando)
      .map((id) => this.conteudo(id))
      .filter((c): c is ConteudoLigado => !!c);
  });

  /** Os conteúdos que você segue (o "Seguir" no alto das conversas de cada um), o mais recente primeiro. */
  readonly conteudosQueSigo = computed(() =>
    this.seguidos()
      .map((id) => this.conteudo(id))
      .filter((c): c is ConteudoLigado => !!c),
  );

  seguindoRoda(id: string): boolean {
    return this.seguidos().includes(id);
  }

  /** Segue (ou deixa de seguir) as conversas de um conteúdo: muda na hora e volta atrás se o servidor recusar. */
  async alternarSeguirRoda(id: string): Promise<Falha> {
    const seguindo = !this.seguindoRoda(id);
    const antes = this.seguidos();
    this.mudarInicio((i) => ({
      ...i,
      conteudosQueSigo: seguindo
        ? [id, ...antes.filter((x) => x !== id)]
        : antes.filter((x) => x !== id),
    }));
    try {
      const r = await firstValueFrom(
        this.http.put<{ conteudosQueSigo: string[] }>(`${API}/conteudos/${enc(id)}/seguir`, {
          seguindo,
        }),
      );
      this.mudarInicio((i) => ({ ...i, conteudosQueSigo: r.conteudosQueSigo }));
      return null;
    } catch (e) {
      this.mudarInicio((i) => ({ ...i, conteudosQueSigo: antes }));
      return falhaDe(e, 'Não deu para seguir agora. Confira a internet e tente de novo.');
    }
  }

  /** "Não sugerir este conteúdo" (ou o "Desfazer"). */
  async dispensarSugestao(id: string, dispensada = true): Promise<Falha> {
    const antes = this.inicio()?.sugestoesDispensadas ?? [];
    const lista = dispensada
      ? [...antes.filter((x) => x !== id), id]
      : antes.filter((x) => x !== id);
    this.mudarInicio((i) => ({ ...i, sugestoesDispensadas: lista }));
    try {
      const r = await firstValueFrom(
        this.http.put<{ sugestoesDispensadas: string[] }>(`${API}/sugestoes/${enc(id)}`, {
          dispensada,
        }),
      );
      this.mudarInicio((i) => ({ ...i, sugestoesDispensadas: r.sugestoesDispensadas }));
      return null;
    } catch (e) {
      this.mudarInicio((i) => ({ ...i, sugestoesDispensadas: antes }));
      return falhaDe(e, 'Não deu para guardar a sua escolha agora. Tente de novo.');
    }
  }

  // ——— As conversas de cada conteúdo ———

  private readonly infos = signal<ReadonlyMap<string, InfoDoConteudo>>(new Map());
  private readonly pedidosDeInfo = new Set<string>();
  private readonly infosComFalha = new Set<string>();

  /**
   * A pergunta para começar, quantos líderes estão fazendo, os rostos e as contagens das conversas de um conteúdo.
   * Nulo enquanto chega: a primeira leitura pede ao servidor (uma vez por conteúdo).
   */
  infoDe(id: string | null | undefined): InfoDoConteudo | null {
    if (!id) return null;
    const info = this.infos().get(id);
    if (!info && !this.pedidosDeInfo.has(id) && !this.infosComFalha.has(id)) {
      this.pedidosDeInfo.add(id);
      queueMicrotask(() => void this.lerInfo(id));
    }
    return info ?? null;
  }

  /** Lê de novo as contagens de um conteúdo (depois de publicar, responder ou excluir), sem tirar as de antes da tela. */
  atualizarInfo(id: string | null | undefined): void {
    if (!id) return;
    this.infosComFalha.delete(id);
    if (this.pedidosDeInfo.has(id)) return;
    this.pedidosDeInfo.add(id);
    void this.lerInfo(id);
  }

  private async lerInfo(id: string): Promise<void> {
    try {
      const info = await firstValueFrom(
        this.http.get<InfoDoConteudo>(`${API}/conteudos/${enc(id)}`, {
          params: this.parametros(),
        }),
      );
      // A pergunta em branco vale como nenhuma: a tela usa a geral (PERGUNTA_PARA_COMECAR).
      const pergunta = info.perguntaParaComecar?.trim() || null;
      this.infos.update((m) =>
        new Map(m).set(id, { ...info, perguntaParaComecar: pergunta, rostos: info.rostos ?? [] }),
      );
    } catch {
      this.infosComFalha.add(id);
    } finally {
      this.pedidosDeInfo.delete(id);
    }
  }

  // ——— As conversas ———

  /** Os posts que já passaram pela tela (o mural, a busca, o perfil), pelo id. */
  private readonly resumos = signal<ReadonlyMap<string, PostResumo>>(new Map());
  /** As conversas abertas, com as respostas. */
  private readonly completas = signal<ReadonlyMap<string, Post>>(new Map());
  private readonly sumicos = signal<ReadonlyMap<string, Sumico>>(new Map());
  private readonly emVoo = new Set<string>();

  /** Guarda os posts que chegaram (o mural e as janelas leem daqui). */
  guardar(posts: readonly PostResumo[]): void {
    if (!posts.length) return;
    this.resumos.update((m) => {
      const n = new Map(m);
      for (const p of posts) n.set(p.id, p);
      return n;
    });
  }

  /** O post como está agora (nulo se ele não passou pela tela, se você o excluiu ou se não está mais aqui). */
  post(id: string | null | undefined): PostResumo | null {
    if (!id || this.sumicos().has(id)) return null;
    return this.resumos().get(id) ?? this.completas().get(id) ?? null;
  }

  /** A conversa com as respostas, se já foi lida. */
  conversa(id: string | null | undefined): Post | null {
    if (!id || this.sumicos().has(id)) return null;
    return this.completas().get(id) ?? null;
  }

  /** Por que a conversa saiu (você excluiu, ou ela não está mais aqui), ou nulo. */
  sumico(id: string | null | undefined): Sumico | null {
    return id ? (this.sumicos().get(id) ?? null) : null;
  }

  /** O mural, uma página por vez (?filtro, ?conteudo, ?aba e o cursor da página anterior). */
  async lerMural(pedido: PedidoDoMural): Promise<PaginaDoMural> {
    const r = await firstValueFrom(
      this.http.get<Partial<PaginaDoMural>>(`${API}/mural`, {
        params: this.parametros({
          filtro: pedido.filtro,
          conteudo: pedido.conteudo,
          aba: pedido.aba,
          antes: pedido.antes,
          limite: pedido.limite ?? 6,
        }),
      }),
    );
    const pagina: PaginaDoMural = {
      posts: r.posts ?? [],
      emAlta: r.emAlta ?? [],
      cursor: r.cursor ?? null,
    };
    this.guardar([...pagina.posts, ...pagina.emAlta]);
    return pagina;
  }

  /** Lê a conversa com as respostas (a janela e a página mostram o que já têm enquanto ela chega). */
  async carregarConversa(id: string): Promise<LeituraDaConversa> {
    try {
      const p = await firstValueFrom(
        this.http.get<Post>(`${API}/posts/${enc(id)}`, { params: this.parametros() }),
      );
      const conversa: Post = { ...p, lista: p.lista ?? [] };
      this.completas.update((m) => new Map(m).set(id, conversa));
      this.resumos.update((m) => new Map(m).set(id, conversa));
      if (this.sumicos().get(id) === 'sumiu') {
        this.sumicos.update((m) => {
          const n = new Map(m);
          n.delete(id);
          return n;
        });
      }
      return 'ok';
    } catch (e) {
      if (situacaoDe(e) === 404) {
        this.sumicos.update((m) => new Map(m).set(id, 'sumiu'));
        return 'sumiu';
      }
      return {
        erro: falhaDe(
          e,
          'Não deu para abrir a conversa agora. Confira a internet e tente de novo.',
        ),
      };
    }
  }

  /** Publica no mural (com o conteúdo de que o post fala, se houver). */
  async publicar(
    texto: string,
    conteudo: string | null,
  ): Promise<{ post: PostResumo } | { erro: string }> {
    try {
      const p = await firstValueFrom(
        this.http.post<PostResumo>(`${API}/posts`, { texto, conteudo }),
      );
      this.guardar([p]);
      this.atualizarInfo(conteudo);
      return { post: p };
    } catch (e) {
      // O conteúdo que saiu do catálogo vem em campos.conteudo (422): a mensagem diz para escolher outro.
      return {
        erro: falhaDe(
          e,
          'Não deu para publicar agora. O seu texto continua aqui: tente de novo.',
          'conteudo',
        ),
      };
    }
  }

  /** Exclui o seu post: ele some para todos. */
  async excluirPost(id: string): Promise<Falha> {
    const conteudo = this.post(id)?.conteudo ?? null;
    try {
      await firstValueFrom(this.http.delete(`${API}/posts/${enc(id)}`));
      this.sumicos.update((m) => new Map(m).set(id, 'excluida'));
      this.atualizarInfo(conteudo);
      this.anuncio.set('Sua conversa foi excluída.');
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para excluir agora. Confira a internet e tente de novo.');
    }
  }

  /** Responde à conversa ou, com naResposta, a uma resposta dela (fica embaixo dela, no segundo nível). */
  async responder(
    postId: string,
    texto: string,
    naResposta?: string,
  ): Promise<{ resposta: Resposta } | { erro: string }> {
    try {
      const r = await firstValueFrom(
        this.http.post<Resposta>(`${API}/posts/${enc(postId)}/respostas`, {
          texto,
          naResposta: naResposta ?? null,
        }),
      );
      const nova: Resposta = { ...r, respostas: r.respostas ?? [] };
      this.mudarLista(postId, (lista) =>
        naResposta && lista.some((x) => x.id === naResposta)
          ? lista.map((x) =>
              x.id === naResposta ? { ...x, respostas: [...(x.respostas ?? []), nova] } : x,
            )
          : [...lista, nova],
      );
      this.mudarPost(postId, (p) => ({ respostas: p.respostas + 1, seguindo: true }));
      this.atualizarInfo(this.post(postId)?.conteudo);
      return { resposta: nova };
    } catch (e) {
      return {
        erro: falhaDe(
          e,
          'Não deu para enviar a resposta. O texto continua no campo: tente de novo.',
        ),
      };
    }
  }

  /** Exclui a sua resposta (e a conversa é lida de novo, para as contagens baterem com o servidor). */
  async excluirResposta(postId: string, respostaId: string): Promise<Falha> {
    try {
      await firstValueFrom(this.http.delete(`${API}/respostas/${enc(respostaId)}`));
      const achada = acharResposta(this.conversa(postId)?.lista ?? [], respostaId);
      const tiradas = achada ? contarComFilhas(achada) : 1;
      this.mudarLista(postId, (lista) => tirarResposta(lista, respostaId));
      this.mudarPost(postId, (p) => ({ respostas: Math.max(0, p.respostas - tiradas) }));
      this.atualizarInfo(this.post(postId)?.conteudo);
      void this.carregarConversa(postId);
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para excluir agora. Confira a internet e tente de novo.');
    }
  }

  /** "Ajudou" (ou "Apoio", no ritual) no post: muda na hora e volta atrás se o servidor recusar. */
  async reagirAoPost(id: string): Promise<Falha> {
    const p = this.post(id);
    const chave = `post:${id}`;
    if (!p || this.emVoo.has(chave)) return null;
    this.emVoo.add(chave);
    const ritual = p.tipo === 'ritual';
    const contagem = (total: number): Partial<PostResumo> =>
      ritual ? { apoio: total } : { ajudou: total };
    const ligado = !p.reagiu;
    const antes = { reagiu: p.reagiu, ...contagem(ritual ? p.apoio : p.ajudou) };
    this.mudarPost(id, (x) => ({
      reagiu: ligado,
      ...contagem(Math.max(0, (ritual ? x.apoio : x.ajudou) + (ligado ? 1 : -1))),
    }));
    try {
      const r = await firstValueFrom(
        this.http.put<Reacao>(`${API}/reacoes`, { alvo: 'post', id, ligado }),
      );
      this.mudarPost(id, () => ({ reagiu: r.reagiu, ...contagem(r.total) }));
      return null;
    } catch (e) {
      this.mudarPost(id, () => antes);
      return falhaDe(e, 'Não deu para marcar agora. Confira a internet e tente de novo.');
    } finally {
      this.emVoo.delete(chave);
    }
  }

  /** "Ajudou" numa resposta. */
  async reagirAResposta(postId: string, resposta: Resposta): Promise<Falha> {
    const chave = `resposta:${resposta.id}`;
    if (this.emVoo.has(chave)) return null;
    this.emVoo.add(chave);
    const ligado = !resposta.reagiu;
    const antes = { reagiu: resposta.reagiu, ajudou: resposta.ajudou };
    const trocar = (f: (r: Resposta) => Partial<Resposta>) =>
      this.mudarLista(postId, (lista) => trocarResposta(lista, resposta.id, f));
    trocar((r) => ({ reagiu: ligado, ajudou: Math.max(0, r.ajudou + (ligado ? 1 : -1)) }));
    try {
      const r = await firstValueFrom(
        this.http.put<Reacao>(`${API}/reacoes`, { alvo: 'resposta', id: resposta.id, ligado }),
      );
      trocar(() => ({ reagiu: r.reagiu, ajudou: r.total }));
      return null;
    } catch (e) {
      trocar(() => antes);
      return falhaDe(e, 'Não deu para marcar agora. Confira a internet e tente de novo.');
    } finally {
      this.emVoo.delete(chave);
    }
  }

  /** Segue (ou deixa de seguir) a conversa: as respostas novas chegam no sino. */
  async alternarSeguir(id: string): Promise<Falha> {
    const p = this.post(id);
    if (!p) return null;
    const seguindo = !p.seguindo;
    this.mudarPost(id, () => ({ seguindo }));
    try {
      const r = await firstValueFrom(
        this.http.put<{ seguindo: boolean }>(`${API}/posts/${enc(id)}/seguir`, { seguindo }),
      );
      this.mudarPost(id, () => ({ seguindo: r.seguindo }));
      return null;
    } catch (e) {
      this.mudarPost(id, () => ({ seguindo: !seguindo }));
      return falhaDe(
        e,
        'Não deu para seguir a conversa agora. Confira a internet e tente de novo.',
      );
    }
  }

  // ——— Os perfis ———

  private readonly perfis = new Map<
    string,
    { quando: number; pedido: Promise<PerfilDoLider | null> }
  >();

  /**
   * O perfil de um líder desta comunidade, com a atividade dele. Nulo quando ele não aparece para você (404: outra
   * comunidade, saiu, escondido ou denunciado por você); as outras falhas rejeitam. O título da aba e a página dividem
   * a mesma leitura quando uma vem logo depois da outra.
   */
  lerPerfil(codigo: string): Promise<PerfilDoLider | null> {
    const recente = this.perfis.get(codigo);
    if (recente && Date.now() - recente.quando < PERFIL_RECENTE) return recente.pedido;
    const pedido = firstValueFrom(
      this.http.get<PerfilDoLider>(`${API}/lideres/${enc(codigo)}`, { params: this.parametros() }),
    ).then(
      (p) => {
        this.guardar([...p.conversas, ...p.respostas.map((r) => r.post)]);
        return p;
      },
      (e: unknown) => {
        this.perfis.delete(codigo);
        if (situacaoDe(e) === 404) return null;
        throw e;
      },
    );
    this.perfis.set(codigo, { quando: Date.now(), pedido });
    return pedido;
  }

  /** Você bloqueou ou desbloqueou alguém: o perfil sai da memória e a página aberta lê tudo de novo, já sem (ou com) ele. */
  mudouOBloqueio(codigo: string): void {
    this.perfis.delete(codigo);
    this.versao.update((v) => v + 1);
  }

  /** Quem você bloqueou, o mais novo primeiro (bloquear e desbloquear ficam em MensagensDoPortal). */
  lerBloqueios(): Promise<PessoaBloqueada[]> {
    return firstValueFrom(this.http.get<PessoaBloqueada[]>(`${API}/bloqueios`));
  }

  /** O que já veio de cada mentor: voltar para a página dele mostra na hora, e a leitura nova entra por cima. */
  private readonly paginasDosMentores = new Map<string, PaginaDoMentor>();

  /** A página do mentor como veio da última vez (nula: ainda não leu). */
  mentorLido(id: string): PaginaDoMentor | null {
    return this.paginasDosMentores.get(id) ?? null;
  }

  /** As dúvidas que o mentor respondeu nas aulas e o que ele faz na comunidade (o id é o do cadastro dele). */
  async lerMentor(id: string): Promise<PaginaDoMentor> {
    const p = await firstValueFrom(
      this.http.get<PaginaDoMentor>(`${API}/mentores/${enc(id)}`, { params: this.parametros() }),
    );
    if (p.perfil) this.guardar([...p.perfil.conversas, ...p.perfil.respostas.map((r) => r.post)]);
    this.paginasDosMentores.set(id, p);
    return p;
  }

  /** Alguns líderes da comunidade, ao acaso (o "Mais líderes"), sem você. */
  lerSugeridos(quantos = 4): Promise<Membro[]> {
    return firstValueFrom(
      this.http.get<Membro[]>(`${API}/lideres`, {
        params: this.parametros({ sugeridos: quantos }),
      }),
    );
  }

  /** Salva o que você escreve no seu perfil (e se os seus certificados aparecem). */
  async salvarPerfil(perfil: MeuPerfil): Promise<Falha> {
    try {
      const inicio = await firstValueFrom(
        this.http.put<Inicio>(`${API}/perfil`, {
          ...perfil,
          trajetoria: perfil.trajetoria.map((c) => ({
            cargo: c.cargo,
            inicio: c.inicio,
            fim: c.fim ?? null,
            detalhe: c.detalhe ?? null,
          })),
        }),
      );
      this.inicio.set(inicio);
      const eu = inicio.voce?.codigo;
      if (eu) this.perfis.delete(eu);
      return null;
    } catch (e) {
      return falhaDe(
        e,
        'Não deu para salvar agora. O que você escreveu continua aqui: tente de novo.',
      );
    }
  }

  // ——— Denúncias ———

  /** O que você denunciou nesta visita (alvo:id → motivo): some para você na hora, antes de o servidor ler de novo. */
  private readonly denunciados = signal<ReadonlyMap<string, MotivoDaDenuncia>>(new Map());

  /** O motivo com que você denunciou este post, resposta, pergunta ou perfil agora há pouco (nulo: não denunciou). */
  denuncia(alvo: AlvoDaDenuncia, id: string | null | undefined): MotivoDaDenuncia | null {
    return id ? (this.denunciados().get(`${alvo}:${id}`) ?? null) : null;
  }

  /**
   * Denuncia um post, uma resposta, a pergunta de uma aula ou um perfil (POST /denuncias). Deu certo: o alvo some para você na
   * hora (o servidor também deixa de mandá-lo para você), e a decisão chega no sino. Ninguém fica sabendo quem denunciou.
   */
  async denunciar(
    alvo: AlvoDaDenuncia,
    id: string,
    motivo: MotivoDaDenuncia,
    nota: string,
  ): Promise<Falha> {
    try {
      await firstValueFrom(
        this.http.post(`${API}/denuncias`, { alvo, id, motivo, nota: nota.trim() || null }),
      );
      this.denunciados.update((m) => new Map(m).set(`${alvo}:${id}`, motivo));
      if (alvo === 'perfil') this.perfis.delete(id);
      return null;
    } catch (e) {
      return falhaDe(
        e,
        'Não deu para enviar a denúncia agora. Confira a internet e tente de novo.',
      );
    }
  }

  // ——— A moderação do que você escreveu ———

  /**
   * Uma decisão da moderação sobre algo seu (a página do aviso "Removemos uma publicação sua"). Nula quando ela não
   * existe ou não é sua (404 ou 403); as outras falhas rejeitam.
   */
  async lerModeracao(id: string): Promise<DecisaoDaModeracao | null> {
    try {
      return await firstValueFrom(this.http.get<DecisaoDaModeracao>(`${API}/moderacao/${enc(id)}`));
    } catch (e) {
      const status = situacaoDe(e);
      if (status === 404 || status === 403) return null;
      throw e;
    }
  }

  /** Contesta a remoção (só quem escreveu, em até 30 dias): alguém da plataforma responde em até 24 horas. */
  async contestar(denuncia: string, argumento: string): Promise<Falha> {
    try {
      await firstValueFrom(this.http.post(`${API}/contestacoes`, { denuncia, argumento }));
      return null;
    } catch (e) {
      return falhaDe(
        e,
        'Não deu para enviar a contestação agora. O texto continua no campo: tente de novo.',
        'argumento',
      );
    }
  }

  // ——— Para escrever ———

  /** O texto da janela de escrever fechada sem publicar: volta quando você abre de novo. */
  readonly rascunho = signal('');

  private mudarInicio(f: (i: Inicio) => Inicio): void {
    const i = this.inicio();
    if (i) this.inicio.set(f(i));
  }

  private mudarPost(id: string, f: (p: PostResumo) => Partial<PostResumo>): void {
    this.resumos.update((m) => {
      const p = m.get(id);
      return p ? new Map(m).set(id, { ...p, ...f(p) }) : m;
    });
    this.completas.update((m) => {
      const p = m.get(id);
      return p ? new Map(m).set(id, { ...p, ...f(p) }) : m;
    });
  }

  private mudarLista(postId: string, f: (lista: Resposta[]) => Resposta[]): void {
    this.completas.update((m) => {
      const p = m.get(postId);
      return p ? new Map(m).set(postId, { ...p, lista: f(p.lista) }) : m;
    });
  }
}
