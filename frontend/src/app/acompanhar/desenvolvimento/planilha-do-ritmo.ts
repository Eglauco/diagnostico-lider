import { numero } from '../../compartilhado/formatos';
import { AbaDaPlanilha, Celula, EstiloDaCelula, letraDaColuna, planilhaXlsx, TIPO_XLSX } from '../../compartilhado/xlsx';
import { BLOCOS_DO_DIA, DIAS_DA_SEMANA } from './dados-lider';
import {
  Comparacao,
  comparar,
  dataCurta,
  DiaDoHistorico,
  Granularidade,
  HorariosDoPeriodo,
  PeriodoDoHistorico,
  tempo,
  textoDaVariacao,
  textoDoPico,
} from './historico-do-lider';
import { CHIP_DA_SITUACAO, tabela } from './planilha-do-lider';
import { emBrasilia } from './relatorio-do-lider';
import { COMO_LER_O_RITMO, faixaDoDia, FAIXAS_DO_DIA, HistoricoInteiro, RitmoDoLider } from './ritmo-do-lider';

/**
 * O ritmo de estudo no Excel, com o histórico inteiro (até 3 anos): o Resumo (quem é, como está agora e
 * desde o começo), uma aba para cada jeito de ver (semanas, meses, semestres e anos, com o total no fim),
 * o dia a dia, os horários e o tempo em cada conteúdo. O PDF da aba traz só o período da tela.
 */

const texto = (valor: string | null | undefined, estilo: EstiloDaCelula = 'texto'): Celula => ({ valor: valor || null, estilo });
const inteiro = (valor: number | null, estilo: EstiloDaCelula = 'inteiro'): Celula => ({ valor, estilo });
const data = (iso: string | null): Celula => ({ valor: iso ? { data: iso } : null, estilo: 'data' });
const parte = (valor: number | null): Celula => ({ valor, estilo: 'porcentagem' });
const cabecalho = (titulos: string[]): Celula[] => titulos.map((valor) => ({ valor, estilo: 'cabecalho' }));
const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
const soma = (valores: number[]) => valores.reduce((t, v) => t + v, 0);
const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;

/** Minutos inteiros; algum vídeo vale ao menos 1 min (como no calendário, que pinta qualquer tempo). */
const redondo = (minutos: number) => (minutos > 0 ? Math.max(1, Math.round(minutos)) : 0);
const minutosDe = (segundos: number) => redondo(segundos / 60);

/**
 * Minutos inteiros que somam `alvo`: cada um para baixo (algum vídeo, ao menos 1) e o que falta vai para
 * os de maior resto (o que sobra sai dos de menor). Assim o total dos horários bate com o do dia a dia.
 */
function repartir(valores: number[], alvo: number): number[] {
  const inteiros = valores.map((v) => (v > 0 ? Math.max(1, Math.floor(v)) : 0));
  const comVideo = valores.map((v, i) => ({ i, resto: v - inteiros[i] })).filter(({ i }) => valores[i] > 0);
  if (!comVideo.length) return inteiros;
  let diferenca = alvo - soma(inteiros);
  comVideo.sort((a, b) => b.resto - a.resto);
  for (let k = 0; diferenca > 0; k = (k + 1) % comVideo.length, diferenca--) inteiros[comVideo[k].i]++;
  const podeTirar = comVideo.reverse();
  for (let k = 0, voltas = 0; diferenca < 0 && voltas < podeTirar.length * 4; k = (k + 1) % podeTirar.length, voltas++) {
    if (inteiros[podeTirar[k].i] > 1) {
      inteiros[podeTirar[k].i]--;
      diferenca++;
    }
  }
  return inteiros;
}

/** "a, b e c". */
function juntar(itens: string[]): string {
  return itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] ?? '');
}

// ---------------------------------------------------------------- os jeitos de ver

interface JeitoNaPlanilha {
  g: Granularidade;
  aba: string;
  titulo: string;
  coluna: string;
  explica: string;
}

const JEITOS: JeitoNaPlanilha[] = [
  { g: 'semana', aba: 'Semanas', titulo: 'Semana a semana', coluna: 'Semana', explica: 'Semanas de 7 dias que terminam hoje, da mais recente para a mais antiga.' },
  { g: 'mes', aba: 'Meses', titulo: 'Mês a mês', coluna: 'Mês', explica: 'Os meses do calendário, do mais recente para o mais antigo.' },
  { g: 'semestre', aba: 'Semestres', titulo: 'Semestre a semestre', coluna: 'Semestre', explica: 'De janeiro a junho e de julho a dezembro, do mais recente para o mais antigo.' },
  { g: 'ano', aba: 'Anos', titulo: 'Ano a ano', coluna: 'Ano', explica: 'Os anos do calendário, do mais recente para o mais antigo.' },
];

