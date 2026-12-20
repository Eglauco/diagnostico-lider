import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';

import { ContaPortal } from '../conta/conta-portal';

/**
 * O que GET /api/portal/jornada entrega: o uso da própria pessoa no portal (o mesmo formato do
 * histórico que o painel de cada líder recebe), as notas das avaliações dos módulos (só as notas), o
 * diagnóstico mais recente, os de antes, as indicações com a data e as empresas dos diagnósticos (de onde a
 * pessoa veio).
 */
export interface JornadaDoServidor {
  /** Hoje em Brasília (AAAA-MM-DD). */
  hoje: string;
  /** Quando a conta foi criada (null: sem conta de uso). */
  desde: string | null;
  /** Os conteúdos das horas, na posição do índice delas. */
  conteudos: string[];
  /** [dias atrás, hora (0 a 23), segundos assistidos, 1 no celular ou 0 no computador, índice do conteúdo]. */
  horas: number[][];
  /** [dias atrás, hora em que começou, duração em segundos, segundos assistidos nela, 1 no celular ou 0 no computador]. */
  visitas: number[][];
  /** As tentativas das avaliações, da mais antiga para a mais nova. */
  notas: NotaDoServidor[];
  diagnostico: DiagnosticoDaJornada | null;
  /** Os diagnósticos, do mais antigo para o mais novo. */
  medidas: { em: string; pontuacao: number; faixa: string }[];
  /** O que o gestor indicou, a indicação mais recente primeiro. */
  indicacoes: { conteudo: string; em: string }[];
  /** As empresas dos seus diagnósticos, a mais recente primeiro (de onde você veio; nenhuma vê o uso do portal). */
  empresas: string[];
}

export interface NotaDoServidor {
  conteudo: string;
  modulo: number;
  /** A tentativa no módulo (1: a primeira vez). */
  numero: number;
  em: string;
  acertos: number;
  total: number;
  /** O tempo da tentativa (até 30 min). */
  segundos: number;
}

export interface DiagnosticoDaJornada {
  id: string;
  concluidoEm: string;
  /** O índice de movimento, de 0 a 100. */
  pontuacao: number;
  faixa: string;
  faixaTitulo: string;
  faixaResumo: string;
  faixaMinima: number;
  faixaMaxima: number;
  dimensoes: { codigo: string; nome: string; descricao: string; pontuacao: number }[];
}

/** Lê de novo quando a pessoa volta à jornada depois deste tempo (o que ela assistiu entra na conta). */
const VALIDADE = 15_000;

/**
 * A Minha jornada de quem está conectado, lida do servidor. As páginas chamam {@link atualizar} ao
 * abrir: mostram o que já tinham e trocam quando chega o novo. Quem sai leva tudo junto.
 */
@Service()
export class DadosDaJornada {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly lido = signal<{ email: string; jornada: JornadaDoServidor } | null>(null);
  private lidoEm = 0;
  private pedido = 0;

  readonly erro = signal(false);
  readonly carregando = signal(false);
  /** A jornada de quem está no aparelho agora (null: ainda não leu). */
  readonly dados = computed(() => {
    const l = this.lido();
    return l && l.email === this.conta.pessoa()?.email ? l.jornada : null;
  });

  atualizar(): void {
    const email = this.conta.pessoa()?.email;
    if (!email) return;
    const doMesmo = this.lido()?.email === email;
    if (doMesmo && Date.now() - this.lidoEm < VALIDADE) return;
    const numero = ++this.pedido;
    this.carregando.set(true);
    this.erro.set(false);
    this.http.get<JornadaDoServidor>('/api/portal/jornada').subscribe({
      next: (jornada) => {
        if (numero !== this.pedido || this.conta.pessoa()?.email !== email) return;
        this.lido.set({ email, jornada });
        this.lidoEm = Date.now();
      },
      error: () => {
        if (numero !== this.pedido) return;
        this.erro.set(true);
        this.carregando.set(false);
      },
      complete: () => {
        if (numero === this.pedido) this.carregando.set(false);
      },
    });
  }
}
