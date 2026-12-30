import { numero } from '../../compartilhado/formatos';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { Titulo } from '../../portal/catalogo';
import { EvolucaoDoLider, ResumoDoTime } from './dados-exemplo';
import { Risco } from './dados-lider';
import { LiderCompleto } from './dados-time';
import { nomes } from './exportar';
import { TipoDeMensagem } from './mensagens-portal';
import { horas, porcentagem } from './situacoes';

/**
 * As seções da aba Desenvolvimento (no endereço: ?secao=): só as que medem de verdade. Metas e PDI, Engajamento e
 * Impacto eram de exemplo e saíram com o modo do gestor (19/12/2026); um link antigo para elas abre a visão geral.
 */
export type Secao = 'visao' | 'lideres' | 'conteudos' | 'ranking' | 'loja' | 'comunidade';

export const SECOES: { id: Secao; nome: string }[] = [
  { id: 'visao', nome: 'Visão geral' },
  { id: 'lideres', nome: 'Líderes' },
  { id: 'conteudos', nome: 'Conteúdos' },
  { id: 'ranking', nome: 'Ranking' },
  { id: 'loja', nome: 'Loja' },
  { id: 'comunidade', nome: 'Comunidade' },
];

/** Os ids antigos que ainda chegam em links salvos: ?secao=store (de antes de a Store virar Loja) abre a Loja. */
export const SECOES_ANTIGAS: ReadonlyMap<string, Secao> = new Map<string, Secao>([
  ['store', 'loja'],
]);

/** A seção pedida no endereço (?secao=), já com o id antigo trocado pelo novo; sem uma válida, a visão geral. */
export function secaoDoEndereco(pedida: string | undefined): Secao {
  const id = (pedida && SECOES_ANTIGAS.get(pedida)) || pedida;
  return SECOES.find((s) => s.id === id)?.id ?? 'visao';
}

/** As sugestões do topo de "Indicar" no lugar das da dimensão mais frágil (o conteúdo aberto no painel do conteúdo). */
export interface FocoDaIndicacao {
  rotulo: string;
  titulos: Titulo[];
}

export type FazDoCopiloto =
  | { tipo: 'mensagem'; mensagem: TipoDeMensagem; lideres: EvolucaoDoLider[] }
  | { tipo: 'indicar'; lideres: EvolucaoDoLider[] };

export type IconeDoCopiloto = 'parou' | 'risco' | 'conquista' | 'convite' | 'indicar';

export interface AcaoDoCopiloto {
  id: string;
  prioridade: number;
  icone: IconeDoCopiloto;
  titulo: string;
  porque: string;
  botao: string;
  faz: FazDoCopiloto;
}

/**
 * Os números da aba de que o copiloto precisa: só os que medem de verdade, o uso do portal e, quando ele está no ar, o
 * diagnóstico individual (sem ele, não há dimensão mais frágil).
 */
export interface ContextoDoCopiloto {
  linhas: LiderCompleto[];
  resumo: ResumoDoTime;
  podemParar: { e: EvolucaoDoLider; risco: Risco }[];
  dimensaoFraca: string | null;
  parteDaFraca: number;
  /** Como os textos chamam os líderes: "grupo" (os líderes do portal não são um time). */
  time: string;
}

const lideresDe = (n: number) => (n === 1 ? '1 líder' : `${numero(n)} líderes`);

/** Os sinais do risco de parar (os motivos de riscoPeloUso), para falar de um grupo. */
const SINAIS_DE_PARAR: { trecho: string; um: string; varios: string }[] = [
  {
    trecho: 'Não entra',
    um: 'está há mais de uma semana sem entrar',
    varios: 'estão há mais de uma semana sem entrar',
  },
  {
    trecho: 'O tempo no portal caiu',
    um: 'está com o tempo no portal em queda',
    varios: 'estão com o tempo no portal em queda',
  },
  {
    trecho: 'Quebrou uma sequência',
    um: 'quebrou uma sequência de semanas',
    varios: 'quebraram uma sequência de semanas',
  },
  {
    trecho: 'Sem avançar em ',
    um: 'está com um conteúdo parado',
    varios: 'estão com um conteúdo parado',
  },
];

/**
 * Por que quem tem risco alto pode parar, sem dar ao grupo o motivo de um só: de uma pessoa, o sinal
 * mais forte dela ("não entra há 8 dias"); de várias, o sinal que mais se repete e quantas o têm
 * ("todos estão há mais de uma semana sem entrar", "3 estão com o tempo no portal em queda").
 */
