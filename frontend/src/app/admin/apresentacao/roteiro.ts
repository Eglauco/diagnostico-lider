import { FaixaRh, GrupoCargoRh, PainelRh, ParteFaixa, ResultadoRh } from '../dados-rh';
import { FAIXAS, ORDEM_FAIXAS } from '../../compartilhado/faixas';
import { numero, prazoPorExtenso, whatsappLegivel } from '../../compartilhado/formatos';
import { ModoLogo } from '../../compartilhado/logo-no-escuro';
import { fotoDaApresentacao, FundoEmpresa, LogoEmpresa, MarcaEmpresa } from '../../compartilhado/tema-marca';

/**
 * O roteiro da apresentação para a diretoria, feita por quem administra o painel: as telas, na
 * ordem, já com o título que diz a conclusão (não só o assunto) e as notas para quem apresenta.
 * A conversa vem em capítulos (o retrato, a curva, onde trava, o que fazer), com agenda na frente
 * e encerramento no fim. Tudo sai da foto anônima do resultado (a da aba Resultado do painel, com as
 * ações) e da participação ao vivo; nada aqui identifica um líder, mesmo o painel sabendo quem
 * respondeu.
 */

export type TipoTela =
  | 'abertura'
  | 'agenda'
  | 'capitulo'
  | 'participacao'
  | 'indice'
  | 'curva'
  | 'faixas'
  | 'dimensoes'
  | 'cargos'
  | 'acoes'
  | 'resumo'
  | 'encerramento';

export interface FaixaTela {
  codigo: string;
  /** "Carreira no platô". */
  titulo: string;
  /** "Platô". */
  rotulo: string;
  quantidade: number;
  percentual: number;
  minimo: number;
  maximo: number;
  leitura: string | null;
}

/** Cada líder da avaliação, sem nome: respondeu, começou e parou, ou ainda não respondeu. */
export type SituacaoPonto = 'respondeu' | 'comecou' | 'falta';

export interface LinhaDimensao {
  codigo: string;
  nome: string;
  media: number;
  referencia: number | null;
  emAlerta: number;
  fortes: number;
  destaque: 'forte' | 'fragil' | null;
  /** A cor da faixa em que a média cai. */
  cor: string;
}

export interface DegrauCargo {
  nome: string;
  lideres: number;
  media: number;
  travados: number;
  faixas: ParteFaixa[];
  maisTravado: boolean;
}

export interface TempoTela {
  rotulo: string;
  lideres: number;
  media: number | null;
  oculto: boolean;
}

export interface NumeroResumo {
  valor: number;
  sufixo: string;
  rotulo: string;
  detalhe: string;
  /** A cor do número (a da faixa, quando é de uma faixa). */
  cor: string | null;
}

/** Um capítulo da conversa, na agenda e na tela que abre cada um. */
export interface Capitulo {
  /** "01". */
  numero: string;
  titulo: string;
  frase: string;
}

/** Uma linha do contato no encerramento. */
export interface Contato {
  rotulo: string;
  texto: string;
}

interface BaseTela {
  /** Único no roteiro: vira o id do título (aria-labelledby). */
  id: string;
  /** O assunto, em cima do título. */
  rotulo: string;
  /** A conclusão da tela. */
  titulo: string;
  /** O que dizer: só aparece nas notas do apresentador. */
  notas: string[];
  /** O capítulo a que a tela pertence ("02"), mostrado antes do assunto; null fora deles. */
  capitulo: string | null;
}

