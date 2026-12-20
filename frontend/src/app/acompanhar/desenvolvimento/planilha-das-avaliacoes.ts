import {
  AbaDaPlanilha,
  Celula,
  EstiloDaCelula,
  planilhaXlsx,
  TIPO_XLSX,
} from '../../compartilhado/xlsx';
import {
  AVISO_DO_GABARITO,
  AvaliacaoDoModulo,
  AvaliacoesDoLider,
  comoLerAsAvaliacoes,
  duracaoDe,
  nomeDoArquivoDasAvaliacoes,
  ordinal,
  rotuloDaSituacao,
  SituacaoDaAvaliacao,
  Tentativa,
  TipoDoPonto,
} from './avaliacoes-do-lider';
import { tabela } from './planilha-do-lider';
import { emBrasilia } from './relatorio-do-lider';

/**
 * As avaliações dos módulos no Excel: o Resumo (quem é, os números com as contas ligadas às outras abas e
 * o como ler), os pontos de atenção, cada módulo (a 1ª nota, a melhor e a última) e todas as tentativas,
 * com a data, o tempo e o aparelho, e a aba Respostas: cada pergunta de cada tentativa, com a marcada e a
 * certa (só o painel do administrador vê as respostas).
 */

const texto = (valor: string | null | undefined, estilo: EstiloDaCelula = 'texto'): Celula => ({
  valor: valor || null,
  estilo,
});
const inteiro = (valor: number | null, estilo: EstiloDaCelula = 'inteiro'): Celula => ({
  valor,
  estilo,
});
const cabecalho = (titulos: string[]): Celula[] =>
  titulos.map((valor) => ({ valor, estilo: 'cabecalho' }));
const quando = (t: Tentativa | null): Celula => ({
  valor: t ? { data: t.emBrasilia } : null,
  estilo: 'dataHora',
});
const nota = (t: Tentativa | null): Celula =>
  t ? { valor: t.nota, estilo: t.passou ? 'notaBoa' : 'notaBaixa' } : texto(null);

/** A linha (do Excel) da primeira avaliação e da primeira tentativa: depois do título, da explicação e do cabeçalho. */
const PRIMEIRA_LINHA = 4;
const MODULOS = 'Por módulo';
const TENTATIVAS = 'Tentativas';
const RESPOSTAS = 'Respostas';

const CHIP_DA_SITUACAO: Record<SituacaoDaAvaliacao, EstiloDaCelula> = {
  'de-primeira': 'verde',
  depois: 'verde',
  abaixo: 'vermelho',
  'nao-feita': 'ambar',
};
const TIPOS_DE_PONTO: Record<TipoDoPonto, [string, EstiloDaCelula]> = {
  abaixo: ['Abaixo de 7,0', 'vermelho'],
  tentativas: ['Tentativas sem passar', 'ambar'],
  'sem-avaliacao': ['Sem a avaliação', 'cinza'],
  custou: ['Tentativas até passar', 'ambar'],
  rapida: ['Rápido demais', 'ambar'],
};

/** Uma conta ligada às outras abas: a fórmula, com o resultado já calculado para quem abre sem recalcular. */
const conta = (
  valor: number | null,
  formula: string,
  estilo: EstiloDaCelula = 'inteiro',
): Celula => ({ valor, estilo, formula });

