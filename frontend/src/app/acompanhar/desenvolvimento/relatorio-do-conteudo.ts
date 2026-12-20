import { BLOCOS_DO_DIA, DIAS_DA_SEMANA } from './dados-lider';
import { duracaoDe } from './avaliacoes-do-lider';
import { ConteudoImpresso } from './conteudo-impresso';
import {
  ESTADOS_NO_CONTEUDO,
  EstadoNoConteudo,
  ondeEstaNoConteudo,
  ondeParouNaAula,
  PainelDoConteudo,
} from './conteudo-na-equipe';
import { Impresso } from './impressao-do-relatorio';
import { emBrasilia } from './relatorio-do-lider';
import { nomeDaSemana } from './situacoes';
import cssDasAvaliacoes from './avaliacoes-impresso.css' with { loader: 'text' };
import cssDoConteudo from './conteudo-impresso.css' with { loader: 'text' };
import cssDaBase from './impresso-base.css' with { loader: 'text' };

/**
 * O painel de um conteúdo no papel e no Excel: só o que o relatório diz (nomes, números e frases), sem as
 * evoluções inteiras dos líderes, para o PDF guardado ser reconhecido pelo que diz (a chave) e a planilha
 * sair do mesmo lugar. Respeita o cargo escolhido na aba; as respostas, só no painel do administrador.
 */

export interface LiderNoRelatorio {
  nome: string;
  cargo: string | null;
  estado: EstadoNoConteudo;
  situacao: string;
  /** 0 a 1. */
  progresso: number;
  /** "Parou na Aula 3, em 4:10 de 12:00 · sem avançar há 3 semanas". */
  onde: string;
  /** A aula em que está ("Aula 3"; null nos concluídos e em quem não começou). */
  aula: string | null;
  ultimaHa: number | null;
  comecouHa: number | null;
  concluidoHa: number | null;
  diasParaConcluir: number | null;
  /** Os minutos no conteúdo (desde sempre, com o servidor). */
  minutos: number;
  curtida: string | null;
  notaPrimeira: number | null;
  notaMelhor: number | null;
  tentativas: number | null;
  indicadoHa: number | null;
}

export interface AulaNoRelatorio {
  posicao: number;
  rotulo: string;
  nome: string;
  modulo: string | null;
  /** A duração, em minutos (com uma casa). */
  minutos: number;
  chegaram: number;
  queda: number;
  maiorQueda: boolean;
  agora: number;
  parados: { nome: string; onde: string; ha: number }[];
  /** Os minutos assistidos nela (null: sem tempo guardado por aula). */
  assistidos: number | null;
  reviram: number;
}

export interface PerguntaNoRelatorio {
  numero: number;
  enunciado: string;
  responderam: number;
  acertaram: number;
  emBranco: number;
  segundos: number | null;
  alternativas: { letra: string; texto: string; certa: boolean; vezes: number }[];
  erro: { letra: string; texto: string; vezes: number } | null;
  explicacao: string | null;
}

export interface AvaliacaoNoRelatorio {
  rotulo: string;
  perguntas: number;
  viram: number;
  fizeram: number;
  faltam: string[];
  abaixo: string[];
  passaramDePrimeira: number;
  passaramDepois: number;
  mediaPrimeira: number | null;
  mediaMelhor: number | null;
  tentativasPorLider: number | null;
  faixas: number[];
  detalhe: PerguntaNoRelatorio[] | null;
}