const listaDo = (t: HistoricoInteiro, g: Granularidade): PeriodoDoHistorico[] => ({ semana: t.semanas, mes: t.meses, semestre: t.semestres, ano: t.anos })[g];

/**
 * A linha do Excel (a partir de 1) do primeiro período nas abas de cada jeito e do primeiro dia na aba Dia
 * a dia: depois do título, da explicação e do cabeçalho.
 */
const PRIMEIRA_LINHA = 4;

function observacao(p: PeriodoDoHistorico, g: Granularidade): string {
  const partes = [p.atual ? (g === 'semana' ? 'Os últimos 7 dias' : 'Até hoje') : '', p.inteiro ? '' : 'desde que criou o acesso'].filter(Boolean);
  return maiuscula(partes.join(', '));
}

/** Os números de um período somados dia a dia, com os minutos de cada dia já inteiros: o que as fórmulas tiram da aba Dia a dia. */
interface SomaDosDias {
  minutos: number;
  celular: number;
  acesso: number;
  video: number;
  visitas: number;
  aberto: number;
}

function somaDosDias(dias: DiaDoHistorico[], p: PeriodoDoHistorico): SomaDosDias {
  const s: SomaDosDias = { minutos: 0, celular: 0, acesso: 0, video: 0, visitas: 0, aberto: 0 };
  for (const d of dias) {
    if (d.data < p.inicio || d.data > p.fim) continue;
    s.minutos += minutosDe(d.segundos);
    s.celular += minutosDe(d.noCelular);
    s.acesso += d.acessou ? 1 : 0;
    s.video += d.segundos > 0 ? 1 : 0;
    s.visitas += d.visitas;
    s.aberto += minutosDe(d.aberto);
  }
  return s;
}

/**
 * Uma aba de períodos: do mais recente para o mais antigo, com o total no fim. Os números são fórmulas que
 * somam a aba Dia a dia entre o De e o Até (com o resultado já guardado): os totais batem com ela e entre
 * as abas, e mudar um dia lá muda os períodos aqui. A comparação com o anterior é a da tela.
 */
