import { Titulo } from '../../portal/catalogo';
import { primeiroNome } from '../dados-rh';
import { EvolucaoDoLider, SituacaoNoPortal } from './dados-exemplo';
import { BLOCOS_DO_DIA, DIAS_DA_SEMANA, NivelDeRisco, Risco } from './dados-lider';
import { Indicacao } from './mensagens-portal';
import { fraseDaSituacao, haQuanto, porcentagem, SITUACOES, variacao } from './situacoes';
import { dataDiasAtras, diasAtras, usoDe } from './uso-real';

/**
 * O relatório de um líder na aba Conteúdos, para a equipe decidir: o que a aba mostra (a situação, o
 * risco, os números do mês e os conteúdos) e o que só cabe num arquivo (o tempo em cada conteúdo, as
 * indicações e os próximos passos sugeridos). Cada aba tem o relatório dela: o tempo semana a semana, o
 * dia a dia e os horários ficam no ritmo de estudo (ritmo-do-lider.ts); as notas e as tentativas das
 * avaliações dos módulos, na aba Avaliações (avaliacoes-do-lider.ts).
 * Sai das mesmas contas da tela; o PDF (pela impressão) e a planilha do Excel usam este mesmo relatório.
 * Do diagnóstico, nada: o resultado individual fica com o líder.
 */

/** "das 6h às 9h". */
export function faixaDoBloco(bloco: number): string {
  const [de, ate] = BLOCOS_DO_DIA[bloco].split('–');
  return `das ${de} às ${ate}`;
}

/** "na terça, das 6h às 9h". */
export function textoDoHorario(h: { dia: number; bloco: number }): string {
  return `${h.dia >= 5 ? 'no' : 'na'} ${DIAS_DA_SEMANA[h.dia].toLocaleLowerCase('pt-BR')}, ${faixaDoBloco(h.bloco)}`;
}

/** Como ler o relatório (o rodapé do PDF e o fim do Resumo da planilha). */
export const COMO_LER_O_RELATORIO = [
  'Tempo assistido: minutos de vídeo tocando no Portal do Líder (avançar o vídeo não conta). As visitas medem o tempo com o portal aberto.',
  'O tempo em cada conteúdo cobre os últimos 91 dias. Semana a semana, o dia a dia e os horários estão no ritmo de estudo.',
  'As notas das avaliações dos módulos, tentativa a tentativa, estão na aba Avaliações, com o PDF e o Excel dela.',
  'Datas e horários no horário de Brasília, com os dados do momento em que o relatório foi gerado.',
];

export type EstadoDoConteudo = 'Concluído' | 'Em andamento';
export type EstadoDaIndicacao = 'Concluiu' | 'Em andamento' | 'Ainda não começou';
/** alerta: agir já; atencao: esta semana; neutro: quando puder; bom: reconhecer. */
export type TomDoPasso = 'alerta' | 'atencao' | 'neutro' | 'bom';

/** Como cada passo aparece (o PDF e a planilha usam os mesmos nomes). */
export const PRIORIDADE_DO_PASSO: Record<TomDoPasso, string> = {
  alerta: 'Agir já',
  atencao: 'Esta semana',
  neutro: 'Quando puder',
  bom: 'Reconhecer',
};

/** As datas vão em AAAA-MM-DD (no dia de Brasília). */
export interface LinhaDeConteudo {
  id: string;
  nome: string;
  categoria: string;
  estado: EstadoDoConteudo;
  /** 0 a 1 (1 no concluído). */
  progresso: number;
  /** "Módulo 1 · Aula 3" (null no concluído e no conteúdo de um vídeo só). */
  ondeParou: string | null;
  ultimaAtividade: string;
  ultimaHa: number;
  concluidoEm: string | null;
  /** Assistidos nos últimos 91 dias (o que veio antes não fica guardado hora a hora). */
  minutos: number;
  /** "Amei", "Gostei" ou "Não gostou" (null: não marcou). */
  curtida: string | null;
  indicadoEm: string | null;
}

export interface LinhaDeIndicacao {
  conteudo: string;
  categoria: string;
  indicadoEm: string;
  indicadoHa: number;
  estado: EstadoDaIndicacao;
  /** 0 a 1 (null: ainda não começou). */
  progresso: number | null;
}

export interface PassoSugerido {
  tom: TomDoPasso;
  titulo: string;
  detalhe: string;
}