export interface RelatorioDoConteudo {
  empresa: string;
  /** AAAA-MM-DD em Brasília. */
  hoje: string;
  /** AAAA-MM-DDTHH:MM em Brasília. */
  geradoEm: string;
  cargo: string | null;
  periodo: number;
  /** O servidor respondeu: o começo de cada um, o tempo por aula e as notas estão no relatório. */
  completo: boolean;
  conteudo: { id: string; nome: string; categoria: string; sobre: string; umVideo: boolean };
  frase: string;
  contagem: Record<EstadoNoConteudo, number>;
  comAcesso: number;
  comecaram: number;
  taxa: number | null;
  taxaDoTime: number | null;
  curtidas: { amei: number; gostei: number; nao: number; total: number; parte: number | null };
  gostaramDoTime: number | null;
  ondeParam: { rotulo: string; nome: string; quantos: number } | null;
  maiorQueda: { rotulo: string; nome: string; de: number; para: number } | null;
  minutosNoPeriodo: number;
  lideresNoPeriodo: number;
  diasParaConcluir: number | null;
  indicacoes: { total: number; comecaram: number; concluiram: number };
  /** No período: a parte no celular e o horário de pico ("na terça, das 12h às 14h"). */
  celular: number | null;
  pico: string | null;
  semanas: { nome: string; minutos: number; comecos: number; conclusoes: number }[];
  aulas: AulaNoRelatorio[];
  comTempoPorAula: boolean;
  /** Os minutos de antes de o portal guardar a aula. */
  minutosSemAula: number;
  lideres: LiderNoRelatorio[];
  avaliacoes: AvaliacaoNoRelatorio[];
}

export interface ContextoDoRelatorio {
  empresa: string;
  cargo: string | null;
  periodo: number;
  hoje: string;
  agora: Date;
  completo: boolean;
}

const umaCasa = (v: number) => Math.round(v * 10) / 10;

/** O painel do conteúdo, como o relatório conta. */
export function montarRelatorioDoConteudo(
  p: PainelDoConteudo,
  c: ContextoDoRelatorio,
): RelatorioDoConteudo {
  const t = p.titulo;
  const aulasDoConteudo = p.umVideo
    ? 'Um vídeo'
    : `${p.aulas.length} aulas${p.variosModulos ? ` em ${p.modulos.length} módulos` : ''}`;
  const nomeDoModulo = new Map(p.modulos.map((m) => [m.numero, m.nome]));
  const pico = p.horarios.pico;
  return {
    empresa: c.empresa,
    hoje: c.hoje,
    geradoEm: emBrasilia(c.agora),
    cargo: c.cargo,
    periodo: c.periodo,
    completo: c.completo,
    conteudo: {
      id: t.id,
      nome: t.nome,
      categoria: p.categoria.nome,
      sobre: p.duracao ? `${aulasDoConteudo} · ${duracaoDe(p.duracao)}` : aulasDoConteudo,
      umVideo: p.umVideo,
    },
    frase: p.frase,
    contagem: p.contagem,
    comAcesso: p.comAcesso,
    comecaram: p.comecaram,
    taxa: p.taxa,
    taxaDoTime: p.taxaDoTime,
    curtidas: p.curtidas,
    gostaramDoTime: p.gostaramDoTime,
    ondeParam: p.ondeParam
      ? { rotulo: p.ondeParam.rotulo, nome: p.ondeParam.nome, quantos: p.ondeParam.parados.length }
      : null,
    maiorQueda: p.maiorQueda
      ? {
          rotulo: p.maiorQueda.rotulo,
          nome: p.maiorQueda.nome,
          de: p.aulas[p.maiorQueda.indice - 1]?.chegaram ?? 0,
          para: p.maiorQueda.chegaram,
        }
      : null,
    minutosNoPeriodo: p.minutosNoPeriodo,
    lideresNoPeriodo: p.lideresNoPeriodo,
    diasParaConcluir: p.diasParaConcluir,
    indicacoes: p.indicacoes,
    celular: p.horarios.minutos ? umaCasa(p.horarios.celular * 100) / 100 : null,
    pico: pico ? textoDoPico(pico.dia, pico.bloco) : null,
    semanas: p.semanas.minutos.map((minutos, i) => ({
      nome: nomeDaSemana(i),
      minutos,
      comecos: p.semanas.comecos[i],
      conclusoes: p.semanas.conclusoes[i],
    })),
    aulas: p.aulas.map((a) => ({
      posicao: a.indice + 1,
      rotulo: a.rotulo,
      nome: a.nome,
      modulo: p.variosModulos ? `Módulo ${a.modulo} · ${nomeDoModulo.get(a.modulo) ?? ''}` : null,
      minutos: umaCasa(a.duracao / 60),
      chegaram: a.chegaram,
      queda: a.queda,
      maiorQueda: a === p.maiorQueda,
      agora: a.agora,
      parados: a.parados.map((x) => ({ nome: x.e.lider.nome, onde: ondeParouNaAula(x), ha: x.ha })),
      assistidos: a.segundos === null ? null : Math.round(a.segundos / 60),
      reviram: a.reviram,
    })),
    comTempoPorAula: p.comTempoPorAula,
    minutosSemAula: Math.round(p.semAula / 60),
    lideres: p.lideres.map((l) => ({
      nome: l.e.lider.nome,
      cargo: l.e.lider.cargo ?? null,
      estado: l.estado,
      situacao: ESTADOS_NO_CONTEUDO[l.estado].rotulo,
      progresso: l.progresso,
      onde: ondeEstaNoConteudo(l, p.umVideo),
      aula: l.aula && !p.umVideo ? l.aula.rotulo : null,
      ultimaHa: l.ultimaHa,
      comecouHa: l.comecouHa,
      concluidoHa: l.concluidoHa,
      diasParaConcluir: l.diasParaConcluir,
      minutos: Math.round(l.segundos / 60),
      curtida:
        l.curtida === 'amei'
          ? 'Amei'
          : l.curtida === 'gostei'
            ? 'Gostei'
            : l.curtida === 'nao'
              ? 'Não gostei'
              : null,
      notaPrimeira: l.notas?.primeira ?? null,
      notaMelhor: l.notas?.melhor ?? null,
      tentativas: l.notas?.tentativas ?? null,
      indicadoHa: l.indicadoHa,
    })),
    avaliacoes: p.avaliacoes.map((a) => ({
      rotulo: p.variosModulos ? `Módulo ${a.modulo} · ${a.nome}` : a.nome,
      perguntas: a.perguntas,
      viram: a.viram,
      fizeram: a.fizeram,
      faltam: a.faltam.map((e) => e.lider.nome),
      abaixo: a.abaixo.map((e) => e.lider.nome),
      passaramDePrimeira: a.passaramDePrimeira,
      passaramDepois: a.passaramDepois,
      mediaPrimeira: a.mediaPrimeira === null ? null : umaCasa(a.mediaPrimeira),
      mediaMelhor: a.mediaMelhor === null ? null : umaCasa(a.mediaMelhor),
      tentativasPorLider: a.tentativasPorLider === null ? null : umaCasa(a.tentativasPorLider),
      faixas: a.faixas,
      detalhe:
        a.detalhe?.map((q) => ({
          numero: q.numero,
          enunciado: q.enunciado,
          responderam: q.responderam,
          acertaram: q.acertaram,
          emBranco: q.emBranco,
          segundos: q.segundos,
          alternativas: q.alternativas,
          erro: q.erro,
          explicacao: q.explicacao,
        })) ?? null,
    })),
  };
}