function porPeriodo(j: JeitoNaPlanilha, nome: string, t: HistoricoInteiro): AbaDaPlanilha {
  const lista = listaDo(t, j.g);
  const ultimoDia = PRIMEIRA_LINHA + t.dias.length - 1;
  const doDia = (coluna: string) => `'Dia a dia'!$${coluna}$${PRIMEIRA_LINHA}:$${coluna}$${ultimoDia}`;
  const somas: SomaDosDias[] = [];
  const linhas: Celula[][] = [];
  for (let i = lista.length - 1; i >= 0; i--) {
    const p = lista[i];
    const s = somaDosDias(t.dias, p);
    const c = comparar(lista, i, j.g, t.dias);
    const l = PRIMEIRA_LINHA + linhas.length;
    const noPeriodo = `${doDia('A')},">="&B${l},${doDia('A')},"<="&C${l}`;
    somas.push(s);
    linhas.push([
      texto(p.nome, 'textoForte'),
      data(p.inicio),
      data(p.fim),
      { valor: s.minutos, estilo: 'inteiro', formula: `SUMIFS(${doDia('D')},${noPeriodo})` },
      { valor: s.acesso, estilo: 'inteiro', formula: `COUNTIFS(${noPeriodo},${doDia('C')},"Sim")` },
      { valor: s.video, estilo: 'inteiro', formula: `COUNTIFS(${noPeriodo},${doDia('D')},">0")` },
      { valor: p.dias, estilo: 'inteiro', formula: `C${l}-B${l}+1` },
      { valor: s.visitas, estilo: 'inteiro', formula: `SUMIFS(${doDia('F')},${noPeriodo})` },
      { valor: s.aberto, estilo: 'inteiro', formula: `SUMIFS(${doDia('H')},${noPeriodo})` },
      { valor: s.minutos ? s.celular / s.minutos : null, estilo: 'porcentagem', formula: `IF(D${l}=0,"",SUMIFS(${doDia('E')},${noPeriodo})/D${l})` },
      parte(c?.variacao === null || c?.variacao === undefined ? null : c.variacao / 100),
      texto(observacao(p, j.g)),
    ]);
  }

  const de = PRIMEIRA_LINHA;
  const ate = PRIMEIRA_LINHA + lista.length - 1;
  const total = ate + 1;
  const somaDa = (coluna: string, valores: number[]): Celula => ({ valor: soma(valores), estilo: 'inteiroForte', formula: `SUM(${coluna}${de}:${coluna}${ate})` });
  const minutos = soma(somas.map((s) => s.minutos));
  const totais: Celula[] = [
    texto('Total', 'textoForte'),
    texto(null),
    texto(null),
    somaDa('D', somas.map((s) => s.minutos)),
    somaDa('E', somas.map((s) => s.acesso)),
    somaDa('F', somas.map((s) => s.video)),
    somaDa('G', lista.map((p) => p.dias)),
    somaDa('H', somas.map((s) => s.visitas)),
    somaDa('I', somas.map((s) => s.aberto)),
    // A parte no celular do total: os minutos no celular de todos os dias sobre os minutos de todos.
    { valor: minutos > 0 ? soma(somas.map((s) => s.celular)) / minutos : null, estilo: 'porcentagem', formula: `IF(D${total}=0,"",SUM(${doDia('E')})/D${total})` },
    texto(null),
    texto(null),
  ];

  return {
    nome: j.aba,
    larguras: [22, 12, 12, 13, 12, 12, 12, 10, 15, 12, 12, 30],
    linhas: [
      [texto(`${j.titulo} de ${nome}`, 'titulo')],
      [texto(`${j.explica} O de hoje vai até hoje e é comparado com o anterior até o mesmo ponto.`, 'subtitulo')],
      cabecalho([
        j.coluna,
        'De',
        'Até',
        'Minutos assistidos',
        'Dias com acesso',
        'Dias com vídeo',
        'Dias no período',
        'Visitas',
        'Tempo com o portal aberto (min)',
        'Parte no celular',
        'Contra o anterior',
        'Observação',
      ]),
      ...(linhas.length ? [...linhas, totais] : [[texto('Ainda sem períodos.', 'subtitulo')]]),
    ],
    alturas: { 0: 26 },
    congelar: 3,
    semGrade: true,
  };
}

// ---------------------------------------------------------------- o resumo

const AGORA: [Granularidade, string][] = [
  ['semana', 'Últimos 7 dias'],
  ['mes', 'Este mês, até hoje'],
  ['semestre', 'Este semestre, até hoje'],
  ['ano', 'Este ano, até hoje'],
];

function comoFoi(p: PeriodoDoHistorico, c: Comparacao | null): string {
  const foi = `${tempo(p.minutos)}, com vídeo em ${plural(p.diasAssistindo, 'dia', 'dias')} de ${numero(p.dias)}.`;
  if (!c) return `${foi} ${p.inteiro ? 'Sem o período anterior inteiro para comparar.' : 'O acesso começou neste período: ainda sem comparação.'}`;
  const anterior = c.contra.replace(/^contra /, '');
  if (c.variacao === null) return `${foi} Nada assistido no período anterior (${anterior}).`;
  if (c.variacao === 0) return `${foi} O mesmo tempo que ${anterior} (${tempo(c.antes)}).`;
  return `${foi} ${textoDaVariacao(c.variacao)} ${c.contra} (${tempo(c.antes)}).`;
}

