import { LiderRh } from '../rh-api';

/**
 * De onde vêm os líderes do Desenvolvimento do painel (todos juntos desde 20/12/2026): a empresa de cada um ou "Sem
 * empresa", com quantos fizeram o diagnóstico e quantos já estão no portal. Nos sem empresa, também as empresas que
 * eles digitaram no diagnóstico (texto livre): "Vale Norte", "vale norte ltda" e "Vale Norte S.A." viram a mesma
 * empresa (sem acento, sem pontuação, sem caixa e sem o tipo de sociedade no fim).
 */
export interface OrigemDosLideres {
  /** O id da empresa em texto ("5"); SEM_EMPRESA ("0") para quem veio sem empresa. */
  chave: string;
  nome: string;
  diagnosticos: number;
  /** Quantos já criaram o acesso ao Portal do Líder. */
  noPortal: number;
  /** Só em "Sem empresa": as empresas que mais digitaram no diagnóstico (até 3, da que mais aparece). */
  digitadas: string[];
}

/** A chave de quem veio sem empresa (o mesmo 0 do servidor). */
export const SEM_EMPRESA = '0';

/** A chave da origem de um líder: o id da empresa de onde veio, ou SEM_EMPRESA. */
export function chaveDaOrigem(lider: LiderRh): string {
  return String(lider.empresaId ?? SEM_EMPRESA);
}

/** A empresa de onde o líder veio, como a tela escreve. */
export function empresaDoLider(lider: LiderRh): string {
  return lider.empresa ?? 'Sem empresa';
}

/** De onde veio, com a empresa que digitou quando veio sem empresa: "Sem empresa (digitou “Vale Norte”)". */
export function deOndeVeio(lider: LiderRh): string {
  const digitada = lider.empresaDigitada?.trim();
  return lider.empresa ?? (digitada ? `Sem empresa (digitou “${digitada}”)` : 'Sem empresa');
}

/**
 * As origens, da que mais trouxe líderes para a que menos (no empate, pelo nome). Os líderes chegam do diagnóstico
 * mais recente para o mais antigo.
 */
export function origensDosLideres(
  lideres: readonly { lider: LiderRh; noPortal: boolean }[],
): OrigemDosLideres[] {
  const grupos = new Map<string, OrigemDosLideres>();
  for (const { lider, noPortal } of lideres) {
    const chave = chaveDaOrigem(lider);
    const grupo = grupos.get(chave) ?? {
      chave,
      nome: empresaDoLider(lider),
      diagnosticos: 0,
      noPortal: 0,
      digitadas: [],
    };
    grupo.diagnosticos++;
    if (noPortal) grupo.noPortal++;
    grupos.set(chave, grupo);
  }
  const semEmpresa = grupos.get(SEM_EMPRESA);
  if (semEmpresa) {
    semEmpresa.digitadas = empresasDigitadas(
      lideres.filter((l) => chaveDaOrigem(l.lider) === SEM_EMPRESA),
    )
      .filter((d) => d.chave !== SEM_EMPRESA_INFORMADA)
      .slice(0, 3)
      .map((d) => d.nome);
  }
  return [...grupos.values()].sort(
    (a, b) => b.diagnosticos - a.diagnosticos || a.nome.localeCompare(b.nome, 'pt-BR'),
  );
}

/** Uma empresa digitada pelos líderes sem empresa. */
interface EmpresaDigitada {
  chave: string;
  nome: string;
  diagnosticos: number;
}

/** A chave de quem não digitou empresa. */
export const SEM_EMPRESA_INFORMADA = '';

/** O tipo de sociedade no fim do nome ("Ltda", "S/A", "ME", "Eireli", "EPP"), que não muda a empresa. */
const SOCIEDADE = new Set(['ltda', 'sa', 'me', 'mei', 'eireli', 'epp']);

/** "Vale Norte S.A." → "vale norte". Sem nada digitado, SEM_EMPRESA_INFORMADA. */
export function chaveDaEmpresa(digitada: string | null | undefined): string {
  const palavras = (digitada ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const nome = [...palavras];
  // "S.A." e "S/A" chegam como "s a".
  for (;;) {
    if (nome.length > 1 && SOCIEDADE.has(nome.at(-1)!)) nome.pop();
    else if (nome.length > 2 && nome.at(-2) === 's' && nome.at(-1) === 'a') nome.splice(-2);
    else break;
  }
  return (nome.length ? nome : palavras).join(' ');
}

/**
 * As empresas digitadas, da que mais trouxe líderes para a que menos (no empate, pelo nome); quem não digitou
 * fica no fim. Os líderes chegam do diagnóstico mais recente para o mais antigo: no empate de grafias, vence a
 * mais recente.
 */
export function empresasDigitadas(lideres: readonly { lider: LiderRh }[]): EmpresaDigitada[] {
  const grupos = new Map<string, { grafias: Map<string, number>; diagnosticos: number }>();
  for (const { lider } of lideres) {
    const chave = chaveDaEmpresa(lider.empresaDigitada);
    const grupo = grupos.get(chave) ?? { grafias: new Map(), diagnosticos: 0 };
    const grafia = lider.empresaDigitada?.trim() ?? '';
    grupo.grafias.set(grafia, (grupo.grafias.get(grafia) ?? 0) + 1);
    grupo.diagnosticos++;
    grupos.set(chave, grupo);
  }
  return [...grupos]
    .map(([chave, g]) => {
      let nome = '';
      let vezes = 0;
      for (const [grafia, n] of g.grafias) {
        if (n > vezes) {
          nome = grafia;
          vezes = n;
        }
      }
      return {
        chave,
        nome: chave === SEM_EMPRESA_INFORMADA ? 'Sem empresa informada' : nome,
        diagnosticos: g.diagnosticos,
      };
    })
    .sort(
      (a, b) =>
        Number(a.chave === SEM_EMPRESA_INFORMADA) - Number(b.chave === SEM_EMPRESA_INFORMADA) ||
        b.diagnosticos - a.diagnosticos ||
        a.nome.localeCompare(b.nome, 'pt-BR'),
    );
}
