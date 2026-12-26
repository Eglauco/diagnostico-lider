import { httpResource } from '@angular/common/http';
import { computed, inject, linkedSignal, Service, Signal, signal } from '@angular/core';

import { normalizar } from '../catalogo';
import { ContaPortal } from '../conta/conta-portal';
import { destacar, Pedaco, posicoes, termosDe } from '../texto-achado';
import { API_DA_COMUNIDADE, BuscaNaApi, ComunidadeDoPortal } from './comunidade-do-portal';
import { ConteudoLigado, Membro, PostResumo, TIPOS } from './dados-da-comunidade';

export interface LiderAchado {
  membro: Membro;
  voce: boolean;
  nome: Pedaco[];
  linha: Pedaco[];
}

export interface RodaAchada {
  conteudo: ConteudoLigado;
  nome: Pedaco[];
  pontos: number;
}

export interface ConversaAchada {
  post: PostResumo;
  /** A resposta em que o termo apareceu (a conversa abre nela), ou nula quando foi no próprio post. */
  respostaId: string | null;
  autor: string;
  /** "Sobre Feedback que move" ou "No mural". */
  onde: string;
  trecho: Pedaco[];
}

export type TipoDeResultado = 'lideres' | 'conteudos' | 'conversas';

export interface Resultados {
  lideres: LiderAchado[];
  conteudos: RodaAchada[];
  conversas: ConversaAchada[];
  /** Quantos de cada tipo existem (o servidor pode mandar só os primeiros). */
  totais: Record<TipoDeResultado, number>;
  total: number;
}

/** Uma busca em andamento: o que já chegou, se ainda está chegando e a falha do servidor. */
export interface BuscaViva {
  resultados: Signal<Resultados>;
  carregando: Signal<boolean>;
  erro: Signal<string | null>;
}

/** O que você abriu por último: um perfil (com o nome, a cor e a foto de quando você viu) ou uma roda. */
export type Visto =
  | {
      tipo: 'lider';
      id: string;
      nome: string;
      cor: string;
      foto: string | null;
      foco?: string | null;
    }
  | { tipo: 'roda'; id: string };

/** Abaixo disso, a busca ainda não procura: mostra os recentes. */
export const MINIMO = 2;
const RECENTES = 5;
const VISTOS = 6;
const CHAVE = 'comunidade-busca';
const NADA: Resultados = {
  lideres: [],
  conteudos: [],
  conversas: [],
  totais: { lideres: 0, conteudos: 0, conversas: 0 },
  total: 0,
};

/**
 * A busca da Comunidade: líderes e conversas vêm do servidor (GET /busca, que só procura dentro da sua comunidade, sem
 * ligar para acentos nem maiúsculas, com todas as palavras); as rodas de conteúdo, do catálogo (pelo nome, por quem
 * ensina e pelos temas). Guarda as suas buscas recentes e o que você abriu por último, nesta aba e só para a sua conta
 * (quem entra depois no mesmo aparelho não vê o que você buscou nem os perfis que abriu).
 */
@Service()
export class BuscaNaComunidade {
  private readonly estado = inject(ComunidadeDoPortal);

  /** O que está no campo agora (o mesmo no campo do computador e na busca de tela cheia do celular). */
  readonly termo = signal('');

  private readonly conta = inject(ContaPortal);
  /** De quem são os recentes: trocar de conta na mesma aba recomeça a lista. */
  private readonly dono = computed(() => this.conta.pessoa()?.email.toLowerCase() ?? null);
  private readonly guardado = computed(() => lerGuardado(this.dono()));
  readonly recentes = linkedSignal(() => this.guardado().recentes);
  private readonly vistosGuardados = linkedSignal(() => this.guardado().vistos);

  /** O que você abriu por último (sem o seu perfil e sem os conteúdos que saíram do catálogo). */
  readonly vistos = computed(() =>
    this.vistosGuardados()
      .map((v) => {
        if (v.tipo === 'lider') {
          if (this.estado.voce()?.codigo === v.id) return null;
          return { tipo: 'lider' as const, id: v.id, membro: v };
        }
        const c = this.estado.conteudo(v.id);
        return c ? { tipo: 'roda' as const, id: v.id, conteudo: c } : null;
      })
      .filter((v) => v !== null)
      .slice(0, 5),
  );

  registrarBusca(termo: string): void {
    const limpo = termo.trim().replace(/\s+/g, ' ');
    if (normalizar(limpo).length < MINIMO) return;
    this.recentes.update((lista) =>
      [limpo, ...lista.filter((t) => normalizar(t) !== normalizar(limpo))].slice(0, RECENTES),
    );
    this.guardar();
  }

  registrarVisto(visto: Visto): void {
    this.vistosGuardados.update((lista) =>
      [visto, ...lista.filter((v) => v.tipo !== visto.tipo || v.id !== visto.id)].slice(0, VISTOS),
    );
    this.guardar();
  }

  limparRecentes(): void {
    this.recentes.set([]);
    this.vistosGuardados.set([]);
    this.guardar();
  }