function resumo(a: AvaliacoesDoLider, agora: Date): AbaDaPlanilha {
  const linhas: (Celula | null)[][] = [];
  const mesclar: [number, number, number][] = [];
  const alturas: Record<number, number> = {};
  const linha = (...celulas: (Celula | null)[]) => linhas.push(celulas) - 1;
  const n = a.numeros;

  alturas[linha(texto(`Avaliações dos módulos de ${a.lider.nome}`, 'titulo'))] = 28;
  linha(
    texto(
      `As notas e as respostas de ${a.lider.primeiroNome} nas avaliações dos módulos do Portal do Líder, tentativa a tentativa e pergunta a pergunta (aba ${RESPOSTAS}).`,
      'subtitulo',
    ),
  );
  const aviso = linha(texto(AVISO_DO_GABARITO, 'ambar'), texto(null), texto(null));
  mesclar.push([aviso, 0, 3]);
  alturas[aviso] = 30;
  linha();
  const identidade: [string, Celula][] = [
    ['Líder', texto(a.lider.nome, 'textoForte')],
    ['Cargo', texto(a.lider.cargo ?? 'Sem cargo informado')],
    ['E-mail', texto(a.lider.email)],
    ['Empresa', texto(a.empresa)],
  ];
  for (const [rotulo, valor] of identidade)
    mesclar.push([linha(texto(rotulo, 'rotulo'), valor, texto(null)), 1, 2]);
  linha(
    texto('Gerado em', 'rotulo'),
    { valor: { data: emBrasilia(agora) }, estilo: 'dataHora' },
    texto('Horário de Brasília', 'rotulo'),
  );

  linha();
  alturas[linha(texto('Em resumo', 'secao'))] = 24;
  mesclar.push([linha(texto(a.frase, 'textoForte'), texto(null), texto(null)), 0, 3]);
  linha();
  alturas[linha(texto('Os números', 'secao'))] = 24;
  linha(...cabecalho(['Indicador', 'Valor', 'O que quer dizer']));
  // As contas olham as outras abas: quem filtrar ou corrigir uma linha lá vê o número mudar aqui.
  const modulos = a.conteudos.reduce((t, c) => t + c.modulos.length, 0);
  const ate = PRIMEIRA_LINHA + Math.max(modulos, 1) - 1;
  const ateTentativa = PRIMEIRA_LINHA + Math.max(a.historico.length, 1) - 1;
  const faixa = (coluna: string) => `'${MODULOS}'!${coluna}${PRIMEIRA_LINHA}:${coluna}${ate}`;
  const naTentativa = (coluna: string) =>
    `${TENTATIVAS}!${coluna}${PRIMEIRA_LINHA}:${coluna}${ateTentativa}`;
  const indicadores: [string, Celula, string][] = [
    [
      'Avaliações feitas',
      conta(n.feitas, `COUNTIF(${faixa('J')},">0")`),
      'Módulos com pelo menos uma tentativa.',
    ],
    [
      'Passou de primeira',
      conta(n.dePrimeira, `COUNTIF(${faixa('F')},"Passou de primeira")`),
      'Passou com 7,0 ou mais já na 1ª tentativa.',
    ],
    [
      'Passou depois de refazer',
      conta(n.depois, `COUNTIF(${faixa('F')},"Passou na *")`),
      'Passou numa tentativa depois da primeira.',
    ],
    [
      'Abaixo de 7,0',
      conta(n.abaixo, `COUNTIF(${faixa('F')},"Abaixo de 7,0")`),
      'Fez a avaliação, e a melhor nota ainda está abaixo de 7,0.',
    ],
    [
      'Assistiu e não fez',
      conta(n.pendentes, `COUNTIF(${faixa('F')},"Não fez")`),
      'Passou pelas aulas do módulo e ainda não fez a avaliação.',
    ],
    [
      'Média na 1ª tentativa',
      n.feitas ? conta(n.mediaDaPrimeira, `AVERAGE(${faixa('G')})`, 'decimal') : texto('—'),
      'O que ficou do conteúdo ao terminar as aulas, de 0 a 10.',
    ],
    [
      'Média na melhor tentativa',
      n.feitas ? conta(n.mediaDaMelhor, `AVERAGE(${faixa('H')})`, 'decimal') : texto('—'),
      'A melhor nota de cada avaliação feita, de 0 a 10.',
    ],
    [
      'Tentativas',
      n.tentativas ? conta(n.tentativas, `SUM(${faixa('J')})`) : inteiro(0),
      'Todas as vezes que fez uma avaliação, contando as que refez.',
    ],
    [
      'Tempo médio por tentativa',
      texto(n.tempoMedio === null ? '—' : duracaoDe(n.tempoMedio)),
      'Do começo ao fim da tentativa.',
    ],
    [
      'Tentativas no celular',
      n.tentativas ? conta(n.noCelular, `COUNTIF(${naTentativa('M')},"Celular")`) : inteiro(0),
      'As outras, no computador.',
    ],
    [
      'Pontos de atenção',
      inteiro(a.totalDePontos),
      a.totalDePontos
        ? 'Na aba Pontos de atenção, com uma ideia para a conversa.'
        : 'Nenhum agora.',
    ],
  ];
  for (const [rotulo, valor, explica] of indicadores)
    linha(texto(rotulo, 'rotulo'), valor, texto(explica));

  linha();
  alturas[linha(texto('Como ler', 'secao'))] = 24;
  // Uma linha cada, sem quebrar: o texto passa por cima das colunas vazias ao lado.
  for (const x of comoLerAsAvaliacoes()) linha(texto(x, 'observacao'));

  return { nome: 'Resumo', larguras: [30, 18, 74], linhas, alturas, mesclar, semGrade: true };
}

