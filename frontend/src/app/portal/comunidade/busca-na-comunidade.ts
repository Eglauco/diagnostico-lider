import { httpResource } from '@angular/common/http';
import { computed, inject, linkedSignal, Service, Signal, signal } from '@angular/core';

import { normalizar } from '../catalogo';
import { ContaPortal } from '../conta/conta-portal';
import { API_DA_COMUNIDADE, BuscaNaApi, ComunidadeDoPortal } from './comunidade-do-portal';
import { ConteudoLigado, Membro, PostResumo, TIPOS } from './dados-da-comunidade';

/** Um pedaço de texto, marcado quando é o que a pessoa digitou. */
export interface Pedaco {
  texto: string;
  marcado: boolean;
}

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
  | { tipo: 'lider'; id: string; nome: string; cor: string; foto: string | null }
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

/** As palavras digitadas, sem acento nem caixa. */
export function termosDe(termo: string): string[] {
  return normalizar(termo).split(/\s+/).filter(Boolean);
}

/**
 * Onde a palavra aparece no texto (os dois já sem acento nem caixa). Sem a palavra exata, vale o começo de uma palavra
 * com a mesma raiz, para o singular achar o plural e o contrário ("difícil" acha "Conversas difíceis", "turnos" acha
 * "turno"): a raiz é a palavra sem as 2 últimas letras (no mínimo 4), e o trecho marcado vai até o fim da palavra.
 */
function posicoes(texto: string, termo: string): [number, number][] {
  const achadas: [number, number][] = [];
  for (let i = texto.indexOf(termo); i >= 0; i = texto.indexOf(termo, i + termo.length))
    achadas.push([i, i + termo.length]);
  if (achadas.length || termo.length < 5) return achadas;
  const raiz = termo.slice(0, Math.max(4, termo.length - 2));
  const palavra = new RegExp(`(?<![\\p{L}\\p{N}])${escapar(raiz)}[\\p{L}\\p{N}]*`, 'gu');
  for (const m of texto.matchAll(palavra)) achadas.push([m.index, m.index + m[0].length]);
  return achadas;
}

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, (c) => '\\' + c);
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

/** Cada letra sem acento nem caixa, uma por uma (o texto plano tem o mesmo tamanho do original). */
function plano(letras: string[]): string {
  return letras.map((l) => normalizar(l).charAt(0) || l).join('');
}

/** O texto em pedaços, com as palavras digitadas marcadas, sem ligar para acentos nem maiúsculas. */
/**
 * O trecho começando perto da primeira palavra achada, para listas que mostram só 2 linhas (o menu da busca): com mais de
 * `antes` letras antes dela, o começo vira "…" e o corte cai num espaço. Sem palavra achada, fica como está.
 */
export function pertoDaPalavra(pedacos: Pedaco[], antes = 30): Pedaco[] {
  const primeiro = pedacos.findIndex((p) => p.marcado);
  if (primeiro <= 0) return pedacos;
  const comeco = pedacos
    .slice(0, primeiro)
    .map((p) => p.texto)
    .join('');
  if (comeco.length <= antes + 1) return pedacos;
  const resto = comeco.slice(comeco.length - antes);
  const espaco = resto.indexOf(' ');
  const corte = (espaco >= 0 ? resto.slice(espaco + 1) : resto).replace(/^[…\s]+/, '');
  return [{ texto: '…' + corte, marcado: false }, ...pedacos.slice(primeiro)];
}

export function destacar(texto: string, termos: string[] | string): Pedaco[] {
  const partes = typeof termos === 'string' ? termosDe(termos) : termos;
  const letras = [...texto];
  const simples = plano(letras);
  const marcadas = letras.map(() => false);
  for (const parte of partes) {
    for (const [inicio, fim] of posicoes(simples, parte)) marcadas.fill(true, inicio, fim);
  }
  const pedacos: Pedaco[] = [];
  letras.forEach((letra, i) => {
    const ultimo = pedacos.at(-1);
    if (ultimo && ultimo.marcado === marcadas[i]) ultimo.texto += letra;
    else pedacos.push({ texto: letra, marcado: marcadas[i] });
  });
  return pedacos;
}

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