  /**
   * Uma busca que acompanha o termo (chame no construtor ou nos campos de um componente): `limite` de cada tipo vem do
   * servidor; o último resultado fica na tela enquanto o próximo chega (a lista não pisca a cada tecla).
   */
  criarBusca(termo: Signal<string>, limite: number): BuscaViva {
    const recurso = httpResource<BuscaNaApi>(() => {
      const q = termo().trim().replace(/\s+/g, ' ');
      if (normalizar(q).length < MINIMO) return undefined;
      this.estado.versao();
      return { url: `${API_DA_COMUNIDADE}/busca`, params: { q, tipo: 'tudo', limite } };
    });
    const valor = linkedSignal<BuscaNaApi | null | undefined, BuscaNaApi | undefined>({
      source: () => (recurso.error() ? null : recurso.hasValue() ? recurso.value() : undefined),
      computation: (novo, anterior) => (novo === null ? undefined : (novo ?? anterior?.value)),
    });
    return {
      resultados: computed(() => this.combinar(termo(), valor())),
      carregando: computed(() => recurso.isLoading()),
      erro: computed(() =>
        recurso.error()
          ? 'Não deu para buscar líderes e conversas agora. Confira a internet e tente de novo.'
          : null,
      ),
    };
  }

  private combinar(termo: string, api: BuscaNaApi | undefined): Resultados {
    const termos = termosDe(termo);
    if (!termos.length || termos.join('').length < MINIMO) return NADA;
    const lideres = (api?.lideres ?? []).map((m) => ({
      membro: m,
      voce: this.estado.ehVoce(m),
      nome: destacar(m.nome, termos),
      linha: destacar(m.linha, termos),
    }));
    const conversas = (api?.conversas ?? []).map((c) => {
      const conteudo = this.estado.conteudo(c.post.conteudo);
      return {
        post: c.post,
        respostaId: c.respostaId,
        autor: c.post.autor?.nome ?? TIPOS[c.post.tipo].rotulo,
        onde: conteudo ? `Sobre ${conteudo.titulo.nome}` : 'No mural',
        trecho: destacar(c.trecho, termos),
      };
    });
    const conteudos = this.buscarRodas(termos);
    const totais = {
      lideres: Math.max(api?.totais?.lideres ?? 0, lideres.length),
      conteudos: conteudos.length,
      conversas: Math.max(api?.totais?.conversas ?? 0, conversas.length),
    };
    return {
      lideres,
      conteudos,
      conversas,
      totais,
      total: totais.lideres + totais.conteudos + totais.conversas,
    };
  }

  // ——— Rodas (no catálogo) ———

  private buscarRodas(termos: string[]): RodaAchada[] {
    const meus = new Set(this.estado.meusConteudos().map((c) => c.titulo.id));
    const achadas: RodaAchada[] = [];
    for (const c of this.estado.conteudos()) {
      const t = c.titulo;
      const pontos = pontuar(
        [
          { peso: 10, texto: t.nome },
          { peso: 6, texto: c.mentor?.nome ?? '' },
          ...t.temas.map((x) => ({ peso: 5, texto: x })),
          { peso: 2, texto: t.resumo ?? '' },
        ],
        termos,
      );
      if (pontos === null) continue;
      achadas.push({
        conteudo: c,
        nome: destacar(t.nome, termos),
        pontos: pontos + (meus.has(t.id) ? 3 : 0),
      });
    }
    return achadas
      .map((x, i) => ({ x, i }))
      .sort((a, b) => b.x.pontos - a.x.pontos || a.i - b.i)
      .map(({ x }) => x);
  }

  private guardar(): void {
    const dono = this.dono();
    if (typeof sessionStorage === 'undefined' || !dono) return;
    sessionStorage.setItem(
      CHAVE,
      JSON.stringify({ dono, recentes: this.recentes(), vistos: this.vistosGuardados() }),
    );
  }
}

interface Campo {
  peso: number;
  texto: string;
}

function contem(texto: string, termo: string): boolean {
  return posicoes(texto, termo).length > 0;
}

/** Nulo se alguma palavra não aparece em nenhum campo; senão, a soma do melhor campo de cada palavra (a exata vale mais). */
function pontuar(campos: Campo[], termos: string[]): number | null {
  const planos = campos.map((c) => ({ peso: c.peso, texto: normalizar(c.texto) }));
  let total = 0;
  for (const t of termos) {
    const exata = Math.max(0, ...planos.filter((c) => c.texto.includes(t)).map((c) => c.peso));
    const melhor =
      exata || Math.max(0, ...planos.filter((c) => contem(c.texto, t)).map((c) => c.peso * 0.8));
    if (!melhor) return null;
    total += melhor;
  }
  return total;
}

/** O texto em pedaços, com as palavras digitadas marcadas, sem ligar para acentos nem maiúsculas. */
/** Os recentes guardados nesta aba, se forem da conta que entrou (os de outra conta não aparecem). */
function lerGuardado(dono: string | null): { recentes: string[]; vistos: Visto[] } {
  try {
    const salvo =
      !dono || typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(CHAVE);
    const dados = salvo
      ? (JSON.parse(salvo) as { dono?: unknown; recentes?: unknown; vistos?: unknown })
      : {};
    if (dados.dono !== dono) return { recentes: [], vistos: [] };
    const recentes = Array.isArray(dados.recentes)
      ? dados.recentes.filter((t): t is string => typeof t === 'string')
      : [];
    const vistos = Array.isArray(dados.vistos) ? dados.vistos.filter(ehVisto) : [];
    return { recentes, vistos };
  } catch {
    return { recentes: [], vistos: [] };
  }
}

function ehVisto(v: unknown): v is Visto {
  if (!v || typeof v !== 'object') return false;
  const x = v as Record<string, unknown>;
  if (typeof x['id'] !== 'string') return false;
  if (x['tipo'] === 'roda') return true;
  return (
    x['tipo'] === 'lider' &&
    typeof x['nome'] === 'string' &&
    typeof x['cor'] === 'string' &&
    (x['foto'] === null || typeof x['foto'] === 'string')
  );
}
