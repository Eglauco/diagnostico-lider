/**
 * A ficha de um líder no painel (GET /api/admin/todos/desenvolvimento), tudo de verdade: o
 * resultado individual do diagnóstico e o que ele fez no Portal do Líder. O id é o mesmo do líder
 * na participação (LiderRh.id). O gestor nunca vê.
 */
export interface FichaDoLider {
  id: number;
  /** Nulo: criou a conta sem o diagnóstico individual, ou ele está desligado. */
  resultado: ResultadoDaFicha | null;
  /** Nulo: ainda não criou a conta no portal. */
  portal: PortalDaFicha | null;
}

export interface ResultadoDaFicha {
  diagnostico: string;
  faixa: string;
  faixaTitulo: string;
  pontuacao: number;
  concluidoEm: string;
  /** Na ordem do questionário. */
  dimensoes: { nome: string; pontuacao: number }[];
}

export interface PortalDaFicha {
  contaDesde: string;
  ultimoAcesso: string | null;
  /** Os títulos em que mexeu, o mais recente primeiro. */
  conteudos: ConteudoDaFicha[];
  naLista: string[];
  gostou: string[];
}

export interface ConteudoDaFicha {
  nome: string;
  /** O nome de um conteúdo da categoria ("Trilha", "Palestra"). */
  categoria: string;
  /** A aula onde parou (nula num conteúdo ainda sem aulas). */
  aula: string | null;
  /** Começa em 1; zero num conteúdo ainda sem aulas. */
  aulaNumero: number;
  aulas: number;
  /** De 0 a 100: as aulas antes da atual contam como vistas. */
  parte: number;
  concluido: boolean;
  /** Quando concluiu, a primeira vez (rever não muda). */
  concluidoEm: string | null;
  /** A última atividade no título (rever também conta). */
  quando: string | null;
}