export interface UsoDoRelatorio {
  desde: string | null;
  desdeHa: number | null;
  ultimoAcesso: string | null;
  ultimoAcessoHa: number | null;
  minutosMes: number;
  minutosMesAnterior: number;
  /** Contra os 30 dias anteriores (null: sem base para comparar). */
  variacao: { texto: string; curto: string; subiu: boolean } | null;
  minutosTotal: number;
  diasAtivos: number;
  sequencia: number;
  visitasMes: number;
  /** A visita média nos últimos 30 dias, em minutos (null: nenhuma visita). */
  visitaMedia: number | null;
  /** A parte do tempo assistido no celular, nos 91 dias (null: nada assistido). */
  celular: number | null;
  /** "na terça, das 6h às 9h" (null: nada assistido). */
  horario: string | null;
  /** O mesmo horário em partes: "Terça" e "das 6h às 9h". */
  quando: { dia: string; faixa: string } | null;
  emAndamento: number;
  concluidos: number;
  concluidosNoMes: number;
}

export interface RelatorioDoLider {
  /** Quando saiu, no horário de Brasília (AAAA-MM-DDTHH:mm). */
  geradoEm: string;
  /** Hoje em Brasília (AAAA-MM-DD): as datas e os "há N dias" partem dele. */
  hoje: string;
  lider: { nome: string; primeiroNome: string; cargo: string | null; email: string };
  situacao: { codigo: SituacaoNoPortal; rotulo: string; frase: string };
  risco: { nivel: NivelDeRisco; motivos: string[] } | null;
  temConta: boolean;
  uso: UsoDoRelatorio;
  /** Os em andamento primeiro (a atividade mais recente antes), depois os concluídos. */
  conteudos: LinhaDeConteudo[];
  indicacoes: LinhaDeIndicacao[];
  passos: PassoSugerido[];
}

export interface ContextoDoRelatorio {
  hoje: string;
  agora: Date;
  risco: Risco | null;
  horario: { dia: number; bloco: number; celular: number } | null;
  indicacoes: Indicacao[];
  tituloPorId: (id: string) => Titulo | null;
  categoriaDe: (t: Titulo) => string;
}

const CURTIDAS: Record<string, string> = { amei: 'Amei', gostei: 'Gostei', nao: 'Não gostou' };
const TONS: Record<TomDoPasso, number> = { alerta: 0, atencao: 1, neutro: 2, bom: 3 };

