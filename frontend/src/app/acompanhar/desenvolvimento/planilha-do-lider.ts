import { numero } from '../../compartilhado/formatos';
import {
  AbaDaPlanilha,
  Celula,
  EstiloDaCelula,
  planilhaXlsx,
  TIPO_XLSX,
} from '../../compartilhado/xlsx';
import { SituacaoNoPortal } from './dados-exemplo';
import { NivelDeRisco } from './dados-lider';
import {
  COMO_LER_O_RELATORIO,
  EstadoDaIndicacao,
  EstadoDoConteudo,
  PRIORIDADE_DO_PASSO,
  RelatorioDoLider,
  TomDoPasso,
} from './relatorio-do-lider';
import { haQuanto, horas, porcentagem } from './situacoes';

/**
 * O relatório do líder (a aba Conteúdos) no Excel: o Resumo (quem é, a situação, os números e o que
 * fazer agora) e uma aba para cada tabela (conteúdos e indicações), com o cabeçalho preso no alto e o
 * filtro do Excel, para ordenar e cruzar o que quiser. As semanas, o dia a dia e os horários
 * estão na planilha do ritmo de estudo (planilha-do-ritmo.ts); as notas, na das avaliações
 * (planilha-das-avaliacoes.ts). As duas usam a tabela e as cores daqui.
 */

export const CHIP_DA_SITUACAO: Record<SituacaoNoPortal, EstiloDaCelula> = {
  ACELERANDO: 'verde',
  EM_RITMO: 'cinza',
  DESACELEROU: 'ambar',
  PAROU: 'vermelho',
  SEM_CONTA: 'cinza',
};
const CHIP_DO_RISCO: Record<NivelDeRisco, EstiloDaCelula> = {
  alto: 'vermelho',
  medio: 'ambar',
  baixo: 'verde',
};
const NOME_DO_RISCO: Record<NivelDeRisco, string> = {
  alto: 'Alto',
  medio: 'Médio',
  baixo: 'Baixo',
};
export const CHIP_DO_PASSO: Record<TomDoPasso, EstiloDaCelula> = {
  alerta: 'vermelho',
  atencao: 'ambar',
  neutro: 'cinza',
  bom: 'verde',
};
const CHIP_DO_CONTEUDO: Record<EstadoDoConteudo, EstiloDaCelula> = {
  Concluído: 'verde',
  'Em andamento': 'cinza',
};
const CHIP_DA_INDICACAO: Record<EstadoDaIndicacao, EstiloDaCelula> = {
  Concluiu: 'verde',
  'Em andamento': 'cinza',
  'Ainda não começou': 'ambar',
};

const texto = (valor: string | null | undefined, estilo: EstiloDaCelula = 'texto'): Celula => ({
  valor: valor || null,
  estilo,
});
const inteiro = (valor: number | null, estilo: EstiloDaCelula = 'inteiro'): Celula => ({
  valor,
  estilo,
});
const data = (iso: string | null): Celula => ({
  valor: iso ? { data: iso } : null,
  estilo: 'data',
});
const parte = (valor: number | null): Celula => ({ valor, estilo: 'porcentagem' });
const cabecalho = (titulos: string[]): Celula[] =>
  titulos.map((valor) => ({ valor, estilo: 'cabecalho' }));
const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;

/** "a, b e c" ou, passando de `ate`, "a, b, c e mais 2". */
function juntar(itens: string[], ate = 3): string {
  if (itens.length > ate) return `${itens.slice(0, ate).join(', ')} e mais ${itens.length - ate}`;
  return itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] ?? '');
}

