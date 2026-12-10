import { Filtro, NOMES_DAS_ORDENS, NOMES_DOS_FILTROS, Ordem, Periodo } from './dados-da-aba';
import { SituacaoNoPortal } from './dados-exemplo';
import { NivelDeRisco } from './dados-lider';
import { LiderCompleto } from './dados-time';
import { haQuanto } from './situacoes';
import { acessou, minutosEntre } from './uso-real';

/** Um líder na lista impressa: o que a linha da tela mostra, mais o cargo e o risco de parar. */
export interface LinhaDoTime {
  nome: string;
  cargo: string | null;
  situacao: SituacaoNoPortal;
  /** "há 3 dias", "hoje", "ontem"; null: ainda não entrou no portal. */
  ultimoAcesso: string | null;
  /** Minutos por semana nas últimas 12 semanas, da mais antiga para a atual. */
  semanas: number[];
  /** Os minutos no período (0 para quem ainda não tem acesso). */
  minutos: number;
  /** O plano indicado pelo diagnóstico (exemplo), de 0 a 1; null: sem acesso. */
  plano: number | null;
  /** Pelo uso de verdade, com o motivo principal no alto e no médio; null: parou ou ainda não tem acesso. */
  risco: { nivel: NivelDeRisco; motivo: string | null } | null;
}

/**
 * A lista de "Cada líder" para imprimir ou virar PDF: a mesma da tela, com o período, o cargo, o filtro,
 * a busca e a ordem que estavam escolhidos. Os números são só de quem está na lista.
 */
export interface RelatorioDoTime {
  empresa: string;
  /** "2026-12-08": o dia do relatório. */
  hoje: string;
  periodo: Periodo;
  cargo: string | null;
  /** "Precisam de atenção"; null: todos. */
  filtro: string | null;
  busca: string;
  ordem: string;
  /** Quem tem o portal liberado (respondeu o diagnóstico), no cargo: a lista sai deles. */
  liberados: number;
  /** Quem ainda não respondeu o diagnóstico, no cargo. */
  semDiagnostico: number;
  numeros: { comAcesso: number; ativos: number; minutos: number; podemParar: number };
  linhas: LinhaDoTime[];
}

/** O que está na tela da lista (DadosDaAba): de onde o relatório sai. */
export interface TelaDaLista {
  empresa: string;
  hoje: string;
  periodo: Periodo;
  cargo: string | null;
  filtro: Filtro;
  busca: string;
  ordem: Ordem;
  /** A lista na tela, já filtrada e na ordem escolhida. */
  lista: LiderCompleto[];
  liberados: number;
  semDiagnostico: number;
}

export function relatorioDoTime(t: TelaDaLista): RelatorioDoTime {
  const linhas = t.lista.map(({ e, x }): LinhaDoTime => {
    const semAcesso = e.contaHa === null;
    const risco = x.risco;
    return {
      nome: e.lider.nome,
      cargo: e.lider.cargo,
      situacao: e.situacao,
      ultimoAcesso: semAcesso || e.ultimoAcessoHa === null ? null : haQuanto(e.ultimoAcessoHa),
      semanas: e.semanas,
      minutos: Math.round(minutosEntre(e, 0, t.periodo)),
      plano: semAcesso ? null : e.plano.total ? e.plano.feitos / e.plano.total : 0,
      risco: risco ? { nivel: risco.nivel, motivo: risco.nivel === 'baixo' ? null : (risco.motivos[0] ?? null) } : null,
    };
  });
  const comAcesso = t.lista.filter((l) => l.e.contaHa !== null);
  return {
    empresa: t.empresa,
    hoje: t.hoje,
    periodo: t.periodo,
    cargo: t.cargo,
    filtro: t.filtro === 'todos' ? null : NOMES_DOS_FILTROS[t.filtro],
    busca: t.busca.trim(),
    ordem: NOMES_DAS_ORDENS[t.ordem],
    liberados: t.liberados,
    semDiagnostico: t.semDiagnostico,
    numeros: {
      comAcesso: comAcesso.length,
      ativos: comAcesso.filter((l) => acessou(l.e, 0, t.periodo)).length,
      minutos: linhas.reduce((total, l) => total + l.minutos, 0),
      podemParar: t.lista.filter((l) => l.x.risco?.nivel === 'alto').length,
    },
    linhas,
  };
}

/** "lideres-vale-norte-logistica-2026-12-08.pdf". */
export function nomeDoPdfDoTime(r: RelatorioDoTime): string {
  const empresa = r.empresa
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `lideres-${empresa || 'empresa'}-${r.hoje}.pdf`;
}