function motivoDoGrupo(grupo: { risco: Risco }[]): string {
  if (grupo.length === 1)
    return grupo[0].risco.motivos[0]?.toLocaleLowerCase('pt-BR') ?? 'o ritmo caiu';
  const [maior] = SINAIS_DE_PARAR.map((s) => ({
    s,
    n: grupo.filter((p) => p.risco.motivos.some((m) => m.includes(s.trecho))).length,
  })).sort((a, b) => b.n - a.n);
  if (!maior?.n) return 'o ritmo caiu';
  const quem = maior.n < grupo.length ? numero(maior.n) : grupo.length === 2 ? 'os dois' : 'todos';
  return `${quem} ${maior.n === 1 ? maior.s.um : maior.s.varios}`;
}

/**
 * O que o copiloto sugere, da mais urgente para a menos: cada sugestão já com a ação (quem age é o painel do
 * administrador). É escrito por regras a partir dos números de verdade da aba.
 */
export function acoesDoCopiloto(c: ContextoDoCopiloto): AcaoDoCopiloto[] {
  const acoes: AcaoDoCopiloto[] = [];
  const pararam = c.linhas.filter((l) => l.e.situacao === 'PAROU').map((l) => l.e);
  const naoComecaram = c.linhas.filter((l) => l.e.situacao === 'NAO_COMECOU').map((l) => l.e);
  const alto = c.podemParar.filter((p) => p.risco.nivel === 'alto');

  if (alto.length) {
    acoes.push({
      id: 'risco',
      prioridade: 95,
      icone: 'risco',
      titulo:
        alto.length === 1
          ? `${nomes(alto.map((p) => p.e))} pode parar nas próximas semanas`
          : `${numero(alto.length)} líderes podem parar nas próximas semanas`,
      porque: `${nomes(alto.map((p) => p.e))}: ${motivoDoGrupo(alto)}. Um lembrete agora evita a parada.`,
      botao: alto.length === 1 ? 'Lembrar agora' : `Lembrar os ${alto.length}`,
      faz: { tipo: 'mensagem', mensagem: 'lembrar', lideres: alto.map((p) => p.e) },
    });
  }
  if (pararam.length) {
    acoes.push({
      id: 'parou',
      prioridade: 80,
      icone: 'parou',
      titulo:
        pararam.length === 1
          ? `${nomes(pararam)} parou`
          : `${numero(pararam.length)} líderes pararam`,
      porque: `${nomes(pararam)} não ${pararam.length === 1 ? 'assiste' : 'assistem'} a uma aula há 3 semanas ou mais. Uma mensagem sua, com o conteúdo em que ${pararam.length === 1 ? 'parou' : 'pararam'}, costuma trazer de volta.`,
      botao: pararam.length === 1 ? 'Lembrar' : `Lembrar os ${pararam.length}`,
      faz: { tipo: 'mensagem', mensagem: 'lembrar', lideres: pararam },
    });
  }
  if (c.resumo.conquistas.length) {
    acoes.push({
      id: 'conquistas',
      prioridade: 75,
      icone: 'conquista',
      titulo:
        c.resumo.conquistas.length === 1
          ? `${nomes(c.resumo.conquistas)} concluiu um conteúdo esta semana`
          : `${numero(c.resumo.conquistas.length)} líderes concluíram conteúdos esta semana`,
      porque: 'Reconhecer na mesma semana faz o próximo conteúdo começar mais rápido.',
      botao: 'Parabenizar',
      faz: { tipo: 'mensagem', mensagem: 'reconhecer', lideres: c.resumo.conquistas },
    });
  }
  if (naoComecaram.length) {
    const um = naoComecaram.length === 1;
    acoes.push({
      id: 'comecar',
      prioridade: 60,
      icone: 'indicar',
      titulo: um
        ? `${nomes(naoComecaram)} ainda não começou`
        : `${numero(naoComecaram.length)} líderes ainda não começaram`,
      porque: `${nomes(naoComecaram)} ${um ? 'criou a conta, mas ainda não assistiu' : 'criaram a conta, mas ainda não assistiram'} a nenhuma aula. Um conteúdo indicado por vocês ajuda a dar o primeiro passo.`,
      botao: 'Indicar um conteúdo',
      faz: { tipo: 'indicar', lideres: naoComecaram },
    });
  }
  const semConta = c.resumo.semConta;
  if (semConta.length) {
    const um = semConta.length === 1;
    acoes.push({
      id: 'convite',
      prioridade: 55,
      icone: 'convite',
      titulo: um
        ? '1 líder ainda não criou a conta'
        : `${numero(semConta.length)} líderes ainda não criaram a conta`,
      porque: DIAGNOSTICO_INDIVIDUAL
        ? `${nomes(semConta)} ${um ? 'respondeu' : 'responderam'} o diagnóstico, mas não ${um ? 'entrou' : 'entraram'} no portal.`
        : `${nomes(semConta)} ${um ? 'deixou' : 'deixaram'} o contato, mas ainda não ${um ? 'entrou' : 'entraram'} no portal.`,
      botao: 'Mandar o convite',
      faz: { tipo: 'mensagem', mensagem: 'convidar', lideres: semConta },
    });
  }
  // Com gente que ainda não começou, a indicação já está sugerida acima: duas iguais só confundem.
  if (c.dimensaoFraca || !naoComecaram.length) {
    acoes.push({
      id: 'indicar',
      prioridade: 40,
      icone: 'indicar',
      titulo: c.dimensaoFraca
        ? `O ponto mais frágil do grupo é ${c.dimensaoFraca}`
        : `Indique um conteúdo ao ${c.time}`,
      porque: c.dimensaoFraca
        ? `${porcentagem(c.parteDaFraca)} do que o ${c.time} assistiu trabalha essa dimensão. Indique um conteúdo para todos de uma vez.`
        : 'Vai para todos de uma vez, e cada um vê a indicação no portal.',
      botao: 'Indicar um conteúdo',
      faz: { tipo: 'indicar', lideres: c.linhas.map((l) => l.e) },
    });
  }
  return acoes.sort((a, b) => b.prioridade - a.prioridade);
}

