import { numero } from '../../compartilhado/formatos';
import {
  AbaDaPlanilha,
  Celula,
  EstiloDaCelula,
  letraDaColuna,
  planilhaXlsx,
  TIPO_XLSX,
} from '../../compartilhado/xlsx';
import { AVISO_DO_GABARITO } from './avaliacoes-do-lider';
import {
  comoLerOConteudo,
  ESTADOS_NO_CONTEUDO,
  EstadoNoConteudo,
  PAROU_HA,
  textoDasCurtidas,
} from './conteudo-na-equipe';
import { tabela } from './planilha-do-lider';
import { nomeDaPlanilhaDoConteudo, RelatorioDoConteudo } from './relatorio-do-conteudo';
import { porcentagem } from './situacoes';

/**
 * O painel de um conteúdo no Excel: o Resumo (o conteúdo, a frase, os números com as contas ligadas à aba
 * Líderes e o como ler), aula a aula (até onde chegam e quem parou), cada líder, as avaliações dos módulos,
 * as semanas e, só no painel do administrador, a aba Perguntas (cada pergunta pela 1ª tentativa de cada
 * um, com o gabarito). Cada tabela com o cabeçalho preso e o filtro do Excel.
 */

export { nomeDaPlanilhaDoConteudo };

const texto = (valor: string | null | undefined, estilo: EstiloDaCelula = 'texto'): Celula => ({
  valor: valor || null,
  estilo,
});
const inteiro = (valor: number | null, estilo: EstiloDaCelula = 'inteiro'): Celula => ({
  valor,
  estilo,
});
const parte = (valor: number | null): Celula => ({ valor, estilo: 'porcentagem' });
const data = (iso: string | null): Celula => ({
  valor: iso ? { data: iso } : null,
  estilo: 'data',
});
const nota = (valor: number | null): Celula =>
  valor === null ? texto('—') : { valor, estilo: valor >= 7 ? 'notaBoa' : 'notaBaixa' };
const cabecalho = (titulos: string[]): Celula[] =>
  titulos.map((valor) => ({ valor, estilo: 'cabecalho' }));
/** Uma conta ligada às outras abas: a fórmula, com o resultado já calculado para quem abre sem recalcular. */
const conta = (
  valor: number | null,
  formula: string,
  estilo: EstiloDaCelula = 'inteiro',
): Celula => ({ valor, estilo, formula });
const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;
/** A aba Perguntas (e o aviso do gabarito no Resumo): só no painel do administrador, com as respostas em mãos. */
const comPerguntas = (r: RelatorioDoConteudo) =>
  r.completo && r.avaliacoes.some((a) => a.detalhe?.length);

const CHIP_DO_ESTADO: Record<EstadoNoConteudo, EstiloDaCelula> = {
  concluiu: 'verde',
  andamento: 'cinza',
  parou: 'vermelho',
  naoComecou: 'ambar',
  semAcesso: 'cinza',
};
const CHIP_DA_CURTIDA: Record<string, EstiloDaCelula> = {
  Amei: 'verde',
  Gostei: 'verde',
  'Não gostei': 'vermelho',
};

/** A linha (do Excel) do primeiro líder, da primeira aula...: depois do título, da explicação e do cabeçalho. */
const PRIMEIRA_LINHA = 4;
const LIDERES = 'Líderes';
const AULAS = 'Aula a aula';
const AVALIACOES = 'Avaliações';
const PERGUNTAS = 'Perguntas';

/** AAAA-MM-DD de tantos dias antes de hoje (AAAA-MM-DD, em Brasília). */
function diasAntes(hoje: string, dias: number | null): string | null {
  if (dias === null) return null;
  const [a, m, d] = hoje.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d - dias)).toISOString().slice(0, 10);
}

/** As colunas da aba Líderes (a letra de cada uma entra nas contas do Resumo). */
const COLUNAS_DOS_LIDERES = [
  ['Líder', 30],
  ['Cargo', 22],
  ['Situação', 19],
  ['Progresso', 11],
  ['Onde está', 52],
  ['Aula em que está', 16],
  ['Começou em', 13],
  ['Última atividade', 13],
  ['Dias desde a última atividade', 13],
  ['Concluiu em', 13],
  ['Dias até concluir', 11],
  ['Minutos no conteúdo', 12],
  ['O que achou', 13],
  ['1ª nota', 9],
  ['Melhor nota', 9],
  ['Tentativas', 11],
  ['Indicado em', 13],
] as const satisfies readonly (readonly [string, number])[];