const NO_FUSO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** AAAA-MM-DDTHH:mm no horário de Brasília. */
export function emBrasilia(d: Date): string {
  const p = Object.fromEntries(NO_FUSO.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p['year']}-${p['month']}-${p['day']}T${p['hour']}:${p['minute']}`;
}

/** "a", "a e b", "a, b e c"; passando de `ate`, o resto vira "e mais N". */
function juntar(itens: string[], ate = Number.POSITIVE_INFINITY): string {
  if (itens.length > ate) return `${itens.slice(0, ate).join(', ')} e mais ${itens.length - ate}`;
  return itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] ?? '');
}

const minuscula = (s: string) => s.charAt(0).toLocaleLowerCase('pt-BR') + s.slice(1);
const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);

/** Monta o relatório de um líder com o uso de verdade (o mesmo que a aba já calculou). */
export function montarRelatorio(e: EvolucaoDoLider, c: ContextoDoRelatorio): RelatorioDoLider {
  const uso = usoDe(e);
  const data = (dias: number) => dataDiasAtras(c.hoje, dias);
  const dataDe = (ms: number) => data(diasAtras(ms, c.hoje));

  const minutosPorConteudo = new Map<string, number>();
  for (const h of uso?.horas ?? [])
    minutosPorConteudo.set(h.conteudo, (minutosPorConteudo.get(h.conteudo) ?? 0) + h.segundos / 60);
  const indicadoEm = new Map<string, number>();
  for (const i of c.indicacoes)
    if (!indicadoEm.has(i.tituloId)) indicadoEm.set(i.tituloId, i.quando);

  const emAndamento = e.conteudos.filter((t) => t.concluidoHa === null);
  const concluidos = e.conteudos.filter((t) => t.concluidoHa !== null);
  const ordenados = [...emAndamento, ...concluidos];

  const conteudos = ordenados.map((t): LinhaDeConteudo => {
    const indicado = indicadoEm.get(t.titulo.id);
    return {
      id: t.titulo.id,
      nome: t.titulo.nome,
      categoria: t.categoria.nome,
      estado: t.concluidoHa !== null ? 'Concluído' : 'Em andamento',
      progresso: t.concluidoHa !== null ? 1 : t.progresso,
      ondeParou: t.concluidoHa !== null ? null : t.aula,
      ultimaAtividade: data(t.ultimaHa),
      ultimaHa: t.ultimaHa,
      concluidoEm: t.concluidoHa !== null ? data(t.concluidoHa) : null,
      minutos: Math.round(minutosPorConteudo.get(t.titulo.id) ?? 0),
      curtida: CURTIDAS[uso?.avaliacoes[t.titulo.id] ?? ''] ?? null,
      indicadoEm: indicado === undefined ? null : dataDe(indicado),
    };
  });

  const visitas = uso?.visitas ?? [];
  const doMes = visitas.filter(([dia]) => dia < 30);
  const duracoes = doMes.map(([, segundos]) => segundos).filter((s) => s > 0);
  const v = variacao(e.minutosMes, e.minutosMesAnterior);

  const indicacoes = c.indicacoes.flatMap((i): LinhaDeIndicacao[] => {
    const t = c.tituloPorId(i.tituloId);
    if (!t) return [];
    const feito = uso?.comecados[t.id];
    return [
      {
        conteudo: t.nome,
        categoria: c.categoriaDe(t),
        indicadoEm: dataDe(i.quando),
        indicadoHa: diasAtras(i.quando, c.hoje),
        estado: !feito ? 'Ainda não começou' : feito.concluido ? 'Concluiu' : 'Em andamento',
        progresso: feito ? (feito.concluido ? 1 : feito.parte) : null,
      },
    ];
  });

  const semPassos: Omit<RelatorioDoLider, 'passos'> = {
    geradoEm: emBrasilia(c.agora),
    hoje: c.hoje,
    lider: {
      nome: e.lider.nome,
      primeiroNome: primeiroNome(e.lider.nome),
      cargo: e.lider.cargo,
      email: e.lider.email,
    },
    situacao: {
      codigo: e.situacao,
      rotulo: SITUACOES[e.situacao].rotulo,
      frase: fraseDaSituacao(e),
    },
    risco: c.risco ? { nivel: c.risco.nivel, motivos: c.risco.motivos } : null,
    temConta: e.contaHa !== null,
    uso: {
      desde: e.contaHa === null ? null : data(e.contaHa),
      desdeHa: e.contaHa,
      ultimoAcesso: e.ultimoAcessoHa === null ? null : data(e.ultimoAcessoHa),
      ultimoAcessoHa: e.ultimoAcessoHa,
      minutosMes: e.minutosMes,
      minutosMesAnterior: e.minutosMesAnterior,
      variacao: v,
      minutosTotal: e.minutosTotal,
      diasAtivos: e.diasAtivos,
      sequencia: e.sequencia,
      visitasMes: doMes.length,
      visitaMedia: duracoes.length
        ? Math.max(1, Math.round(duracoes.reduce((t, s) => t + s, 0) / duracoes.length / 60))
        : null,
      celular: c.horario ? c.horario.celular : null,
      horario: c.horario ? textoDoHorario(c.horario) : null,
      quando: c.horario
        ? { dia: DIAS_DA_SEMANA[c.horario.dia], faixa: faixaDoBloco(c.horario.bloco) }
        : null,
      emAndamento: emAndamento.length,
      concluidos: concluidos.length,
      concluidosNoMes: concluidos.filter((t) => (t.concluidoHa ?? 99) < 30).length,
    },
    conteudos,
    indicacoes,
  };
  const ultimoVideo = (uso?.dias ?? []).findIndex((m) => m > 0);
  return {
    ...semPassos,
    passos: passosSugeridos(semPassos, {
      contaHa: e.contaHa,
      ultimoVideoHa: ultimoVideo < 0 ? null : ultimoVideo,
    }),
  };
}

/**
 * O que fazer agora, pelo que o relatório mostra (no máximo 5, o mais urgente primeiro): conversar com
 * quem parou, lembrar quem desacelerou, destravar o conteúdo parado, lembrar o que foi indicado e
 * reconhecer quem avança. Os passos das notas (reforçar, pedir as avaliações que faltam) ficam no
 * relatório da aba Avaliações.
 */
function passosSugeridos(
  r: Omit<RelatorioDoLider, 'passos'>,
  dias: { contaHa: number | null; ultimoVideoHa: number | null },
): PassoSugerido[] {
  const nome = r.lider.primeiroNome;
  if (!r.temConta) {
    return [
      {
        tom: 'atencao',
        titulo: `Convide ${nome} para o portal`,
        detalhe: `${nome} ainda não criou a conta no Portal do Líder.`,
      },
    ];
  }
  const passos: PassoSugerido[] = [];
  const s = r.situacao.codigo;
  const andamento = r.conteudos.find((t) => t.estado === 'Em andamento');
  const motivosUsados: string[] = [];

  if (s === 'NAO_COMECOU') {
    passos.push({
      tom: 'atencao',
      titulo: `Ajude ${nome} a começar`,
      detalhe: `Criou a conta ${haQuanto(dias.contaHa)}, mas ainda não assistiu a nenhuma aula. Combine um horário e indique um conteúdo para o primeiro passo.`,
    });
  } else if (s === 'PAROU') {
    const parado = `Não assiste a nenhuma aula ${dias.ultimoVideoHa === null ? 'há mais de 3 meses' : haQuanto(dias.ultimoVideoHa)}.`;
    const volta = andamento
      ? ` Combine a volta por ${andamento.nome}, que ficou em ${porcentagem(andamento.progresso)}.`
      : ' Combine um horário e indique um conteúdo para começar.';
    passos.push({
      tom: 'alerta',
      titulo: `Converse com ${nome} esta semana`,
      detalhe: parado + volta,
    });
  } else if (s === 'DESACELEROU' || r.risco?.nivel === 'alto') {
    const motivos = r.risco?.motivos.slice(0, 2) ?? [];
    motivosUsados.push(...motivos);
    const porque = motivos.length
      ? juntar(motivos.map((m, i) => (i ? minuscula(m) : m)))
      : 'O ritmo caiu nas últimas semanas';
    passos.push({
      tom: 'atencao',
      titulo: `Mande um lembrete para ${nome}`,
      detalhe: `${porque}. Um lembrete agora costuma bastar.`,
    });
  }

  const parado = r.conteudos.find((t) => t.estado === 'Em andamento' && t.ultimaHa >= 10);
  if (parado && s !== 'PAROU' && !motivosUsados.some((m) => m.includes(parado.nome))) {
    passos.push({
      tom: 'atencao',
      titulo: `Ajude a retomar ${parado.nome}`,
      detalhe: `Parou${parado.ondeParou ? ` em ${parado.ondeParou}` : ''} ${haQuanto(parado.ultimaHa)}, com ${porcentagem(parado.progresso)} feito.`,
    });
  }

  const esquecidas = r.indicacoes.filter(
    (i) => i.estado === 'Ainda não começou' && i.indicadoHa >= 7,
  );
  if (esquecidas.length === 1) {
    passos.push({
      tom: 'neutro',
      titulo: `Lembre ${nome} de ${esquecidas[0].conteudo}`,
      detalhe: `Foi indicado ${haQuanto(esquecidas[0].indicadoHa)} e ainda não começou.`,
    });
  } else if (esquecidas.length > 1) {
    passos.push({
      tom: 'neutro',
      titulo: `Lembre ${nome} dos ${esquecidas.length} conteúdos indicados`,
      detalhe: `${juntar(
        esquecidas.map((i) => i.conteudo),
        3,
      )}: indicados há uma semana ou mais e ainda sem começar.`,
    });
  }

  if (s !== 'PAROU' && s !== 'DESACELEROU' && (s === 'ACELERANDO' || r.uso.concluidosNoMes >= 2)) {
    const fatos: string[] = [];
    if (r.uso.concluidosNoMes)
      fatos.push(
        `${r.uso.concluidosNoMes} ${r.uso.concluidosNoMes === 1 ? 'conteúdo concluído' : 'conteúdos concluídos'} nos últimos 30 dias`,
      );
    if (s === 'ACELERANDO') fatos.push('mais tempo no portal a cada semana');
    passos.push({
      tom: 'bom',
      titulo: `Reconheça o avanço de ${nome}`,
      detalhe: `${maiuscula(juntar(fatos))}.`,
    });
  }

  if (!passos.length) {
    passos.push({
      tom: 'neutro',
      titulo: `Indique o próximo conteúdo para ${nome}`,
      detalhe: `${nome} está em dia. Uma indicação ajuda a manter o ritmo.`,
    });
  }
  return passos.sort((a, b) => TONS[a.tom] - TONS[b.tom]).slice(0, 5);
}