/** O resumo dos últimos 30 dias, em poucas frases curtas. */
export function resumoDoCopiloto(c: ContextoDoCopiloto): string[] {
  const r = c.resumo;
  const frases: string[] = [];
  const variacao =
    r.minutosMesAnterior > 0
      ? Math.round(((r.minutosMes - r.minutosMesAnterior) / r.minutosMesAnterior) * 100)
      : null;
  frases.push(
    `Nos últimos 30 dias, ${numero(r.ativosMes)} de ${numero(r.comConta)} líderes com acesso estiveram no portal e assistiram ${horas(r.minutosMes)}${
      variacao === null || variacao === 0
        ? ''
        : variacao > 0
          ? `, ${variacao}% a mais que no mês anterior`
          : `, ${-variacao}% a menos que no mês anterior`
    }.`,
  );
  const alto = c.podemParar.filter((p) => p.risco.nivel === 'alto');
  if (alto.length) {
    frases.push(
      `${alto.length === 1 ? `${nomes(alto.map((p) => p.e))} pode parar` : `${numero(alto.length)} líderes podem parar`}: ${motivoDoGrupo(alto)}.`,
    );
  }
  const top = r.maisAssistidos[0];
  if (c.dimensaoFraca)
    frases.push(`O ponto mais frágil do grupo no diagnóstico é ${c.dimensaoFraca}.`);
  else if (top)
    frases.push(`O conteúdo mais assistido é ${top.titulo.nome}, com ${lideresDe(top.lideres)}.`);
  return frases;
}

export interface PerguntaDoCopiloto {
  pergunta: string;
  resposta: string;
  secao: Secao;
  botao: string;
}

/** As perguntas prontas (o copiloto responde só a elas, com os números da aba). */
export function perguntasDoCopiloto(c: ContextoDoCopiloto): PerguntaDoCopiloto[] {
  const alto = c.podemParar.filter((p) => p.risco.nivel === 'alto');
  const medio = c.podemParar.filter((p) => p.risco.nivel === 'medio');
  const top = c.resumo.maisAssistidos[0];
  const dim = c.resumo.porDimensao[0];
  return [
    {
      pergunta: 'Quem pode parar nas próximas semanas?',
      resposta: alto.length
        ? `${nomes(
            alto.map((p) => p.e),
            4,
          )} ${alto.length === 1 ? 'tem' : 'têm'} risco alto: ${motivoDoGrupo(alto)}. ${
            medio.length ? `Outros ${medio.length} estão em risco médio.` : ''
          } Um lembrete com o conteúdo em que pararam costuma bastar.`
        : medio.length
          ? `Ninguém em risco alto. ${nomes(medio.map((p) => p.e))} ${medio.length === 1 ? 'está' : 'estão'} em risco médio, de olho.`
          : `Ninguém com sinal de que vai parar. O ${c.time} está no ritmo.`,
      secao: 'lideres',
      botao: 'Ver os líderes',
    },
    {
      pergunta: `O que o ${c.time} mais estudou?`,
      resposta: top
        ? `${top.titulo.nome} lidera, com ${lideresDe(top.lideres)}.${
            c.dimensaoFraca
              ? ` Por dimensão, ${dim?.nome ?? 'Direção'} ficou com ${porcentagem(dim?.parte ?? 0)} do tempo; ${c.dimensaoFraca}, o ponto mais frágil, com ${porcentagem(c.parteDaFraca)}.`
              : ''
          }`
        : `O ${c.time} ainda não assistiu nada no portal.`,
      secao: 'conteudos',
      botao: 'Ver os conteúdos',
    },
  ];
}
