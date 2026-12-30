import { create } from 'zustand';

import { api } from '@/api/cliente';

import { aoAssistir, viuAAula } from './aulas-vistas';
import type { Titulo } from './catalogo';
import { aplicarMudancas, mudancasEntre } from './mudancas-do-estado';

/**
 * O que a pessoa faz no app (Minha lista, avaliações, onde parou, lembretes, as provas dos módulos), guardado na
 * conta no MESMO formato do site (frontend/src/app/portal/portal-estado.ts): o líder começa uma aula no celular e
 * continua no computador. Mude os dois juntos. Lê do servidor ao entrar e ao voltar
 * para o app, e manda logo depois de cada mudança só o que mudou: o que a pessoa faz em outro aparelho não se perde.
 */
export type Avaliacao = 'nao' | 'gostei' | 'amei';

export interface Progresso {
  aula: string | null;
  segundos: number;
  duracao: number;
  quando: number;
  /** As aulas já vistas (aulas-vistas.ts). Os registros de antes de 29/12/2026 não têm: neles valem as anteriores à do ponto. */
  vistas?: string[];
  concluido?: boolean;
  concluidoEm?: number;
  /** A pessoa tirou da fileira Continuar assistindo (volta quando ela assiste de novo). */
  foraDoContinuar?: boolean;
}

export interface Prova {
  acertos: number;
  total: number;
  quando: number;
}

interface Guardado {
  lista: string[];
  avaliacoes: Record<string, Avaliacao>;
  progresso: Record<string, Progresso>;
  /** Os "Me avise" das estreias, do site (o app guarda o que veio, sem mexer: ele só tem o que já estreou). */
  lembretes: string[];
  provas: Record<string, Prova>;
  avisos: string[];
  /** O horário de estudo da Minha jornada (o app guarda o que veio, sem mexer). */
  jornada: { horario: unknown };
  /** O que vier de versões mais novas do site fica como está. */
  [outro: string]: unknown;
}

const VAZIO: Guardado = {
  lista: [],
  avaliacoes: {},
  progresso: {},
  lembretes: [],
  provas: {},
  avisos: [],
  jornada: { horario: null },
};

/** Concluído e parado antes do fim: a pessoa está revendo (continua concluído, com a data da primeira vez). */
export const revendo = (p: Progresso) => !!p.concluido && !viuAAula(p.segundos, p.duracao);

const NOTA = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** A nota de 0 a 10, com uma casa e vírgula ("7,5"). */
export const notaDe = (acertos: number, total: number) =>
  NOTA.format(total > 0 ? Math.round((acertos * 100) / total) / 10 : 0);

/** A nota chegou a 7,0: a avaliação do módulo está aprovada. */
export const passouCom = (acertos: number, total: number) => total > 0 && Math.round((acertos * 100) / total) / 10 >= 7;

const ESPERA_PARA_SALVAR = 700;

interface Estado {
  dados: Guardado;
  carregado: boolean;
  carregar(): Promise<void>;
  limpar(): void;
  alternarLista(id: string): void;
  avaliar(id: string, valor: Avaliacao): void;
  /** Guarda onde a pessoa parou e as aulas que já viu. revisao: a aula já tinha sido vista quando abriu (eRevisao). */
  salvarProgresso(titulo: Titulo, aula: string | null, segundos: number, duracao: number, revisao: boolean): void;
  tirarDoContinuar(id: string): void;
  salvarProva(tituloId: string, modulo: number, acertos: number, total: number): void;
  /** Um recado que aparece uma vez só (a chave é a mesma do site): fechado aqui, não volta lá. */
  fecharAviso(chave: string): void;
  /** Manda já o que esperava (antes de perguntar ao servidor algo que depende disso, como o certificado). */
  salvarAgora(): Promise<void>;
  /** Voltou para o app ou puxou a tela: manda o que faltava e traz o que a pessoa fez em outro aparelho. */
  atualizar(): Promise<void>;
}

/** O que o servidor tinha na última resposta: a diferença para os dados de agora é o que falta mandar. */
let base: Guardado = VAZIO;
let espera: ReturnType<typeof setTimeout> | undefined;
let enviando: Promise<void> = Promise.resolve();
/** Muda a cada entrada: um envio de quem saiu nunca grava na conta de quem entrou. */
let geracao = 0;

