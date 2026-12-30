import { juntarProgresso } from './aulas-vistas';
import type { Progresso } from './portal-estado';

/**
 * O que mudou no estado da pessoa (Minha lista, avaliações, onde parou…) desde a última resposta do servidor. O
 * celular, o tablet e o computador ficam abertos ao mesmo tempo na mesma conta: cada um manda só o que mudou nele, e
 * nenhum apaga o que o outro fez. A mesma regra existe no app (app/src/dominio/mudancas-do-estado.ts) e no
 * servidor (backend/.../portal/MudancasDoEstado.java): mude as três juntas.
 */
export interface Mudanca {
  /** O que entrou ou mudou: os ids (listas) ou os valores por chave (mapas). */
  por?: string[] | Record<string, unknown>;
  /** Os ids ou as chaves que saíram. */
  tirar?: string[];
}

export type Mudancas = Record<string, Mudanca>;

/** Na Minha lista, o mais novo vem primeiro; nas outras, por último. */
const MINHA_LISTA = 'lista';
const LISTAS = [MINHA_LISTA, 'lembretes', 'avisos'];
const PROGRESSO = 'progresso';
const MAPAS = ['avaliacoes', PROGRESSO, 'provas', 'jornada'];

const lista = (dados: object, campo: string) =>
  ((dados as Record<string, unknown>)[campo] ?? []) as string[];
const mapa = (dados: object, campo: string) =>
  ((dados as Record<string, unknown>)[campo] ?? {}) as Record<string, unknown>;

/** A diferença entre dois estados, campo a campo (vazia: nada a mandar). */
export function mudancasEntre(antes: object, depois: object): Mudancas {
  const mudancas: Mudancas = {};
  for (const campo of LISTAS) {
    const [a, d] = [lista(antes, campo), lista(depois, campo)];
    if (a === d) continue;
    const por = d.filter((id) => !a.includes(id));
    const tirar = a.filter((id) => !d.includes(id));
    if (por.length || tirar.length) mudancas[campo] = { por, tirar };
  }
  for (const campo of MAPAS) {
    const [a, d] = [mapa(antes, campo), mapa(depois, campo)];
    if (a === d) continue;
    // Cada mudança troca o valor da chave por um novo: comparar a referência basta.
    const por = Object.fromEntries(
      Object.entries(d).filter(([chave, valor]) => a[chave] !== valor),
    );
    const tirar = Object.keys(a).filter((chave) => !(chave in d));
    if (Object.keys(por).length || tirar.length) mudancas[campo] = { por, tirar };
  }
  return mudancas;
}

/** O estado com as mudanças por cima (o que ninguém mudou fica como está). */
export function aplicarMudancas<T extends object>(dados: T, mudancas: Mudancas): T {
  const depois = { ...dados } as Record<string, unknown>;
  for (const [campo, { por, tirar = [] }] of Object.entries(mudancas)) {
    if (LISTAS.includes(campo)) {
      const ficam = lista(dados, campo).filter((id) => !tirar.includes(id));
      const novos = ((por ?? []) as string[]).filter((id) => !ficam.includes(id));
      depois[campo] = campo === MINHA_LISTA ? [...novos, ...ficam] : [...ficam, ...novos];
    } else {
      const junto: Record<string, unknown> = { ...mapa(dados, campo) };
      for (const [chave, valor] of Object.entries(por ?? {}))
        junto[chave] =
          campo === PROGRESSO
            ? juntarProgresso(junto[chave] as Progresso | undefined, valor as Progresso)
            : valor;
      for (const chave of tirar) delete junto[chave];
      depois[campo] = junto;
    }
  }
  return depois as T;
}