/** "na terça, das 12h às 14h". */
export function textoDoPico(dia: number, bloco: number): string {
  const [de, ate] = BLOCOS_DO_DIA[bloco].split('–');
  return `${dia >= 5 ? 'no' : 'na'} ${DIAS_DA_SEMANA[dia].toLocaleLowerCase('pt-BR')}, das ${de} às ${ate}`;
}

/** "conteudo-conversas-dificeis-2026-12-08.pdf". */
function nomeDoArquivo(r: RelatorioDoConteudo, extensao: string): string {
  const base = r.conteudo.nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `conteudo-${base || 'do-portal'}-${r.hoje}.${extensao}`;
}

export const nomeDoPdfDoConteudo = (r: RelatorioDoConteudo) => nomeDoArquivo(r, 'pdf');
export const nomeDaPlanilhaDoConteudo = (r: RelatorioDoConteudo) => nomeDoArquivo(r, 'xlsx');

/** O relatório do conteúdo para imprimir ou virar PDF. */
export function impressoDoConteudo(r: RelatorioDoConteudo): Impresso {
  return {
    componente: ConteudoImpresso,
    entradas: { relatorio: r },
    css: cssDaBase + cssDasAvaliacoes + cssDoConteudo,
    titulo: `Conteúdo - ${r.conteudo.nome} - ${r.hoje}`,
    rodape: `${r.conteudo.nome} na equipe · ${r.empresa}`,
    arquivo: nomeDoPdfDoConteudo(r),
  };
}