export const useEstado = create<Estado>((set, get) => {
  /** Guarda a resposta do servidor, com o que a pessoa mudou aqui depois do envio por cima. */
  const receber = (resposta: string | null, enviado: Guardado) => {
    const doServidor: Guardado = { ...VAZIO, ...(resposta ? (JSON.parse(resposta) as Partial<Guardado>) : null) };
    const agora = get().dados;
    if (JSON.stringify(doServidor) === JSON.stringify(agora)) {
      // Nada de novo: fica o mesmo objeto, e as telas não se redesenham.
      base = agora;
      return;
    }
    base = doServidor;
    set({ dados: aplicarMudancas(doServidor, mudancasEntre(enviado, agora)) });
  };
  /** Põe um envio na fila: manda o que mudou (se nada mudou, só lê) e recebe o estado já junto. */
  const sincronizar = () => {
    const minha = geracao;
    enviando = enviando.then(async () => {
      if (minha !== geracao) return;
      const enviado = get().dados;
      const mudancas = mudancasEntre(base, enviado);
      try {
        const { dados } = Object.keys(mudancas).length
          ? await api<{ dados: string | null }>('/api/portal/estado', { metodo: 'PATCH', corpo: { mudancas } })
          : await api<{ dados: string | null }>('/api/portal/estado');
        if (minha === geracao) receber(dados, enviado);
      } catch {
        /* o que faltou mandar continua na diferença: vai na próxima mudança ou ao voltar para o app */
      }
    });
    return enviando;
  };
  const pararDeEsperar = () => {
    clearTimeout(espera);
    espera = undefined;
  };
  const mudar = (mudanca: (d: Guardado) => Guardado) => {
    set({ dados: mudanca(get().dados) });
    pararDeEsperar();
    espera = setTimeout(() => {
      espera = undefined;
      void sincronizar();
    }, ESPERA_PARA_SALVAR);
  };

  return {
    dados: VAZIO,
    carregado: false,
    async carregar() {
      const minha = ++geracao;
      pararDeEsperar();
      base = VAZIO;
      enviando = Promise.resolve();
      set({ dados: VAZIO, carregado: false });
      await sincronizar();
      if (minha === geracao) set({ carregado: true });
    },
    limpar() {
      geracao++;
      pararDeEsperar();
      base = VAZIO;
      set({ dados: VAZIO, carregado: false });
    },
    alternarLista(id) {
      mudar((d) => ({ ...d, lista: d.lista.includes(id) ? d.lista.filter((x) => x !== id) : [id, ...d.lista] }));
    },
    avaliar(id, valor) {
      mudar((d) => {
        const avaliacoes = { ...d.avaliacoes };
        if (avaliacoes[id] === valor) delete avaliacoes[id];
        else avaliacoes[id] = valor;
        return { ...d, avaliacoes };
      });
    },
    salvarProgresso(t, aula, segundos, duracao, revisao) {
      if (!Number.isFinite(duracao) || duracao <= 0) return;
      const antes = get().dados.progresso[t.id];
      const registro = aoAssistir(t, antes, { aula, segundos, duracao }, Date.now(), revisao);
      mudar((d) => ({ ...d, progresso: { ...d.progresso, [t.id]: registro } }));
    },
    tirarDoContinuar(id) {
      mudar((d) => {
        const antes = d.progresso[id];
        return antes ? { ...d, progresso: { ...d.progresso, [id]: { ...antes, foraDoContinuar: true } } } : d;
      });
    },
    salvarProva(tituloId, modulo, acertos, total) {
      const prova: Prova = { acertos, total, quando: Date.now() };
      mudar((d) => ({ ...d, provas: { ...d.provas, [`${tituloId}:${modulo}`]: prova } }));
    },
    fecharAviso(chave) {
      mudar((d) => (d.avisos.includes(chave) ? d : { ...d, avisos: [...d.avisos, chave] }));
    },
    async salvarAgora() {
      if (espera !== undefined) {
        pararDeEsperar();
        void sincronizar();
      }
      await enviando;
    },
    async atualizar() {
      if (!get().carregado) return;
      pararDeEsperar();
      await sincronizar();
    },
  };
});

/** De 0 a 1, a parte vista da aula atual (na revisão, a da aula que está revendo); null sem progresso. */
export function fracaoDe(p: Progresso | undefined): number | null {
  if (!p || (p.concluido && !revendo(p))) return null;
  return p.duracao > 0 ? Math.min(1, p.segundos / p.duracao) : 0.02;
}

/** Os começados e não terminados (ou revendo), do mais recente para o mais antigo: os ids. */
export function idsParaContinuar(progresso: Record<string, Progresso>): string[] {
  return Object.entries(progresso)
    .filter(([, p]) => !p.foraDoContinuar && (!p.concluido || revendo(p)))
    .sort((a, b) => b[1].quando - a[1].quando)
    .map(([id]) => id);
}

export function idsConcluidos(progresso: Record<string, Progresso>): string[] {
  return Object.entries(progresso)
    .filter(([, p]) => p.concluido)
    .sort((a, b) => (b[1].concluidoEm ?? b[1].quando) - (a[1].concluidoEm ?? a[1].quando))
    .map(([id]) => id);
}