/**
 * A aba Respostas (só no painel do administrador): uma linha por pergunta de cada tentativa, conteúdo a
 * conteúdo, módulo a módulo e tentativa a tentativa, com a alternativa marcada, a certa e o tempo.
 */
function respostas(a: AvaliacoesDoLider): AbaDaPlanilha {
  const linhas: Celula[][] = [];
  for (const m of a.conteudos.flatMap((c) => c.modulos)) {
    const perguntas = m.perguntasNoDetalhe ?? [];
    m.tentativas.forEach((t, i) => {
      for (const q of perguntas) {
        const r = q.respostas[i];
        if (!r) continue;
        const certa = q.alternativas.find((x) => x.certa) ?? null;
        linhas.push([
          texto(m.nomeDoConteudo, 'textoForte'),
          texto(m.rotulo),
          texto(m.nomeDoModulo),
          inteiro(t.numero),
          quando(t),
          inteiro(q.numero),
          texto(q.enunciado ?? 'Pergunta que saiu do conteúdo (ficou só a correção)'),
          texto(r.letra ?? '—'),
          texto(r.texto ?? 'Não respondeu'),
          texto(certa?.letra ?? '—'),
          texto(certa?.texto ?? 'Não se sabe mais'),
          texto(r.acertou ? 'Sim' : 'Não', r.acertou ? 'verde' : 'vermelho'),
          inteiro(r.segundos),
          texto(q.explicacao),
        ]);
      }
    });
  }
  return tabela(
    RESPOSTAS,
    `Cada resposta de ${a.lider.primeiroNome}, pergunta a pergunta`,
    `Conteúdo a conteúdo, módulo a módulo e tentativa a tentativa, como a pergunta apareceu para o líder. A letra é a do portal (A, B, C...). ${AVISO_DO_GABARITO}`,
    [
      ['Conteúdo', 36],
      ['Módulo', 13],
      ['Nome do módulo', 26],
      ['Tentativa', 10],
      ['Data e hora', 19],
      ['Pergunta nº', 10],
      ['Pergunta', 56],
      ['Marcou', 9],
      ['Resposta marcada', 40],
      ['Certa', 8],
      ['Resposta certa', 40],
      ['Acertou', 10],
      ['Segundos', 10],
      ['Explicação', 50],
    ],
    linhas,
    'Nenhuma resposta ainda.',
  );
}

/** A avaliação de cada ponto (o ponto guarda o conteúdo e o módulo juntos, no "onde"). */
function porChave(a: AvaliacoesDoLider): Map<string, AvaliacaoDoModulo> {
  return new Map(a.conteudos.flatMap((c) => c.modulos.map((m) => [m.chave, m] as const)));
}