export type Tela = BaseTela &
  (
    | { tipo: 'abertura'; subtitulo: string; foto: FundoEmpresa | null; indiceGrupo: number }
    | { tipo: 'agenda'; capitulos: Capitulo[] }
    | { tipo: 'capitulo'; numero: string; frase: string; de: number }
    | {
        tipo: 'participacao';
        responderam: number;
        total: number;
        comecaram: number;
        percentual: number;
        pontos: SituacaoPonto[];
        fatos: string[];
        nota: string | null;
      }
    | {
        tipo: 'indice';
        media: number;
        mediana: number;
        menor: number;
        maior: number;
        faixa: FaixaTela;
        zonas: FaixaTela[];
        referencia: { media: number; lideres: number } | null;
        comparacao: string | null;
      }
    | { tipo: 'curva'; pontos: { indice: number; faixa: string; quantidade: number }[]; faixas: FaixaTela[]; subtitulo: string | null }
    | { tipo: 'faixas'; faixas: FaixaTela[] }
    | {
        tipo: 'dimensoes';
        linhas: LinhaDimensao[];
        limites: { alerta: number; forte: number };
        acao: { nome: string; texto: string } | null;
      }
    | { tipo: 'cargos'; degraus: DegrauCargo[]; tempos: TempoTela[]; nota: string | null }
    | { tipo: 'acoes'; faixa: FaixaTela; acoes: string[] }
    | { tipo: 'resumo'; numeros: NumeroResumo[]; rodape: string; foto: FundoEmpresa | null }
    | { tipo: 'encerramento'; contatos: Contato[] }
  );

/** A marca dona do diagnóstico, que assina as telas ao lado da marca da empresa: nome, logo e site. */
export interface Apresentador {
  nome: string | null;
  logo: LogoEmpresa | null;
  site?: string | null;
}

/**
 * Quem está apresentando (o usuário logado no painel): o contato que a diretoria leva no fim, para
 * falar com quem conduziu a reunião.
 */
export interface Vendedor {
  nome: string;
  email: string;
  /** Só os dígitos (ou null). */
  whatsapp: string | null;
}

/** Como cada logo vai sobre o fundo escuro: branca (vazada, de uma cor) ou numa placa clara. */
export interface ModosLogo {
  empresa: ModoLogo;
  apresentador: ModoLogo;
}

export interface Roteiro {
  empresa: MarcaEmpresa;
  /** null: sem marca de quem apresenta, as telas levam só a da empresa. */
  apresentador: Apresentador | null;
  logos: ModosLogo;
  final: boolean;
  respostas: number;
  /** O dia da reunião, por extenso ("30 de novembro de 2026"). */
  data: string;
  telas: Tela[];
}

/** Acima de tantos líderes, um ponto por pessoa fica miúdo demais: a participação vira um anel. */
export const MAXIMO_PONTOS = 240;

/** "no platô", "com a carreira travada", "em ascensão": o jeito de dizer cada faixa numa frase. */
const NA_FAIXA: Record<string, string> = {
  TRAVADA: 'com a carreira travada',
  PLATO: 'no platô',
  ASCENSAO: 'em ascensão',
};

const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);
const minuscula = (texto: string) => texto.charAt(0).toLowerCase() + texto.slice(1);
const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

function faixaTela(f: FaixaRh): FaixaTela {
  return {
    codigo: f.codigo,
    titulo: f.titulo,
    rotulo: FAIXAS[f.codigo]?.rotulo ?? f.titulo,
    quantidade: f.quantidade,
    percentual: f.percentual,
    minimo: f.minimo,
    maximo: f.maximo,
    leitura: f.leitura,
  };
}

/** As faixas sempre na mesma ordem (travada, platô, ascensão), como no resto da página. */
function emOrdem(faixas: FaixaRh[]): FaixaTela[] {
  const pos = (c: string) => {
    const i = (ORDEM_FAIXAS as readonly string[]).indexOf(c);
    return i < 0 ? 99 : i;
  };
  return [...faixas].sort((a, b) => pos(a.codigo) - pos(b.codigo)).map(faixaTela);
}

function corDaNota(nota: number, limites: { alerta: number; forte: number }): string {
  return nota < limites.alerta ? FAIXAS['TRAVADA'].cor : nota < limites.forte ? FAIXAS['PLATO'].cor : FAIXAS['ASCENSAO'].cor;
}

/** "4 pontos acima da média geral", "1 ponto abaixo da média geral" ou "Na média geral". */
export function comparacaoComGeral(media: number, geral: number): string {
  const diferenca = media - geral;
  if (diferenca === 0) return 'Na média geral';
  const pontos = Math.abs(diferenca);
  return `${pontos} ${plural(pontos, 'ponto', 'pontos')} ${diferenca > 0 ? 'acima' : 'abaixo'} da média geral`;
}

