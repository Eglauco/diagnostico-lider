import { computed, inject, Service, signal } from '@angular/core';

import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import type { ConteudoLigado } from './dados-da-comunidade';

/*
 * O trio de prática (trio-pagina.ts e relato-pagina.ts), fora das rotas desde 14/12: só ele ainda roda com dados fixos e
 * fica só neste navegador, até voltar. O resto da Comunidade é real: comunidade-do-portal.ts (o mural, as conversas, os
 * perfis e as denúncias) e perguntas-do-portal.ts (as perguntas ao mentor do player).
 */

// ——— O trio de prática (fora das rotas desde 14/12) ———

/** Um colega do trio de exemplo. */
export interface MembroDoPrototipo {
  nome: string;
  cor: string;
  papel?: string;
}

export interface ComentarioDoRelato {
  id: string;
  autor: MembroDoPrototipo;
  quando: string;
  texto: string;
}

export interface Relato {
  autor: MembroDoPrototipo;
  quando: string;
  fiz: string;
  aconteceu: string;
  ajusto: string;
  comentarios: ComentarioDoRelato[];
}

export interface Trio {
  nome: string;
  semana: number;
  semanas: number;
  /** O conteúdo de onde sai a prática da semana (id do catálogo). */
  conteudo: string;
  pratica: string;
  colegas: MembroDoPrototipo[];
  relatos: Relato[];
  /** O combinado da semana passada, que o trio cobra nesta segunda. */
  combinado: string;
  casoDaVez: string;
  proximaTemporada: string;
}

const JULIANA: MembroDoPrototipo = {
  nome: 'Juliana Rocha',
  papel: 'Coordenadora de logística · equipe de 14',
  cor: '#3d5a8a',
};
const BRUNO: MembroDoPrototipo = {
  nome: 'Bruno Carvalho',
  papel: 'Supervisor de manutenção · turno A',
  cor: '#85553a',
};

const TRIO: Trio = {
  nome: 'Trio Primeira liderança',
  semana: 3,
  semanas: 6,
  conteudo: 'feedback-que-move',
  pratica:
    'Escolha uma pessoa da sua equipe e dê um reconhecimento específico: o que ela fez, quando e que diferença fez. Depois, conte aqui como ela reagiu.',
  colegas: [JULIANA, BRUNO],
  relatos: [
    {
      autor: JULIANA,
      quando: 'há 5 h',
      fiz: 'Reconheci o conferente que reorganizou a doca sem ninguém pedir. Falei na frente da equipe, com o número: 40 minutos a menos por carga.',
      aconteceu:
        'Ele ficou sem graça, mas no dia seguinte trouxe mais duas ideias. Outro conferente perguntou se podia ajudar.',
      ajusto:
        'Da próxima vez, falo antes com a pessoa: nem todo mundo gosta de ser elogiado em público.',
      comentarios: [
        {
          id: 'c1',
          autor: BRUNO,
          quando: 'há 3 h',
          texto: 'Como você sabe quem prefere em particular? Pergunta antes?',
        },
      ],
    },
    {
      autor: BRUNO,
      quando: 'há 1 h',
      fiz: 'Tentei reconhecer um técnico do turno A pela troca do rolamento no domingo.',
      aconteceu:
        'Saiu genérico ("valeu pelo domingo") e ele só respondeu "de nada". Não pareceu fazer diferença.',
      ajusto:
        'Vou refazer com o que a aula diz: o que ele fez, quando e o efeito (a linha voltou 3 horas antes).',
      comentarios: [],
    },
  ],
  combinado: 'Marcar a conversa de alinhamento com o novo assistente.',
  casoDaVez: 'Bruno traz um caso na sexta',
  proximaTemporada: 'segunda, 18 de janeiro',
};

/**
 * O estado do trio de prática (ver o alto do arquivo): o seu relato, o combinado da semana e a próxima temporada. Nada
 * vai ao servidor: recarregar a página volta tudo ao começo.
 */
@Service()
export class ComunidadeDoPrototipo {
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly conta = inject(ContaPortal);

  /** A sua empresa de verdade, quando você é líder de uma; senão, a empresa fictícia do protótipo. */
  readonly empresa = computed(() => this.conta.pessoa()?.empresaDoLider || 'Vale Norte');
  readonly comunidade = computed(() => ({ trio: TRIO }));
  readonly voce = computed<MembroDoPrototipo>(() => ({
    nome: this.conta.pessoa()?.nome ?? 'Você',
    cor: '#2f6e62',
  }));
  readonly fotoDeVoce = computed(() => this.conta.pessoa()?.foto ?? null);

  /**
   * O conteúdo de um id dos dados fixos. Num catálogo sem esse id, outro conteúdo publicado fica no lugar (sempre o
   * mesmo para o mesmo id), para que o trio leve a um conteúdo de verdade.
   */
  conteudo(id: string | undefined): ConteudoLigado | null {
    const lista = this.catalogo.disponiveis().filter((t) => t.modulos?.some((m) => m.aulas.length));
    if (!id || !lista.length) return null;
    const titulo = lista.find((t) => t.id === id) ?? lista[numeroFixo(id) % lista.length];
    return {
      titulo,
      aula: titulo.modulos!.flatMap((m) => m.aulas)[0],
      mentor: titulo.mentores.length ? this.catalogo.mentor(titulo.mentores[0]) : null,
    };
  }

  // ——— O trio ———

  readonly meuRelato = signal<Relato | null>(null);
  readonly combinadoFeito = signal<boolean | null>(null);
  readonly entrouNaProxima = signal(false);
  readonly temTrio = signal(true);

  contarRelato(fiz: string, aconteceu: string, ajusto: string): void {
    this.meuRelato.set({
      autor: this.voce(),
      quando: 'agora',
      fiz,
      aconteceu,
      ajusto,
      comentarios: [],
    });
  }
}

/** Um número que é sempre o mesmo para o mesmo texto (para os dados fixos do protótipo). */
function numeroFixo(texto: string): number {
  let soma = 0;
  for (const letra of texto) soma = (soma * 31 + letra.charCodeAt(0)) >>> 0;
  return soma;
}