type ColunaDoLider = (typeof COLUNAS_DOS_LIDERES)[number][0];
const letra = (c: ColunaDoLider) =>
  letraDaColuna(COLUNAS_DOS_LIDERES.findIndex(([nome]) => nome === c));

function lideres(r: RelatorioDoConteudo): AbaDaPlanilha {
  return tabela(
    LIDERES,
    `Cada líder em ${r.conteudo.nome}`,
    `Quem precisa de atenção primeiro: os que pararam (não avançam há ${PAROU_HA} dias ou mais), os que estão fazendo, os que concluíram e os que não começaram. O tempo é desde o começo; as notas, das avaliações dos módulos (de 0 a 10, passa com 7,0).`,
    COLUNAS_DOS_LIDERES.map(([nome, largura]) => [nome, largura]),
    r.lideres.map((l) => {
      const comecou = l.estado !== 'naoComecou' && l.estado !== 'semAcesso';
      return [
        texto(l.nome, 'textoForte'),
        texto(l.cargo ?? 'Sem cargo'),
        texto(l.situacao, CHIP_DO_ESTADO[l.estado]),
        parte(comecou ? l.progresso : null),
        texto(l.onde),
        texto(
          l.aula ?? (comecou && l.estado !== 'concluiu' && r.conteudo.umVideo ? 'O vídeo' : null),
        ),
        data(diasAntes(r.hoje, l.comecouHa)),
        data(diasAntes(r.hoje, l.ultimaHa)),
        inteiro(l.ultimaHa),
        data(diasAntes(r.hoje, l.concluidoHa)),
        inteiro(l.diasParaConcluir),
        inteiro(comecou || l.minutos ? l.minutos : null),
        texto(l.curtida, l.curtida ? CHIP_DA_CURTIDA[l.curtida] : 'texto'),
        nota(l.notaPrimeira),
        nota(l.notaMelhor),
        inteiro(l.tentativas),
        data(diasAntes(r.hoje, l.indicadoHa)),
      ];
    }),
    'Nenhum líder neste recorte.',
  );
}

function aulas(r: RelatorioDoConteudo): AbaDaPlanilha {
  const varios = r.aulas.some((a) => a.modulo);
  const colunas: [string, number][] = [
    ['Nº', 6],
    ...(varios ? ([['Módulo', 30]] as [string, number][]) : []),
    ['Aula', 18],
    ['Nome da aula', 40],
    ['Duração (min)', 11],
    ['Chegaram', 11],
    ['Queda', 9],
    ['Nela agora', 11],
    ['Pararam nela', 11],
    ['Destaque', 22],
    ['Quem parou nela', 60],
    ['Minutos assistidos', 12],
    ['Reviram', 10],
  ];
  return tabela(
    r.conteudo.umVideo ? 'O vídeo' : AULAS,
    r.conteudo.umVideo ? `O vídeo de ${r.conteudo.nome}` : `Aula a aula de ${r.conteudo.nome}`,
    r.conteudo.umVideo
      ? `Chegaram: os que começaram. Pararam: não avançam há ${PAROU_HA} dias ou mais, com o ponto do vídeo. Reviram: o tempo no vídeo passou da duração dele.`
      : `Chegaram: os que começaram e já estão nessa aula ou depois dela; a queda é quantos a menos que na aula anterior. Pararam: não avançam há ${PAROU_HA} dias ou mais, com o ponto do vídeo. Reviram: o tempo na aula passou da duração dela.${r.comTempoPorAula ? '' : ' Os minutos de cada aula aparecem a partir de agora: o portal passou a guardar em que aula está cada minuto assistido.'}`,
    colunas,
    r.aulas.map((a) => {
      const ondeParam = !!r.ondeParam && r.ondeParam.rotulo === a.rotulo;
      const destaque =
        a.maiorQueda && ondeParam
          ? 'Maior queda e onde mais param'
          : a.maiorQueda
            ? 'Maior queda'
            : ondeParam
              ? 'Onde mais param'
              : null;
      return [
        inteiro(a.posicao),
        ...(varios ? [texto(a.modulo)] : []),
        texto(a.rotulo, 'textoForte'),
        texto(a.nome),
        { valor: a.minutos, estilo: 'decimal' },
        inteiro(a.chegaram),
        inteiro(a.queda, a.maiorQueda ? 'inteiroForte' : 'inteiro'),
        inteiro(a.agora),
        inteiro(a.parados.length),
        texto(destaque, destaque ? (a.maiorQueda ? 'vermelho' : 'ambar') : 'texto'),
        texto(a.parados.map((x) => `${x.nome} (${x.onde})`).join('; ')),
        inteiro(a.assistidos),
        inteiro(a.reviram),
      ];
    }),
    'Nenhuma aula no catálogo.',
  );
}