/** O título da curva: o que mais pesa na distribuição, sem exagerar quando o grupo está dividido. */
export function tituloDaDistribuicao(faixas: FaixaTela[]): string {
  const comLideres = faixas.filter((f) => f.quantidade > 0);
  const maior = [...comLideres].sort((a, b) => b.quantidade - a.quantidade)[0];
  if (!maior) return 'O grupo na curva da carreira';
  const empate = comLideres.filter((f) => f.quantidade === maior.quantidade).length > 1;
  if (empate || maior.percentual < 40) return 'O grupo está dividido entre as faixas';
  const onde = NA_FAIXA[maior.codigo] ?? minuscula(maior.titulo);
  if (maior.percentual === 100) return `Todos os líderes estão ${onde}`;
  if (maior.percentual > 50) return `A maioria dos líderes está ${onde}`;
  if (maior.percentual === 50) return `Metade dos líderes está ${onde}`;
  return `Quase metade dos líderes está ${onde}`;
}

/** "Desenvolvimento é o ponto forte; Visibilidade pede atenção." */
export function tituloDasDimensoes(linhas: LinhaDimensao[]): string {
  const forte = linhas.find((l) => l.destaque === 'forte');
  const fragil = linhas.find((l) => l.destaque === 'fragil');
  if (forte && fragil) return `${forte.nome} é o ponto forte; ${fragil.nome} pede atenção`;
  if (fragil) return `${fragil.nome} é a dimensão que mais pede atenção`;
  if (forte) return `${forte.nome} é a dimensão mais forte`;
  return 'Como o grupo está em cada dimensão';
}

/** A escada dos cargos: o mais alto em cima; "Outros cargos" por último. */
function escada(grupos: GrupoCargoRh[]): GrupoCargoRh[] {
  return [...grupos.filter((g) => !g.outros).reverse(), ...grupos.filter((g) => g.outros)];
}

/** Omit que respeita cada tipo de tela (o Omit comum junta todos e perde os campos de cada um). */
type SemCampo<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** Uma tela sem capítulo ainda (ele é dado quando os capítulos são montados). */
type TelaSolta = SemCampo<Tela, 'capitulo'> & { capitulo?: string | null };

/**
 * Monta as telas. Sem dados (o resultado ainda fechado, com menos de 3 respostas), não há
 * apresentação: devolve null.
 */