/** [o indicador, o valor, o que quer dizer]. */
function indicadores(r: RelatorioDoLider): [string, Celula, string][] {
  const u = r.uso;
  const lista: [string, Celula, string][] = [
    [
      'Situação no portal',
      texto(r.situacao.rotulo, CHIP_DA_SITUACAO[r.situacao.codigo]),
      r.situacao.frase,
    ],
  ];
  if (r.risco) {
    lista.push([
      'Risco de parar',
      texto(NOME_DO_RISCO[r.risco.nivel], CHIP_DO_RISCO[r.risco.nivel]),
      r.risco.motivos.length ? `${r.risco.motivos.join('. ')}.` : 'Nenhum sinal de que vá parar.',
    ]);
  }
  if (!r.temConta) return lista;

  const v = u.variacao;
  const antes = `${numero(u.minutosMesAnterior)} min`;
  const comparacao = !v
    ? 'Nada assistido nos 30 dias anteriores para comparar.'
    : v.curto === 'igual'
      ? `Igual aos 30 dias anteriores (${antes}).`
      : `${v.curto} contra os 30 dias anteriores (${antes}).`;
  const andamento = r.conteudos.filter((t) => t.estado !== 'Concluído');
  const indicados = (estado: EstadoDaIndicacao) =>
    r.indicacoes.filter((i) => i.estado === estado).length;

  lista.push(
    ['Acesso ao portal desde', data(u.desde), `${maiuscula(haQuanto(u.desdeHa))}.`],
    [
      'Último acesso',
      data(u.ultimoAcesso),
      u.ultimoAcessoHa === null ? 'Ainda não entrou.' : `${maiuscula(haQuanto(u.ultimoAcessoHa))}.`,
    ],
    [
      'Tempo assistido nos últimos 30 dias (min)',
      inteiro(u.minutosMes),
      `${u.minutosMes >= 60 ? `${horas(u.minutosMes)}. ` : ''}${comparacao}`,
    ],
    [
      'Tempo assistido desde o começo (min)',
      inteiro(u.minutosTotal),
      `${horas(u.minutosTotal)} de vídeo no total.`,
    ],
    [
      'Dias com acesso nos últimos 30',
      inteiro(u.diasAtivos),
      'Dias em que entrou no portal, assistindo ou não.',
    ],
    ['Semanas seguidas assistindo', inteiro(u.sequencia), 'Contando da semana atual para trás.'],
    [
      'Visitas nos últimos 30 dias',
      inteiro(u.visitasMes),
      u.visitaMedia === null
        ? 'Nenhuma visita registrada.'
        : `${numero(u.visitaMedia)} min por visita, em média.`,
    ],
    [
      'Parte do tempo no celular',
      parte(u.celular),
      u.celular === null
        ? 'Nada assistido nos últimos 91 dias.'
        : 'Nos últimos 91 dias. O resto, no computador.',
    ],
    [
      'Quando mais assiste',
      texto(u.horario ? maiuscula(u.horario) : 'Sem horário ainda'),
      'Nos últimos 91 dias, no horário de Brasília. Um bom momento para mandar lembretes.',
    ],
    [
      'Conteúdos em andamento',
      inteiro(u.emAndamento),
      andamento.length
        ? `${juntar(andamento.map((t) => `${t.nome} (${porcentagem(t.progresso)})`))}.`
        : 'Nenhum conteúdo em andamento.',
    ],
    [
      'Conteúdos concluídos',
      inteiro(u.concluidos),
      u.concluidosNoMes
        ? `${numero(u.concluidosNoMes)} nos últimos 30 dias.`
        : 'Nenhum nos últimos 30 dias.',
    ],
    [
      'Conteúdos indicados',
      inteiro(r.indicacoes.length),
      r.indicacoes.length
        ? `${plural(indicados('Concluiu'), 'concluído', 'concluídos')}, ${numero(indicados('Em andamento'))} em andamento e ${numero(indicados('Ainda não começou'))} sem começar.`
        : 'Nenhum conteúdo indicado ainda.',
    ],
  );
  return lista;
}

function resumo(r: RelatorioDoLider): AbaDaPlanilha {
  const linhas: (Celula | null)[][] = [];
  const mesclar: [number, number, number][] = [];
  const alturas: Record<number, number> = {};
  const linha = (...celulas: (Celula | null)[]) => linhas.push(celulas) - 1;

  alturas[linha(texto(`Relatório de ${r.lider.nome}`, 'titulo'))] = 28;
  linha(texto('Uso do Portal do Líder, conteúdos, indicações e o que fazer agora.', 'subtitulo'));
  linha();
  const identidade: [string, Celula][] = [
    ['Líder', texto(r.lider.nome, 'textoForte')],
    ['Cargo', texto(r.lider.cargo ?? 'Sem cargo informado')],
    ['E-mail', texto(r.lider.email)],
    ['Empresa', texto(r.empresa)],
  ];
  for (const [rotulo, valor] of identidade)
    mesclar.push([linha(texto(rotulo, 'rotulo'), valor, texto(null)), 1, 2]);
  linha(
    texto('Gerado em', 'rotulo'),
    { valor: { data: r.geradoEm }, estilo: 'dataHora' },
    texto('Horário de Brasília', 'rotulo'),
  );

  linha();
  alturas[linha(texto('Situação agora', 'secao'))] = 24;
  linha(...cabecalho(['Indicador', 'Valor', 'O que quer dizer']));
  for (const [rotulo, valor, explica] of indicadores(r))
    linha(texto(rotulo, 'rotulo'), valor, texto(explica));

  linha();
  alturas[linha(texto('O que fazer agora', 'secao'))] = 24;
  linha(...cabecalho(['Passo', 'Prioridade', 'Por quê']));
  for (const p of r.passos)
    linha(
      texto(p.titulo, 'textoForte'),
      texto(PRIORIDADE_DO_PASSO[p.tom], CHIP_DO_PASSO[p.tom]),
      texto(p.detalhe),
    );

  linha();
  alturas[linha(texto('Como ler', 'secao'))] = 24;
  // Uma linha cada, sem quebrar: o texto passa por cima das colunas vazias ao lado.
  for (const nota of COMO_LER_O_RELATORIO) linha(texto(nota, 'observacao'));

  return { nome: 'Resumo', larguras: [40, 24, 74], linhas, alturas, mesclar, semGrade: true };
}

