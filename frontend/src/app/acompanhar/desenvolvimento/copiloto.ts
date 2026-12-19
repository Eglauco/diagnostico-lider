import { numero } from '../../compartilhado/formatos';
import { Titulo } from '../../portal/catalogo';
import { EvolucaoDoLider, ResumoDoTime } from './dados-exemplo';
import { Mentoria, Risco } from './dados-lider';
import {
  avaliacoesDoTime,
  CompetenciaDoTime,
  dataPorExtenso,
  impactoDoTime,
  LiderCompleto,
  MentoriaDoTime,
  ObrigatoriaDoTime,
  pdiDoTime,
  pesquisaDoTime,
} from './dados-time';
import { nomes } from './exportar';
import { TipoDeMensagem } from './mensagens-portal';
import { horas, porcentagem } from './situacoes';

/** As seções da aba Desenvolvimento (no endereço: ?secao=). */
export type Secao =
  | 'visao'
  | 'lideres'
  | 'conteudos'
  | 'metas'
  | 'engajamento'
  | 'ranking'
  | 'loja'
  | 'comunidade'
  | 'impacto';

export const SECOES: { id: Secao; nome: string }[] = [
  { id: 'visao', nome: 'Visão geral' },
  { id: 'lideres', nome: 'Líderes' },
  { id: 'conteudos', nome: 'Conteúdos' },
  { id: 'metas', nome: 'Metas e PDI' },
  { id: 'engajamento', nome: 'Engajamento' },
  { id: 'ranking', nome: 'Ranking' },
  { id: 'loja', nome: 'Loja' },
  { id: 'comunidade', nome: 'Comunidade' },
  { id: 'impacto', nome: 'Impacto' },
];

/** Os ids antigos que ainda chegam em links salvos: ?secao=store (de antes de a Store virar Loja) abre a Loja. */
export const SECOES_ANTIGAS: ReadonlyMap<string, Secao> = new Map<string, Secao>([['store', 'loja']]);

/** A seção pedida no endereço (?secao=), já com o id antigo trocado pelo novo; sem uma válida, a visão geral. */
export function secaoDoEndereco(pedida: string | undefined): Secao {
  const id = (pedida && SECOES_ANTIGAS.get(pedida)) || pedida;
  return SECOES.find((s) => s.id === id)?.id ?? 'visao';
}

/** Indicar com um foco (os conteúdos que fecham uma lacuna de competência, no lugar da dimensão do grupo). */
export interface FocoDaIndicacao {
  rotulo: string;
  titulos: Titulo[];
}

export type FazDoCopiloto =
  | {
      tipo: 'mensagem';
      mensagem: TipoDeMensagem;
      lideres: EvolucaoDoLider[];
      titulo?: Titulo;
      prazo?: string;
      mentoria?: Mentoria;
    }
  | { tipo: 'indicar'; lideres: EvolucaoDoLider[]; foco?: FocoDaIndicacao }
  | { tipo: 'secao'; secao: Secao; ancora?: string };

export type IconeDoCopiloto =
  'parou' | 'risco' | 'prazo' | 'conquista' | 'pdi' | 'convite' | 'indicar' | 'mentoria';

export interface AcaoDoCopiloto {
  id: string;
  prioridade: number;
  icone: IconeDoCopiloto;
  titulo: string;
  porque: string;
  botao: string;
  faz: FazDoCopiloto;
}