/** [o indicador, o valor, o que quer dizer] do histórico inteiro. */
function desdeOComeco(r: RitmoDoLider, t: HistoricoInteiro): [string, Celula, string][] {
  const dias = t.dias;
  const segundos = soma(dias.map((d) => d.segundos));
  const total: Celula = {
    valor: soma(dias.map((d) => minutosDe(d.segundos))),
    estilo: 'inteiroForte',
    formula: `SUM(Anos!D${PRIMEIRA_LINHA}:D${PRIMEIRA_LINHA + Math.max(0, t.anos.length - 1)})`,
  };
  const comVideo = dias.filter((d) => d.segundos > 0).length;
  const visitas = soma(dias.map((d) => d.visitas));
  const semVideo = soma([...t.semVideo.values()]);
  const aberto = soma(dias.map((d) => d.aberto)) / 60;
  const celular = segundos > 0 ? soma(dias.map((d) => d.noCelular)) / segundos : null;
  const maior = dias.reduce<DiaDoHistorico | null>((m, d) => (d.segundos > (m?.segundos ?? 0) ? d : m), null);
  const mesMaior = t.meses.reduce<PeriodoDoHistorico | null>((m, p) => (p.minutos > (m?.minutos ?? 0) ? p : m), null);
  const k = r.constancia;
  const tendencia = r.tendencia;
  const pico = t.horarios.pico;
  const quanto = r.cortado ? `nos últimos 3 anos (o acesso é de ${dataCurta(r.desde)})` : `desde ${dataCurta(r.desde)}`;

  return [
    ['Tempo assistido no total (min)', total, `${tempo(segundos / 60)} de vídeo ${quanto}.`],
    ['Dias com acesso', inteiro(dias.filter((d) => d.acessou).length), `De ${plural(dias.length, 'dia', 'dias')} com o acesso; assistiu em ${numero(comVideo)}.`],
    [
      'Visitas ao portal',
      inteiro(visitas),
      !visitas
        ? 'Nenhuma visita registrada.'
        : `${tempo(Math.max(1, aberto / visitas))} com o portal aberto por visita, em média. ${semVideo ? `Em ${plural(semVideo, 'visita', 'visitas')} não assistiu nada.` : 'Assistiu algo em todas.'}`,
    ],
    ['Parte do tempo no celular', parte(celular), celular === null ? 'Nada assistido ainda.' : 'O resto, no computador.'],
    ['Semanas seguidas assistindo', inteiro(k.semanas), `Até hoje, em semanas de 7 dias. O recorde é de ${plural(k.maiorDeSemanas, 'semana', 'semanas')}.`],
    ['Dias seguidos assistindo', inteiro(k.dias), `Até hoje (ou até ontem, se hoje ainda não assistiu). O recorde é de ${plural(k.maiorDeDias, 'dia', 'dias')}.`],
    [
      'Minutos por mês nos últimos 3 meses',
      inteiro(tendencia ? redondo(tendencia.recente) : null),
      tendencia
        ? `Contra ${tempo(tendencia.noAno)} por mês no último ano${tendencia.variacao === null ? '' : ` (${textoDaVariacao(tendencia.variacao)})`}.`
        : 'A tendência aparece quando o acesso completa 6 meses.',
    ],
    ['Quando mais assiste', texto(pico ? maiuscula(textoDoPico(pico)) : 'Sem horário ainda'), 'Desde o começo, no horário de Brasília. Um bom momento para mandar lembretes.'],
    ['Dia de mais tempo', data(maior?.data ?? null), maior ? `${DIAS_DA_SEMANA[maior.diaDaSemana]}, com ${tempo(maior.segundos / 60)}.` : 'Nenhum vídeo assistido ainda.'],
    [
      'Mês de mais tempo',
      texto(mesMaior?.nome ?? '—'),
      mesMaior ? `${tempo(mesMaior.minutos)}, com vídeo em ${plural(mesMaior.diasAssistindo, 'dia', 'dias')}.` : 'Nenhum vídeo assistido ainda.',
    ],
    [
      'Conteúdos assistidos',
      inteiro(t.conteudos.length),
      t.conteudos.length ? `Os de mais tempo: ${juntar(t.conteudos.slice(0, 3).map((c) => c.nome))}.` : 'Nenhum ainda.',
    ],
  ];
}