/** Uma aba de tabela: o título, uma linha que explica, o cabeçalho (preso, com filtro) e as linhas. */
export function tabela(
  nome: string,
  titulo: string,
  explica: string,
  colunas: [string, number][],
  linhas: Celula[][],
  vazio: string,
): AbaDaPlanilha {
  return {
    nome,
    larguras: colunas.map(([, largura]) => largura),
    linhas: [
      [texto(titulo, 'titulo')],
      [texto(explica, 'subtitulo')],
      cabecalho(colunas.map(([c]) => c)),
      ...(linhas.length ? linhas : [[texto(vazio, 'subtitulo')]]),
    ],
    alturas: { 0: 26 },
    congelar: 3,
    filtro: linhas.length ? 2 : undefined,
    semGrade: true,
  };
}

/** A pasta do Excel com o relatório inteiro. */
export function planilhaDoLider(r: RelatorioDoLider, agora = new Date()): Blob {
  const nome = r.lider.primeiroNome;
  const abas = [resumo(r)];
  if (r.temConta) {
    abas.push(
      tabela(
        'Conteúdos',
        `Conteúdos de ${nome}`,
        'Os em andamento primeiro (o mais recente antes), depois os concluídos. O tempo assistido cobre os últimos 91 dias.',
        [
          ['Conteúdo', 44],
          ['Categoria', 16],
          ['Situação', 21],
          ['Progresso', 13],
          ['Onde parou', 22],
          ['Última atividade', 13],
          ['Dias desde a última atividade', 13],
          ['Concluído em', 13],
          ['Minutos assistidos (91 dias)', 14],
          ['O que achou', 13],
          ['Indicado em', 13],
        ],
        r.conteudos.map((t) => [
          texto(t.nome, 'textoForte'),
          texto(t.categoria),
          texto(t.estado, CHIP_DO_CONTEUDO[t.estado]),
          parte(t.progresso),
          texto(t.ondeParou),
          data(t.ultimaAtividade),
          inteiro(t.ultimaHa),
          data(t.concluidoEm),
          inteiro(t.minutos),
          texto(t.curtida),
          data(t.indicadoEm),
        ]),
        'Nenhum conteúdo começado ainda.',
      ),
    );
    if (r.indicacoes.length) {
      abas.push(
        tabela(
          'Indicações',
          `Conteúdos indicados para ${nome}`,
          'Como está cada conteúdo indicado.',
          [
            ['Conteúdo', 44],
            ['Categoria', 16],
            ['Indicado em', 13],
            ['Dias desde a indicação', 13],
            ['Situação', 21],
            ['Progresso', 13],
          ],
          r.indicacoes.map((i) => [
            texto(i.conteudo, 'textoForte'),
            texto(i.categoria),
            data(i.indicadoEm),
            inteiro(i.indicadoHa),
            texto(
              i.estado,
              i.estado === 'Ainda não começou' && i.indicadoHa < 7
                ? 'cinza'
                : CHIP_DA_INDICACAO[i.estado],
            ),
            parte(i.progresso),
          ]),
          '',
        ),
      );
    }
  }
  return new Blob([planilhaXlsx(abas, `Relatório de ${r.lider.nome}`, agora)], { type: TIPO_XLSX });
}

/** "relatorio-raquel-siqueira-2026-12-07.xlsx". */
export function nomeDaPlanilha(r: RelatorioDoLider): string {
  return nomeDoArquivo(r, 'xlsx');
}

/** "relatorio-raquel-siqueira-2026-12-07.pdf". */
export function nomeDoPdf(r: RelatorioDoLider): string {
  return nomeDoArquivo(r, 'pdf');
}

function nomeDoArquivo(r: RelatorioDoLider, extensao: string): string {
  const base = r.lider.nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `relatorio-${base || 'lider'}-${r.hoje}.${extensao}`;
}