/** A pasta do Excel com as avaliações do líder. */
export function planilhaDasAvaliacoes(a: AvaliacoesDoLider, agora = new Date()): Blob {
  const nome = a.lider.primeiroNome;
  const avaliacao = porChave(a);
  const abas: AbaDaPlanilha[] = [
    resumo(a, agora),
    tabela(
      'Pontos de atenção',
      `Pontos de atenção nas avaliações de ${nome}`,
      'Convites para conversar, o que está em aberto primeiro: no máximo um por módulo. Nota de avaliação mede o que ficou do conteúdo, não a competência da pessoa.',
      [
        ['Tipo', 18],
        ['Ponto', 40],
        ['Conteúdo', 36],
        ['Módulo', 24],
        ['O que houve', 50],
        ['Para a conversa', 56],
      ],
      a.grupos.flatMap((g) =>
        g.pontos.map((p) => {
          const m = avaliacao.get(p.chave);
          const [tipo, estilo] = TIPOS_DE_PONTO[p.tipo];
          return [
            texto(tipo, estilo),
            texto(g.titulo, 'textoForte'),
            texto(m?.nomeDoConteudo ?? p.onde),
            texto(m ? (m.nomeDoModulo ? `${m.rotulo} · ${m.nomeDoModulo}` : m.rotulo) : null),
            texto(p.texto),
            texto(g.conversa),
          ];
        }),
      ),
      'Nenhum ponto de atenção agora.',
    ),
    tabela(
      MODULOS,
      `Cada avaliação de ${nome}`,
      'Conteúdo a conteúdo (a atividade mais recente antes), módulo a módulo. A nota vai de 0 a 10 e passa com 7,0. "Não fez": assistiu às aulas do módulo e não fez a avaliação.',
      [
        ['Conteúdo', 40],
        ['Categoria', 16],
        ['Módulo', 13],
        ['Nome do módulo', 30],
        ['Perguntas', 11],
        ['Situação', 22],
        ['1ª tentativa', 11],
        ['Melhor', 10],
        ['Última', 10],
        ['Tentativas', 11],
        ['Passou na tentativa', 12],
        ['Primeira em', 19],
        ['Última em', 19],
        ['Dias desde a última', 12],
      ],
      a.conteudos.flatMap((c) =>
        c.modulos.map((m) => [
          texto(m.nomeDoConteudo, 'textoForte'),
          texto(m.categoria),
          texto(m.rotulo),
          texto(m.nomeDoModulo),
          inteiro(m.perguntas || null),
          texto(rotuloDaSituacao(m), CHIP_DA_SITUACAO[m.situacao]),
          nota(m.primeira),
          nota(m.melhor),
          nota(m.ultima),
          inteiro(m.tentativas.length),
          texto(m.passouNa === null ? '—' : ordinal(m.passouNa)),
          quando(m.primeira),
          quando(m.ultima),
          inteiro(m.ultima ? m.ultima.ha : null),
        ]),
      ),
      'Nenhuma avaliação feita ainda.',
    ),
    tabela(
      TENTATIVAS,
      `Todas as tentativas de ${nome}`,
      'Da mais recente para a mais antiga, no horário de Brasília. A nota é a conta dos acertos (de 0 a 10, com uma casa); o tempo vai do começo ao fim da tentativa.',
      [
        ['Data e hora', 19],
        ['Conteúdo', 40],
        ['Categoria', 16],
        ['Módulo', 13],
        ['Nome do módulo', 30],
        ['Tentativa', 10],
        ['Acertos', 10],
        ['Perguntas', 11],
        ['Nota', 9],
        ['Passou', 10],
        ['Tempo (segundos)', 12],
        ['Segundos por pergunta', 12],
        ['Aparelho', 13],
      ],
      a.historico.map(({ tentativa: t, avaliacao: m }, i) => {
        const l = PRIMEIRA_LINHA + i;
        return [
          quando(t),
          texto(m.nomeDoConteudo, 'textoForte'),
          texto(m.categoria),
          texto(m.rotulo),
          texto(m.nomeDoModulo),
          inteiro(t.numero),
          inteiro(t.acertos),
          inteiro(t.total),
          {
            valor: t.nota,
            estilo: t.passou ? 'notaBoa' : 'notaBaixa',
            formula: `IF(H${l}=0,0,ROUND(G${l}*10/H${l},1))`,
          },
          {
            valor: t.passou ? 'Sim' : 'Não',
            estilo: t.passou ? 'verde' : 'vermelho',
            formula: `IF(I${l}>=7,"Sim","Não")`,
          },
          inteiro(t.duracao),
          {
            valor: t.total ? Math.round(t.duracao / t.total) : 0,
            estilo: 'inteiro',
            formula: `IF(H${l}=0,0,ROUND(K${l}/H${l},0))`,
          },
          texto(t.celular ? 'Celular' : 'Computador'),
        ];
      }),
      'Nenhuma tentativa ainda.',
    ),
  ];
  abas.push(respostas(a));
  return new Blob([planilhaXlsx(abas, `Avaliações dos módulos de ${a.lider.nome}`, agora)], {
    type: TIPO_XLSX,
  });
}

/** "avaliacoes-raquel-siqueira-2026-12-08.xlsx". */
export function nomeDaPlanilhaDasAvaliacoes(a: AvaliacoesDoLider): string {
  return nomeDoArquivoDasAvaliacoes(a, 'xlsx');
}