function resumo(r: RitmoDoLider, t: HistoricoInteiro, agora: Date): AbaDaPlanilha {
  const linhas: (Celula | null)[][] = [];
  const mesclar: [number, number, number][] = [];
  const alturas: Record<number, number> = {};
  const linha = (...celulas: (Celula | null)[]) => linhas.push(celulas) - 1;

  alturas[linha(texto(`Ritmo de estudo de ${r.lider.nome}`, 'titulo'))] = 28;
  linha(
    texto(
      `O tempo de vídeo no Portal do Líder desde que ${r.lider.primeiroNome} criou o acesso: semana a semana, mês a mês, por semestre e por ano, dia a dia, por horário e por conteúdo.`,
      'subtitulo',
    ),
  );
  linha();
  const identidade: [string, Celula][] = [
    ['Líder', texto(r.lider.nome, 'textoForte')],
    ['Cargo', texto(r.lider.cargo ?? 'Sem cargo informado')],
    ['E-mail', texto(r.lider.email)],
    ['Empresa', texto(r.empresa)],
    ['Situação no portal', texto(r.situacao.rotulo, CHIP_DA_SITUACAO[r.situacao.codigo])],
    ['No portal desde', data(r.desde)],
  ];
  for (const [rotulo, valor] of identidade) mesclar.push([linha(texto(rotulo, 'rotulo'), valor, texto(null)), 1, 2]);
  linha(texto('Gerado em', 'rotulo'), { valor: { data: emBrasilia(agora) }, estilo: 'dataHora' }, texto('Horário de Brasília', 'rotulo'));

  linha();
  alturas[linha(texto('Agora', 'secao'))] = 24;
  linha(...cabecalho(['Período', 'Minutos assistidos', 'Como foi']));
  for (const [g, rotulo] of AGORA) {
    const lista = listaDo(t, g);
    const p = lista.at(-1);
    // O período de hoje é a primeira linha da aba do jeito (a mais recente vem antes).
    const aba = JEITOS.find((j) => j.g === g)?.aba ?? '';
    const minutos: Celula = { valor: p ? somaDosDias(t.dias, p).minutos : null, estilo: 'inteiro', formula: `${aba}!D${PRIMEIRA_LINHA}` };
    if (p) linha(texto(rotulo, 'rotulo'), minutos, texto(comoFoi(p, comparar(lista, lista.length - 1, g, t.dias))));
  }

  linha();
  alturas[linha(texto('Desde o começo', 'secao'))] = 24;
  linha(...cabecalho(['Indicador', 'Valor', 'O que quer dizer']));
  for (const [rotulo, valor, explica] of desdeOComeco(r, t)) linha(texto(rotulo, 'rotulo'), valor, texto(explica));

  linha();
  alturas[linha(texto('Como ler', 'secao'))] = 24;
  // Uma linha cada, sem quebrar: o texto passa por cima das colunas vazias ao lado.
  for (const nota of COMO_LER_O_RITMO) linha(texto(nota, 'observacao'));
  linha(
    texto(
      'Na planilha os minutos vão inteiros, dia a dia (um dia com algum vídeo conta ao menos 1 min), e as semanas, os meses, os semestres e os anos somam a aba Dia a dia.',
      'observacao',
    ),
  );

  return { nome: 'Resumo', larguras: [40, 24, 74], linhas, alturas, mesclar, semGrade: true };
}

// ---------------------------------------------------------------- os horários

/** Os horários do histórico inteiro, com o total igual ao da aba Dia a dia (`total`, em minutos inteiros). */
function horarios(nome: string, h: HorariosDoPeriodo, total: number): AbaDaPlanilha {
  const blocos = BLOCOS_DO_DIA;
  const primeira = 3; // a linha (a partir de 0) do primeiro dia
  const deExcel = primeira + 1;
  const ateExcel = primeira + DIAS_DA_SEMANA.length;
  const ultimoBloco = letraDaColuna(blocos.length);
  const colunaDoTotal = letraDaColuna(blocos.length + 1);
  const repartidos = repartir(h.minutos.flat(), total);
  const minutos = h.minutos.map((linha, i) => repartidos.slice(i * linha.length, (i + 1) * linha.length));
  const porDia = DIAS_DA_SEMANA.map((dia, i): Celula[] => {
    const l = deExcel + i;
    return [texto(dia, 'rotulo'), ...minutos[i].map((m) => inteiro(m)), { valor: soma(minutos[i]), estilo: 'inteiroForte', formula: `SUM(B${l}:${ultimoBloco}${l})` }];
  });
  const totais: Celula[] = [
    texto('Total', 'textoForte'),
    ...blocos.map((_, j): Celula => {
      const coluna = letraDaColuna(j + 1);
      return { valor: soma(minutos.map((linha) => linha[j])), estilo: 'inteiroForte', formula: `SUM(${coluna}${deExcel}:${coluna}${ateExcel})` };
    }),
    { valor: soma(minutos.map(soma)), estilo: 'inteiroForte', formula: `SUM(${colunaDoTotal}${deExcel}:${colunaDoTotal}${ateExcel})` },
  ];
  return {
    nome: 'Horários',
    larguras: [14, ...blocos.map(() => 10), 10],
    linhas: [
      [texto(`Quando ${nome} assiste`, 'titulo')],
      [texto('Minutos de vídeo por dia da semana e horário, desde o começo (até 3 anos), no horário de Brasília. Quanto mais verde, mais tempo.', 'subtitulo')],
      cabecalho(['Dia', ...blocos, 'Total']),
      ...porDia,
      totais,
    ],
    alturas: { 0: 26 },
    congelar: 3,
    escalas: [[primeira, 1, primeira + DIAS_DA_SEMANA.length - 1, blocos.length]],
    semGrade: true,
  };
}