export function montarRoteiro(
  resultado: ResultadoRh | null | undefined,
  painel: PainelRh | null | undefined,
  quemApresenta: Apresentador | null | undefined = null,
  logos: ModosLogo = { empresa: 'placa', apresentador: 'placa' },
  vendedor: Vendedor | null = null,
  hoje: Date = new Date(),
): Roteiro | null {
  const d = resultado?.dados;
  if (!resultado || !d || !painel || resultado.estado === 'AGUARDANDO') return null;

  const final = resultado.estado === 'FINAL';
  const empresa = painel.empresa;
  const foto = fotoDaApresentacao(empresa);
  const faixas = emOrdem(d.faixas);
  const faixaDaMedia = faixaTela(d.faixaDaMedia);
  const naMedia = NA_FAIXA[faixaDaMedia.codigo] ?? minuscula(faixaDaMedia.titulo);
  const p = painel.participacao;
  const total = Math.max(p.total, p.responderam);
  const percentual = total ? Math.round((p.responderam / total) * 100) : 0;
  const apresentador = quemApresenta && (quemApresenta.nome || quemApresenta.logo) ? quemApresenta : null;
  const data = DIA.format(hoje);

  // ------------------------------------------------------------------ 01. O retrato do grupo
  const retrato: TelaSolta[] = [];
  const fatos: string[] = [];
  if (p.comecaram > 0) {
    fatos.push(`${numero(p.comecaram)} ${plural(p.comecaram, 'começou e ainda não terminou', 'começaram e ainda não terminaram')}`);
  }
  fatos.push(`Tempo mediano de resposta: ${d.participacao.tempoMediano}`);
  if (painel.encerraEm) {
    fatos.push(painel.encerrada ? 'A avaliação já terminou' : `A avaliação vai até ${prazoPorExtenso(painel.encerraEm)}`);
  }
  const baseMenor = resultado.respostas < painel.concluidos;
  const pontos: SituacaoPonto[] =
    total <= MAXIMO_PONTOS
      ? [
          ...Array<SituacaoPonto>(p.responderam).fill('respondeu'),
          ...Array<SituacaoPonto>(Math.min(p.comecaram, total - p.responderam)).fill('comecou'),
        ]
      : [];
  while (pontos.length && pontos.length < total) pontos.push('falta');

  retrato.push({
    tipo: 'participacao',
    id: 'participacao',
    rotulo: 'Participação',
    titulo: p.responderam === total && total > 1 ? `Todos os ${numero(total)} líderes responderam` : `${numero(p.responderam)} de ${numero(total)} líderes responderam`,
    responderam: p.responderam,
    total,
    comecaram: p.comecaram,
    percentual,
    pontos,
    fatos,
    nota: baseMenor ? `O resultado a seguir usa ${numero(resultado.respostas)} respostas: ele muda de 3 em 3, para proteger o anonimato.` : null,
    notas: [
      `${numero(p.responderam)} de ${numero(total)} líderes responderam (${percentual}%).`,
      ...(p.comecaram > 0 ? [`${numero(p.comecaram)} ${plural(p.comecaram, 'começou e parou', 'começaram e pararam')} no meio: um lembrete costuma trazer de volta.`] : []),
      ...(baseMenor
        ? [`O resultado usa ${numero(resultado.respostas)} respostas, não ${numero(painel.concluidos)}: ele só muda quando chegam 3 novas, para ninguém deduzir a resposta de quem acabou de terminar.`]
        : []),
    ],
  });

  const comparacao = d.referencia ? comparacaoComGeral(d.indice.media, d.referencia.media) : null;
  retrato.push({
    tipo: 'indice',
    id: 'indice',
    rotulo: 'Índice médio do grupo',
    titulo: `Na média, o grupo está ${naMedia}`,
    media: d.indice.media,
    mediana: d.indice.mediana,
    menor: d.indice.menor,
    maior: d.indice.maior,
    faixa: faixaDaMedia,
    zonas: faixas,
    referencia: d.referencia ? { media: d.referencia.media, lideres: d.referencia.lideres } : null,
    comparacao,
    notas: [
      'O índice vai de 0 a 100. Quanto mais alto, mais perto da subida da curva; quanto mais baixo, mais perto da queda.',
      `A média é ${d.indice.media} e a mediana, ${d.indice.mediana}: metade do grupo fica abaixo de ${d.indice.mediana} e metade acima. O menor índice foi ${d.indice.menor} e o maior, ${d.indice.maior}.`,
      ...(d.referencia
        ? [`A média de todos os ${numero(d.referencia.lideres)} líderes que já fizeram o diagnóstico é ${d.referencia.media}: ${d.referencia.comparacao}.`]
        : []),
    ],
  });

  // ------------------------------------------------------------------ 02. A curva da carreira
  const curva: TelaSolta[] = [];
  const travada = faixas.find((f) => f.codigo === 'TRAVADA');
  const tituloCurva = tituloDaDistribuicao(faixas);
  const contagem = faixas
    .filter((f) => f.quantidade > 0)
    .map((f) => `${numero(f.quantidade)} ${NA_FAIXA[f.codigo] ?? minuscula(f.titulo)}`);
  curva.push({
    tipo: 'curva',
    id: 'curva',
    rotulo: 'O grupo na curva da carreira',
    titulo: tituloCurva,
    pontos: d.pontos,
    faixas,
    subtitulo:
      travada && travada.quantidade > 0 && !tituloCurva.includes('travada')
        ? `${numero(travada.quantidade)} ${plural(travada.quantidade, 'líder está', 'líderes estão')} com a carreira travada (${travada.percentual}%)`
        : null,
    notas: [
      'Cada bolinha reúne os líderes de um trecho do índice: quanto maior, mais líderes, e o número diz quantos. Ninguém é identificado.',
      `${maiuscula(juntar(contagem))}.`,
      'A curva sobe, estabiliza no platô e, se nada muda, começa a cair. O índice alto fica na subida; o baixo, depois do platô.',
    ],
  });
  if (faixas.some((f) => f.leitura)) {
    curva.push({
      tipo: 'faixas',
      id: 'faixas',
      rotulo: 'Como o grupo se distribui',
      titulo: 'O que cada faixa quer dizer',
      faixas,
      notas: faixas.filter((f) => f.quantidade > 0 && f.leitura).map((f) => `${f.titulo} (${numero(f.quantidade)}): ${f.leitura}`),
    });
  }

  // ------------------------------------------------------------------ 03. Onde a carreira trava
  const risco: TelaSolta[] = [];
  if (d.dimensoes.length) {
    const linhas: LinhaDimensao[] = d.dimensoes.map((dim) => ({
      codigo: dim.codigo,
      nome: dim.nome,
      media: dim.media,
      referencia: dim.referencia,
      emAlerta: dim.emAlerta,
      fortes: dim.fortes,
      destaque: dim.destaque,
      cor: corDaNota(dim.media, d.limites),
    }));
    const forte = d.dimensoes.find((x) => x.destaque === 'forte');
    const fragil = d.dimensoes.find((x) => x.destaque === 'fragil');
    risco.push({
      tipo: 'dimensoes',
      id: 'dimensoes',
      rotulo: 'Por dimensão',
      titulo: tituloDasDimensoes(linhas),
      linhas,
      limites: d.limites,
      acao: fragil?.acao ? { nome: fragil.nome, texto: fragil.acao } : null,
      notas: [
        ...(forte ? [`${forte.nome} é a dimensão mais forte, com ${forte.media}: ${forte.fortes}% dos líderes têm ${d.limites.forte} ou mais.`] : []),
        ...(fragil
          ? [`${fragil.nome} pede atenção, com ${fragil.media}: ${fragil.emAlerta}% dos líderes ficaram abaixo de ${d.limites.alerta}.`]
          : []),
        ...(d.dimensoes.some((x) => x.referencia !== null)
          ? ['O traço fino em cada barra é a média geral de todos os líderes que já fizeram o diagnóstico.']
          : []),
      ],
    });
  }
  if (final && d.porCargo && d.porCargo.grupos.length) {
    const pc = d.porCargo;
    const maisTravado = pc.maisTravado;
    risco.push({
      tipo: 'cargos',
      id: 'cargos',
      rotulo: 'Em que nível a carreira trava',
      titulo: maisTravado ? `${maisTravado.nome} é o cargo com mais carreiras travadas` : 'Como está cada nível da liderança',
      degraus: escada(pc.grupos).map((g) => ({
        nome: g.nome,
        lideres: g.lideres,
        media: g.media,
        travados: g.travados,
        faixas: g.faixas,
        maisTravado: maisTravado?.nome === g.nome,
      })),
      tempos: pc.tempos.map((t) => ({ rotulo: t.rotulo, lideres: t.lideres, media: t.media, oculto: t.oculto })),
      nota: pc.notaAnonimato,
      notas: [
        ...(maisTravado
          ? [
              `${maisTravado.travados}% dos líderes em ${maisTravado.nome} estão na faixa travada, e o índice médio do cargo é ${maisTravado.media}, contra ${d.indice.media} do grupo.`,
            ]
          : []),
        'A escada vai do cargo mais alto para o primeiro nível. Um cargo só aparece sozinho com 3 líderes ou mais.',
        ...(pc.notaAnonimato ? [pc.notaAnonimato] : []),
      ],
    });
  }

  // ------------------------------------------------------------------ 04. O que fazer
  const fazer: TelaSolta[] = [];
  for (const f of faixas) {
    const original = d.faixas.find((x) => x.codigo === f.codigo);
    if (!original || f.quantidade === 0 || original.acoes.length === 0) continue;
    const onde = NA_FAIXA[f.codigo] ?? minuscula(f.titulo);
    fazer.push({
      tipo: 'acoes',
      id: `acoes-${f.codigo.toLowerCase()}`,
      rotulo: 'O que a empresa pode fazer',
      titulo: f.quantidade === 1 ? `Para o líder ${onde}` : `Para os ${numero(f.quantidade)} líderes ${onde}`,
      faixa: f,
      acoes: original.acoes.slice(0, 3),
      notas: [
        ...(f.leitura ? [f.leitura] : []),
        'Pergunte qual destas ações a diretoria quer começar primeiro: é a deixa para mostrar como você pode ajudar.',
      ],
    });
  }

  // ------------------------------------------------------------------ Os capítulos, na ordem
  const temCargos = risco.some((t) => t.tipo === 'cargos');
  const partes: { titulo: string; frase: string; nota: string; telas: TelaSolta[] }[] = [
    {
      titulo: 'O retrato do grupo',
      frase: 'Quantos responderam e onde o grupo está, na média.',
      nota: 'Primeiro, o retrato: quantos líderes responderam e onde o grupo está na média.',
      telas: retrato,
    },
    {
      titulo: 'A curva da carreira',
      frase: 'Onde cada líder está, sem nomes, e o que isso quer dizer.',
      nota: 'Agora a curva: cada bolinha mostra quantos líderes estão naquele trecho, sem nomes. É a imagem que a diretoria vai lembrar.',
      telas: curva,
    },
    {
      titulo: 'Onde a carreira trava',
      frase: temCargos ? 'As dimensões e os níveis que mais pedem atenção.' : 'As dimensões que mais pedem atenção.',
      nota: 'Onde a carreira trava: o que segura o grupo e onde agir primeiro.',
      telas: risco,
    },
    {
      titulo: 'O que fazer',
      frase: 'Um caminho para cada grupo de líderes.',
      nota: 'O que fazer: um caminho para cada grupo. É aqui que a conversa vira decisão.',
      telas: fazer,
    },
  ].filter((parte) => parte.telas.length > 0);
  const capitulos: Capitulo[] = partes.map((parte, i) => ({ numero: String(i + 1).padStart(2, '0'), titulo: parte.titulo, frase: parte.frase }));

  const telas: TelaSolta[] = [];

  // Abertura e agenda ----------------------------------------------------------------------------
  telas.push({
    tipo: 'abertura',
    id: 'abertura',
    rotulo: 'Diagnóstico do Líder · Confidencial',
    titulo: 'A carreira dos seus líderes',
    subtitulo: `${numero(resultado.respostas)} ${plural(resultado.respostas, 'resposta', 'respostas')}, ${d.periodo}`,
    foto,
    indiceGrupo: d.indice.media,
    notas: [
      'Agradeça o tempo da diretoria e conte o objetivo da conversa: mostrar em que momento da carreira estão os líderes e onde a empresa pode agir.',
      `Cada líder respondeu sozinho, em cerca de ${d.participacao.tempoMediano}. Ninguém aqui vê o resultado de uma pessoa: só os números do grupo.`,
      ...(final ? [] : ['Este é um resultado parcial: ele só muda quando chegam 3 respostas novas, e os cargos entram no resultado final.']),
    ],
  });
  telas.push({
    tipo: 'agenda',
    id: 'agenda',
    rotulo: 'Agenda',
    titulo: 'O que vamos ver',
    capitulos,
    notas: [
      `Mostre o caminho da conversa: ${capitulos.length} ${plural(capitulos.length, 'parte', 'partes')}, cerca de 30 minutos, e as perguntas no fim.`,
      'Tudo o que aparece é do grupo: ninguém é identificado.',
    ],
  });

  // Os capítulos ---------------------------------------------------------------------------------
  partes.forEach((parte, i) => {
    const numero = capitulos[i].numero;
    telas.push({
      tipo: 'capitulo',
      id: `capitulo-${numero}`,
      rotulo: `Parte ${i + 1} de ${partes.length}`,
      titulo: parte.titulo,
      numero,
      frase: parte.frase,
      de: partes.length,
      notas: [parte.nota],
    });
    for (const t of parte.telas) telas.push({ ...t, capitulo: numero });
  });

  // Resumo e encerramento ------------------------------------------------------------------------
  const asc = faixas.find((f) => f.codigo === 'ASCENSAO');
  const terceiro: NumeroResumo =
    travada && travada.quantidade > 0
      ? {
          valor: travada.percentual,
          sufixo: '%',
          rotulo: 'com a carreira travada',
          detalhe: `${numero(travada.quantidade)} ${plural(travada.quantidade, 'líder', 'líderes')}`,
          cor: FAIXAS['TRAVADA'].cor,
        }
      : {
          valor: asc?.percentual ?? 0,
          sufixo: '%',
          rotulo: 'em ascensão',
          detalhe: `${numero(asc?.quantidade ?? 0)} ${plural(asc?.quantidade ?? 0, 'líder', 'líderes')}`,
          cor: FAIXAS['ASCENSAO'].cor,
        };
  telas.push({
    tipo: 'resumo',
    id: 'resumo',
    rotulo: 'Em resumo',
    titulo: 'O que fica desta conversa',
    numeros: [
      { valor: percentual, sufixo: '%', rotulo: 'de participação', detalhe: `${numero(p.responderam)} de ${numero(total)} líderes`, cor: null },
      { valor: d.indice.media, sufixo: '/100', rotulo: 'índice médio', detalhe: faixaDaMedia.titulo, cor: FAIXAS[faixaDaMedia.codigo]?.cor ?? null },
      terceiro,
    ],
    rodape: final
      ? `Resultado final, com ${numero(resultado.respostas)} respostas ${d.periodo}.`
      : `Resultado parcial, com ${numero(resultado.respostas)} respostas: ele muda a cada 3 respostas novas.`,
    foto,
    notas: [
      'Retome os três números e abra para perguntas.',
      ...(final ? [] : ['Quando a avaliação terminar, o resultado final traz também os cargos e cada pergunta.']),
    ],
  });

  telas.push({
    tipo: 'encerramento',
    id: 'encerramento',
    rotulo: apresentador?.nome ?? 'Diagnóstico do Líder',
    titulo: 'Obrigado.',
    contatos: contatosDoEncerramento(apresentador, vendedor),
    notas: [
      'Agradeça o tempo da diretoria.',
      ...(vendedor ? [`O contato na tela é o seu (${vendedor.email}${vendedor.whatsapp ? ', ' + whatsappLegivel(vendedor.whatsapp) : ''}): convide a diretoria a falar com você.`] : []),
      'Antes de sair, combine o próximo passo: quem decide e quando vocês voltam a conversar.',
      'O PDF completo, com todos os números e as ações, sai no painel, na aba Resultado da empresa.',
    ],
  });

  return {
    empresa,
    apresentador,
    logos,
    final,
    respostas: resultado.respostas,
    data,
    telas: telas.map((t) => ({ ...t, capitulo: t.capitulo ?? null }) as Tela),
  };
}

/**
 * O contato do encerramento, na ordem da tela: com quem falar (quem apresentou), o e-mail e o
 * WhatsApp dessa pessoa e o site da marca (o que houver).
 */
export function contatosDoEncerramento(marca: Apresentador | null | undefined, vendedor: Vendedor | null | undefined): Contato[] {
  const contatos: Contato[] = [];
  if (vendedor?.nome) contatos.push({ rotulo: 'Fale com', texto: vendedor.nome });
  if (vendedor?.email) contatos.push({ rotulo: 'E-mail', texto: vendedor.email });
  if (vendedor?.whatsapp) contatos.push({ rotulo: 'WhatsApp', texto: whatsappLegivel(vendedor.whatsapp) });
  if (marca?.site) contatos.push({ rotulo: 'Site', texto: marca.site });
  return contatos;
}

/** "a, b e c". */
function juntar(partes: string[]): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}