function avaliacoes(r: RelatorioDoConteudo): AbaDaPlanilha {
  return tabela(
    AVALIACOES,
    `As avaliações dos módulos de ${r.conteudo.nome}`,
    'A 1ª tentativa mostra o que o líder já sabia ao terminar as aulas; a melhor diz se passou (com 7,0 ou mais). As faixas contam a melhor nota de cada um que fez.',
    [
      ['Módulo', 36],
      ['Perguntas', 11],
      ['Terminaram as aulas', 12],
      ['Fizeram', 10],
      ['Não fizeram', 11],
      ['Média na 1ª', 10],
      ['Média na melhor', 10],
      ['Passaram de primeira', 12],
      ['Passaram depois de refazer', 13],
      ['Abaixo de 7,0', 11],
      ['Tentativas por líder', 12],
      ['Melhor abaixo de 5', 11],
      ['Melhor de 5 a 6,9', 11],
      ['Melhor de 7 a 8,9', 11],
      ['Melhor de 9 a 10', 11],
      ['Abaixo de 7,0 na melhor', 44],
      ['Terminaram as aulas e não fizeram', 44],
    ],
    r.completo
      ? r.avaliacoes.map((a) => [
          texto(a.rotulo, 'textoForte'),
          inteiro(a.perguntas || null),
          inteiro(a.viram),
          inteiro(a.fizeram),
          inteiro(a.faltam.length),
          nota(a.mediaPrimeira),
          nota(a.mediaMelhor),
          inteiro(a.passaramDePrimeira),
          inteiro(a.passaramDepois),
          inteiro(a.abaixo.length),
          { valor: a.tentativasPorLider, estilo: 'decimal' },
          ...a.faixas.map((n) => inteiro(n)),
          texto(a.abaixo.join(', '), a.abaixo.length ? 'vermelho' : 'texto'),
          texto(a.faltam.join(', '), a.faltam.length ? 'ambar' : 'texto'),
        ])
      : [],
    r.completo
      ? 'Nenhuma avaliação feita ainda.'
      : 'As notas não chegaram a tempo desta planilha. Baixe de novo em instantes.',
  );
}

/** Só no painel do administrador: cada pergunta pela 1ª tentativa de cada líder, com a certa e o erro mais comum. */
function perguntas(r: RelatorioDoConteudo): AbaDaPlanilha {
  return tabela(
    PERGUNTAS,
    `Pergunta a pergunta em ${r.conteudo.nome}`,
    `O que cada um marcou na 1ª tentativa (o que já sabia antes de refazer). A letra é a do portal (A, B, C...). ${AVISO_DO_GABARITO}`,
    [
      ['Módulo', 32],
      ['Nº', 6],
      ['Pergunta', 56],
      ['Responderam', 12],
      ['Acertaram', 11],
      ['Acerto', 10],
      ['Em branco', 10],
      ['Segundos em média', 11],
      ['Certa', 8],
      ['Resposta certa', 40],
      ['Erro mais comum', 10],
      ['Resposta do erro mais comum', 40],
      ['Marcaram o erro', 11],
      ['Cada alternativa', 36],
      ['Explicação', 50],
    ],
    r.avaliacoes.flatMap((a) =>
      (a.detalhe ?? []).map((q) => {
        const certa = q.alternativas.find((x) => x.certa) ?? null;
        return [
          texto(a.rotulo, 'textoForte'),
          inteiro(q.numero),
          texto(q.enunciado),
          inteiro(q.responderam),
          inteiro(q.acertaram),
          parte(q.responderam ? q.acertaram / q.responderam : null),
          inteiro(q.emBranco),
          inteiro(q.segundos),
          texto(certa?.letra ?? '—'),
          texto(certa?.texto ?? null, 'verde'),
          texto(q.erro?.letra ?? '—'),
          texto(q.erro?.texto ?? null, q.erro ? 'vermelho' : 'texto'),
          inteiro(q.erro?.vezes ?? null),
          texto(
            q.alternativas
              .map((x) => `${x.letra}: ${numero(x.vezes)}${x.certa ? ' (certa)' : ''}`)
              .join(' · '),
          ),
          texto(q.explicacao),
        ];
      }),
    ),
    'Ninguém fez as avaliações ainda.',
  );
}