// ---------------------------------------------------------------- a pasta

/** A pasta do Excel com o ritmo de estudo inteiro do líder. */
export function planilhaDoRitmo(r: RitmoDoLider, t: HistoricoInteiro, agora = new Date()): Blob {
  const nome = r.lider.primeiroNome;
  const primeiroConteudo = PRIMEIRA_LINHA;
  const ultimoConteudo = PRIMEIRA_LINHA + t.conteudos.length - 1;
  const totalDosDias = soma(t.dias.map((d) => minutosDe(d.segundos)));
  // O tempo de cada vídeo é de um conteúdo: quando os conteúdos somam o mesmo tempo que os dias, repartem o
  // mesmo total (a aba Por conteúdo fecha com as outras).
  const mesmoTempo = Math.abs(soma(t.conteudos.map((c) => c.minutos)) - soma(t.dias.map((d) => d.segundos)) / 60) < 0.5;
  const minutosDosConteudos = mesmoTempo ? repartir(t.conteudos.map((c) => c.minutos), totalDosDias) : t.conteudos.map((c) => redondo(c.minutos));
  const totalDosConteudos = soma(minutosDosConteudos);
  const abas: AbaDaPlanilha[] = [
    resumo(r, t, agora),
    ...JEITOS.map((j) => porPeriodo(j, nome, t)),
    tabela(
      'Dia a dia',
      `Dia a dia de ${nome}`,
      'Cada dia desde que criou o acesso (até 3 anos), do mais recente para o mais antigo. A faixa é a mesma do calendário da aba.',
      [
        ['Data', 13],
        ['Dia da semana', 14],
        ['Entrou no portal', 12],
        ['Minutos assistidos', 13],
        ['Minutos no celular', 13],
        ['Visitas', 10],
        ['Visitas sem vídeo', 12],
        ['Tempo com o portal aberto (min)', 15],
        ['Faixa do dia', 15],
      ],
      t.dias.map((d) => [
        data(d.data),
        texto(DIAS_DA_SEMANA[d.diaDaSemana]),
        texto(d.acessou ? 'Sim' : 'Não'),
        inteiro(minutosDe(d.segundos)),
        inteiro(minutosDe(d.noCelular)),
        inteiro(d.visitas),
        inteiro(t.semVideo.get(d.atras) ?? 0),
        inteiro(minutosDe(d.aberto)),
        texto(FAIXAS_DO_DIA[faixaDoDia(d.segundos / 60)]),
      ]),
      'Ainda sem dias com acesso.',
    ),
    horarios(nome, t.horarios, totalDosDias),
    tabela(
      'Por conteúdo',
      `Tempo de ${nome} em cada conteúdo`,
      'Desde o começo (até 3 anos), do conteúdo com mais tempo para o com menos. A parte é do tempo de vídeo no total.',
      [
        ['Conteúdo', 44],
        ['Categoria', 16],
        ['Minutos assistidos', 14],
        ['Dias assistindo', 12],
        ['Primeiro dia', 13],
        ['Último dia', 13],
        ['Parte do tempo total', 13],
      ],
      t.conteudos.map((c, i) => {
        const l = primeiroConteudo + i;
        const minutos = minutosDosConteudos[i];
        const todos = `SUM($C$${primeiroConteudo}:$C$${ultimoConteudo})`;
        return [
          texto(c.nome, 'textoForte'),
          texto(c.categoria),
          inteiro(minutos),
          inteiro(c.dias),
          data(c.primeiro),
          data(c.ultimo),
          { valor: totalDosConteudos > 0 ? minutos / totalDosConteudos : 0, estilo: 'porcentagem', formula: `IF(${todos}=0,0,C${l}/${todos})` },
        ];
      }),
      'Nenhum vídeo assistido ainda.',
    ),
  ];
  return new Blob([planilhaXlsx(abas, `Ritmo de estudo de ${r.lider.nome}`, agora)], { type: TIPO_XLSX });
}