export interface ContextoDoCopiloto {
  linhas: LiderCompleto[];
  resumo: ResumoDoTime;
  podemParar: { e: EvolucaoDoLider; risco: Risco }[];
  obrigatorias: ObrigatoriaDoTime[];
  pdi: ReturnType<typeof pdiDoTime>;
  agenda: MentoriaDoTime[];
  lacunas: CompetenciaDoTime[];
  avaliacoes: ReturnType<typeof avaliacoesDoTime>;
  pesquisa: ReturnType<typeof pesquisaDoTime>;
  impacto: ReturnType<typeof impactoDoTime>;
  dimensaoFraca: string;
  parteDaFraca: number;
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
 * O que o copiloto sugere, da mais urgente para a menos: cada sugestão já com a ação. É de exemplo,
 * escrito por regras a partir dos números da aba (o uso já é de verdade; PDI e prazos, não).
 */
export function acoesDoCopiloto(c: ContextoDoCopiloto): AcaoDoCopiloto[] {
  const acoes: AcaoDoCopiloto[] = [];
  const pararam = c.linhas.filter((l) => l.e.situacao === 'PAROU').map((l) => l.e);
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
  for (const o of c.obrigatorias) {
    const atrasados = o.lideres.filter((l) => l.estado === 'atrasado').map((l) => l.e);
    if (!atrasados.length || o.o.prazoEm > 30) continue;
    acoes.push({
      id: `prazo-${o.o.titulo.id}`,
      prioridade: 85,
      icone: 'prazo',
      titulo: `${lideresDe(atrasados.length)} ${atrasados.length === 1 ? 'está atrasado' : 'estão atrasados'} em ${o.o.titulo.nome}`,
      porque:
        o.o.prazoEm >= 0
          ? `O prazo vence em ${dataPorExtenso(o.o.prazoEm)}. ${nomes(atrasados)}.`
          : `O prazo venceu há ${-o.o.prazoEm} dias. ${nomes(atrasados)}.`,
      botao: atrasados.length === 1 ? 'Lembrar do prazo' : `Lembrar os ${atrasados.length}`,
      faz: {
        tipo: 'mensagem',
        mensagem: 'prazo',
        lideres: atrasados,
        titulo: o.o.titulo,
        prazo: o.o.prazoEm >= 0 ? `vence em ${dataPorExtenso(o.o.prazoEm)}` : 'já venceu',
      },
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
      porque: `${nomes(pararam)} não ${pararam.length === 1 ? 'entra' : 'entram'} no portal há mais de 2 semanas. Uma mensagem sua, com o conteúdo em que pararam, costuma trazer de volta.`,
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
  if (c.pdi.checkinsAtrasados) {
    acoes.push({
      id: 'checkins',
      prioridade: 70,
      icone: 'pdi',
      titulo:
        c.pdi.checkinsAtrasados === 1
          ? '1 check-in de PDI está atrasado'
          : `${c.pdi.checkinsAtrasados} check-ins de PDI estão atrasados`,
      porque: `${c.pdi.atrasadas === 1 ? '1 ação do PDI está atrasada' : c.pdi.atrasadas + ' ações do PDI estão atrasadas'} no time. A pauta do 1:1 já vem pronta.`,
      botao: 'Ver os PDIs',
      faz: { tipo: 'secao', secao: 'metas', ancora: 'pdi' },
    });
  }
  const lacuna = c.lacunas[0];
  if (lacuna) {
    acoes.push({
      id: 'lacuna',
      prioridade: 60,
      icone: 'indicar',
      titulo: `${lideresDe(lacuna.abaixo.length)} abaixo do esperado em ${lacuna.c.nome}`,
      porque: `É a maior lacuna medida nas avaliações. ${lacuna.titulos[0] ? `${lacuna.titulos[0].nome} trabalha essa competência.` : ''}`,
      botao: 'Indicar um conteúdo',
      faz: {
        tipo: 'indicar',
        lideres: lacuna.abaixo,
        foco: { rotulo: `Para ${lacuna.c.nome}, a maior lacuna do time`, titulos: lacuna.titulos },
      },
    });
  }
  if (c.resumo.semConta.length) {
    acoes.push({
      id: 'convite',
      prioridade: 55,
      icone: 'convite',
      titulo:
        c.resumo.semConta.length === 1
          ? '1 líder ainda não criou o acesso'
          : `${numero(c.resumo.semConta.length)} líderes ainda não criaram o acesso`,
      porque: `${nomes(c.resumo.semConta)} ${c.resumo.semConta.length === 1 ? 'respondeu' : 'responderam'} o diagnóstico, mas não ${c.resumo.semConta.length === 1 ? 'entrou' : 'entraram'} no portal.`,
      botao: 'Mandar o convite',
      faz: { tipo: 'mensagem', mensagem: 'convidar', lideres: c.resumo.semConta },
    });
  }
  const proxima = c.agenda
    .filter((a) => a.m.emDias >= 0)
    .sort((a, b) => a.m.emDias - b.m.emDias)[0];
  if (proxima?.convidaveis.length) {
    acoes.push({
      id: 'mentoria',
      prioridade: 50,
      icone: 'mentoria',
      titulo: `Mentoria ao vivo ${dataPorExtenso(proxima.m.emDias, true)}, às ${proxima.m.hora}`,
      porque: `"${proxima.m.titulo}", com ${proxima.m.mentor}. ${lideresDe(proxima.inscritos.length)} do time ${proxima.inscritos.length === 1 ? 'inscrito' : 'inscritos'}; ${proxima.convidaveis.length} ainda não.`,
      botao: 'Convidar o time',
      faz: {
        tipo: 'mensagem',
        mensagem: 'mentoria',
        lideres: proxima.convidaveis,
        mentoria: proxima.m,
      },
    });
  }
  acoes.push({
    id: 'dimensao',
    prioridade: 40,
    icone: 'indicar',
    titulo: `O ponto mais frágil do grupo é ${c.dimensaoFraca}`,
    porque: `${porcentagem(c.parteDaFraca)} do que o time assistiu trabalha essa dimensão. Indique um conteúdo para todos de uma vez.`,
    botao: 'Indicar um conteúdo',
    faz: { tipo: 'indicar', lideres: c.linhas.map((l) => l.e) },
  });
  return acoes.sort((a, b) => b.prioridade - a.prioridade);
}

/** O resumo dos últimos 30 dias, em três frases curtas. */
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
  const lacuna = c.lacunas[0];
  frases.push(
    lacuna
      ? `A maior lacuna nas avaliações é ${lacuna.c.nome}: ${lideresDe(lacuna.abaixo.length)} abaixo do esperado para o cargo.`
      : `O ponto mais frágil do grupo no diagnóstico é ${c.dimensaoFraca}.`,
  );
  return frases;
}

export interface PerguntaDoCopiloto {
  pergunta: string;
  resposta: string;
  secao: Secao;
  botao: string;
}

/** As perguntas prontas (o copiloto de exemplo responde só a elas, com os números da aba). */
export function perguntasDoCopiloto(c: ContextoDoCopiloto): PerguntaDoCopiloto[] {
  const alto = c.podemParar.filter((p) => p.risco.nivel === 'alto');
  const medio = c.podemParar.filter((p) => p.risco.nivel === 'medio');
  const top = c.resumo.maisAssistidos[0];
  const dim = c.resumo.porDimensao[0];
  const atrasadosPdi = c.pdi.linhas.filter((l) => l.x.pdi?.estado === 'atrasado').map((l) => l.e);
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
          : 'Ninguém com sinal de que vai parar. O time está no ritmo.',
      secao: 'lideres',
      botao: 'Ver os líderes',
    },
    {
      pergunta: 'Como está o PDI do time?',
      resposta: `${numero(c.pdi.com)} de ${numero(c.pdi.total)} líderes têm PDI. Das ${numero(c.pdi.acoes)} ações, ${numero(c.pdi.feitas)} estão feitas e ${numero(c.pdi.atrasadas)} atrasadas.${
        atrasadosPdi.length ? ` O PDI de ${nomes(atrasadosPdi, 2)} está atrasado.` : ''
      } ${c.pdi.checkinsNaSemana === 1 ? '1 check-in cai' : c.pdi.checkinsNaSemana + ' check-ins caem'} nesta semana.`,
      secao: 'metas',
      botao: 'Ver os PDIs',
    },
    {
      pergunta: 'O que o time mais estudou?',
      resposta: top
        ? `${top.titulo.nome} lidera, com ${lideresDe(top.lideres)}. Por dimensão, ${dim?.nome ?? 'Direção'} ficou com ${porcentagem(dim?.parte ?? 0)} do tempo; ${c.dimensaoFraca}, o ponto mais frágil, com ${porcentagem(c.parteDaFraca)}.`
        : 'O time ainda não assistiu nada no portal.',
      secao: 'conteudos',
      botao: 'Ver os conteúdos',
    },
    {
      pergunta: 'O portal está dando resultado?',
      resposta: `Nas avaliações, a nota média é ${c.avaliacoes.media?.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) ?? '—'}. ${c.avaliacoes.total ? `${porcentagem(c.avaliacoes.aprovados / c.avaliacoes.total)} das avaliações tiveram 7 ou mais. ` : ''}Na pesquisa, as equipes de quem está ativo no portal dão ${
        c.impacto.ativos.pesquisa?.toLocaleString('pt-BR') ?? '—'
      }, contra ${c.impacto.outros.pesquisa?.toLocaleString('pt-BR') ?? '—'} das outras.`,
      secao: 'impacto',
      botao: 'Ver o impacto',
    },
  ];
}