function semanas(r: RelatorioDoConteudo): AbaDaPlanilha {
  const total = r.semanas.length;
  return tabela(
    'Semanas',
    `Semana a semana em ${r.conteudo.nome}`,
    'As últimas 12 semanas, da mais recente para a mais antiga (cada semana são 7 dias, terminando hoje): o tempo assistido neste conteúdo e quantos começaram e concluíram.',
    [
      ['Semana', 18],
      ['De', 13],
      ['Até', 13],
      ['Minutos assistidos', 12],
      ['Começaram', 11],
      ['Concluíram', 11],
    ],
    r.semanas
      .map((s, i) => {
        const atras = (total - 1 - i) * 7;
        return [
          texto(s.nome, 'textoForte'),
          data(diasAntes(r.hoje, atras + 6)),
          data(diasAntes(r.hoje, atras)),
          inteiro(s.minutos),
          inteiro(s.comecos),
          inteiro(s.conclusoes),
        ];
      })
      .reverse(),
    'Nenhuma semana ainda.',
  );
}

function resumo(r: RelatorioDoConteudo): AbaDaPlanilha {
  const linhas: (Celula | null)[][] = [];
  const mesclar: [number, number, number][] = [];
  const alturas: Record<number, number> = {};
  const linha = (...celulas: (Celula | null)[]) => linhas.push(celulas) - 1;
  const c = r.contagem;

  alturas[linha(texto(`${r.conteudo.nome} na equipe`, 'titulo'))] = 28;
  const oQue = r.avaliacoes.length
    ? 'quem concluiu, onde param, o que acharam e as notas'
    : 'quem concluiu, onde param e o que acharam';
  if (comPerguntas(r)) {
    linha(
      texto(
        `Como os líderes de ${r.empresa} estão neste conteúdo do Portal do Líder: ${oQue}, com as respostas pergunta a pergunta (aba ${PERGUNTAS}).`,
        'subtitulo',
      ),
    );
    const aviso = linha(texto(AVISO_DO_GABARITO, 'ambar'), texto(null), texto(null));
    mesclar.push([aviso, 0, 3]);
    alturas[aviso] = 30;
  } else {
    linha(
      texto(
        `Como os líderes de ${r.empresa} estão neste conteúdo do Portal do Líder: ${oQue}.`,
        'subtitulo',
      ),
    );
  }
  linha();
  const identidade: [string, Celula][] = [
    ['Conteúdo', texto(r.conteudo.nome, 'textoForte')],
    ['Categoria', texto(r.conteudo.categoria)],
    ['Formato', texto(r.conteudo.sobre)],
    ['Empresa', texto(r.empresa)],
    ['Líderes', texto(r.cargo ? `Só os de ${r.cargo}` : 'Todos os cargos')],
  ];
  for (const [rotulo, valor] of identidade)
    mesclar.push([linha(texto(rotulo, 'rotulo'), valor, texto(null)), 1, 2]);
  linha(
    texto('Gerado em', 'rotulo'),
    { valor: { data: r.geradoEm }, estilo: 'dataHora' },
    texto('Horário de Brasília', 'rotulo'),
  );

  linha();
  alturas[linha(texto('Em resumo', 'secao'))] = 24;
  mesclar.push([linha(texto(r.frase, 'textoForte'), texto(null), texto(null)), 0, 3]);
  linha();
  alturas[linha(texto('Os números', 'secao'))] = 24;
  linha(...cabecalho(['Indicador', 'Valor', 'O que quer dizer']));

  // As contas olham a aba Líderes: quem filtrar ou corrigir uma linha lá vê o número mudar aqui.
  const n = r.lideres.length;
  const ate = PRIMEIRA_LINHA + Math.max(n, 1) - 1;
  const faixa = (coluna: ColunaDoLider) =>
    `'${LIDERES}'!${letra(coluna)}${PRIMEIRA_LINHA}:${letra(coluna)}${ate}`;
  const naSituacao = (estado: EstadoNoConteudo) =>
    `COUNTIF(${faixa('Situação')},"${ESTADOS_NO_CONTEUDO[estado].rotulo}")`;
  const naCurtida = (curtida: string) => `COUNTIF(${faixa('O que achou')},"${curtida}")`;
  /** Com líderes, a conta; sem nenhum, só o número (a aba Líderes tem o aviso de vazia). */
  const ligado = (valor: number, formula: string, estilo: EstiloDaCelula = 'inteiro') =>
    n ? conta(valor, formula, estilo) : inteiro(valor, estilo);
  const indicador = (rotulo: string, valor: Celula, explica: string) =>
    linha(texto(rotulo, 'rotulo'), valor, texto(explica)) + 1;

  indicador(
    'Líderes',
    ligado(n, `COUNTA(${faixa('Líder')})`),
    r.cargo ? `Os líderes de ${r.cargo} na empresa.` : 'Os líderes da empresa, de todos os cargos.',
  );
  indicador(
    'Com acesso ao portal',
    ligado(r.comAcesso, `COUNTA(${faixa('Líder')})-${naSituacao('semAcesso')}`),
    `${plural(c.semAcesso, 'líder ainda não criou', 'líderes ainda não criaram')} a conta do Portal do Líder.`,
  );
  const comecaram = indicador(
    'Começaram',
    ligado(
      r.comecaram,
      `${naSituacao('concluiu')}+${naSituacao('andamento')}+${naSituacao('parou')}`,
      'inteiroForte',
    ),
    'Deram o play pelo menos uma vez.',
  );
  const concluiram = indicador(
    'Concluíram',
    ligado(c.concluiu, naSituacao('concluiu'), 'inteiroForte'),
    r.conteudo.umVideo ? 'Viram o vídeo até o fim.' : 'Viram todas as aulas.',
  );
  indicador(
    'Taxa de conclusão',
    r.taxa === null
      ? texto('—')
      : conta(r.taxa, `IF(B${comecaram}=0,0,B${concluiram}/B${comecaram})`, 'porcentagem'),
    `Dos que começaram.${r.taxaDoTime !== null ? ` Nos outros conteúdos da equipe: ${porcentagem(r.taxaDoTime)}.` : ''}`,
  );
  indicador(
    'Em andamento',
    ligado(c.andamento, naSituacao('andamento')),
    `Avançaram nos últimos ${PAROU_HA} dias.`,
  );
  indicador(
    'Pararam',
    ligado(c.parou, naSituacao('parou')),
    `Começaram, não concluíram e não avançam há ${PAROU_HA} dias ou mais. Um lembrete com o conteúdo costuma bastar.`,
  );
  indicador(
    'Não começaram',
    ligado(c.naoComecou, naSituacao('naoComecou')),
    'Têm acesso ao portal e ainda não deram o play.',
  );
  if (r.conteudo.umVideo) {
    indicador(
      'Pararam no meio do vídeo',
      inteiro(r.ondeParam?.quantos ?? 0),
      r.ondeParam ? 'O ponto do vídeo de cada um está na aba Líderes.' : 'Ninguém parado agora.',
    );
  } else {
    indicador(
      'Onde mais param',
      texto(
        r.ondeParam ? `${r.ondeParam.rotulo}: ${r.ondeParam.nome}` : '—',
        r.ondeParam ? 'textoForte' : 'texto',
      ),
      r.ondeParam
        ? `${plural(r.ondeParam.quantos, 'líder parado', 'líderes parados')} nela. Os nomes e o ponto do vídeo estão na aba ${AULAS}.`
        : 'Ninguém parado agora.',
    );
    indicador(
      'Maior queda',
      texto(
        r.maiorQueda ? `${r.maiorQueda.rotulo}: ${r.maiorQueda.nome}` : '—',
        r.maiorQueda ? 'textoForte' : 'texto',
      ),
      r.maiorQueda
        ? `De ${numero(r.maiorQueda.de)} para ${numero(r.maiorQueda.para)} líderes, em relação à aula anterior.`
        : 'Quem começou chegou a todas as aulas até agora.',
    );
  }
  const k = r.curtidas;
  indicador(
    'Gostaram',
    k.parte === null
      ? texto('—')
      : conta(
          k.parte,
          `IF((${naCurtida('Amei')}+${naCurtida('Gostei')}+${naCurtida('Não gostei')})=0,0,(${naCurtida('Amei')}+${naCurtida('Gostei')})/(${naCurtida('Amei')}+${naCurtida('Gostei')}+${naCurtida('Não gostei')}))`,
          'porcentagem',
        ),
    k.total
      ? `${textoDasCurtidas(k)}, de quem avaliou.${r.gostaramDoTime !== null ? ` Nos outros conteúdos: ${porcentagem(r.gostaramDoTime)}.` : ''}`
      : 'Ninguém avaliou o conteúdo ainda.',
  );
  const minutos = r.lideres.reduce((t, l) => t + l.minutos, 0);
  indicador(
    'Minutos assistidos, desde o começo',
    ligado(minutos, `SUM(${faixa('Minutos no conteúdo')})`),
    'A soma de todos os líderes, desde o primeiro play.',
  );
  indicador(
    `Minutos assistidos nos últimos ${r.periodo} dias`,
    inteiro(r.minutosNoPeriodo),
    `${plural(r.lideresNoPeriodo, 'líder assistiu', 'líderes assistiram')}${r.celular !== null ? `; ${porcentagem(r.celular)} do tempo no celular` : ''}${r.pico ? `; mais ${r.pico}` : ''}.`,
  );
  indicador(
    'Dias até concluir (mediana)',
    r.diasParaConcluir === null
      ? texto('—')
      : ligado(r.diasParaConcluir, `ROUND(MEDIAN(${faixa('Dias até concluir')}),0)`),
    r.diasParaConcluir === null
      ? 'Aparece com a primeira conclusão.'
      : 'Do primeiro play à conclusão. Metade dos que concluíram levou até isso.',
  );
  const i = r.indicacoes;
  indicador(
    'Indicados pela equipe',
    ligado(i.total, `COUNT(${faixa('Indicado em')})`),
    i.total
      ? 'Líderes a quem a equipe indicou este conteúdo no Portal do Líder.'
      : 'Nenhuma indicação deste conteúdo.',
  );
  if (i.total) {
    indicador(
      'Indicados que começaram',
      ligado(
        i.comecaram,
        `COUNTIFS(${faixa('Indicado em')},">0",${faixa('Situação')},"<>${ESTADOS_NO_CONTEUDO.naoComecou.rotulo}",${faixa('Situação')},"<>${ESTADOS_NO_CONTEUDO.semAcesso.rotulo}")`,
      ),
      'Deram o play depois (ou antes) da indicação.',
    );
    indicador(
      'Indicados que concluíram',
      ligado(
        i.concluiram,
        `COUNTIFS(${faixa('Indicado em')},">0",${faixa('Situação')},"${ESTADOS_NO_CONTEUDO.concluiu.rotulo}")`,
      ),
      'Já viram o conteúdo inteiro.',
    );
  }
  if (r.avaliacoes.length) {
    indicador(
      'Módulos com avaliação',
      inteiro(r.avaliacoes.length),
      `As médias, as faixas de nota e quem ficou abaixo de 7,0, módulo a módulo, na aba ${AVALIACOES}.`,
    );
  }

  linha();
  alturas[linha(texto('Como ler', 'secao'))] = 24;
  // Uma linha cada, sem quebrar: o texto passa por cima das colunas vazias ao lado.
  for (const x of comoLerOConteudo(r.periodo, r.cargo, {
    umVideo: r.conteudo.umVideo,
    comNotas: r.avaliacoes.length > 0,
  }))
    linha(texto(x, 'observacao'));

  return { nome: 'Resumo', larguras: [34, 18, 80], linhas, alturas, mesclar, semGrade: true };
}

/** A pasta do Excel com o painel do conteúdo. */
export function planilhaDoConteudo(r: RelatorioDoConteudo, agora = new Date()): Blob {
  const abas: AbaDaPlanilha[] = [resumo(r), aulas(r), lideres(r)];
  if (r.avaliacoes.length) abas.push(avaliacoes(r));
  if (comPerguntas(r)) abas.push(perguntas(r));
  abas.push(semanas(r));
  return new Blob([planilhaXlsx(abas, `${r.conteudo.nome} na equipe`, agora)], { type: TIPO_XLSX });
}
