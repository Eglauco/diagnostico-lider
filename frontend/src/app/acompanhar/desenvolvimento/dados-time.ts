import { aulasDe, disponivel, titulo as tituloPorId, Titulo, TITULOS } from '../../portal/catalogo';
import { primeiroNome } from '../rh-api';
import { aulaEm, entre, EvolucaoDoLider, numeroDe, soma, sorteio } from './dados-exemplo';
import {
  BLOCOS_DO_DIA,
  COMPETENCIAS,
  Competencia,
  DIAS_DA_SEMANA,
  Desafio,
  EstadoNaObrigatoria,
  ExtrasDoLider,
  MENTORIAS,
  Mentoria,
  MINIMO_DE_RESPOSTAS,
  NIVEIS_DO_PORTAL,
  nivelDosPontos,
  ObrigatoriaAtiva,
  PERGUNTAS_DA_PESQUISA,
  PESO_DOS_BLOCOS,
  PESO_DOS_DIAS,
  Pdi,
  pontosNoPeriodo,
  trabalha,
} from './dados-lider';
import { ObrigatoriaSalva } from './escolhas-rh';

/**
 * Os números do time em cada seção da aba Desenvolvimento, somados a partir de cada líder (assim o
 * time e o painel de cada um sempre batem). Também as datas: tudo de exemplo gira em volta de hoje.
 */

export interface LiderCompleto {
  e: EvolucaoDoLider;
  x: ExtrasDoLider;
}

const comConta = (l: LiderCompleto) => l.e.contaHa !== null;
const media = (valores: number[]) => (valores.length ? soma(valores) / valores.length : null);
const umaCasa = (v: number) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------- datas

const DIA = 86_400_000;

function hojeZero(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const dois = (n: number) => String(n).padStart(2, '0');

/** AAAA-MM-DD daqui a tantos dias (negativo: atrás). */
export function isoEm(dias: number): string {
  const d = new Date(hojeZero() + dias * DIA);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

export const diasAte = (iso: string) => Math.round((new Date(`${iso}T00:00:00`).getTime() - hojeZero()) / DIA);

/** "18 de dezembro" ou, com o dia da semana, "quinta, 4 de dezembro". */
export function dataPorExtenso(dias: number, comDiaDaSemana = false): string {
  const d = new Date(hojeZero() + dias * DIA);
  const data = d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
  if (!comDiaDaSemana) return data;
  return `${d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')}, ${data}`;
}

/** "hoje", "amanhã", "em 3 dias", "em 2 semanas". */
export function emQuanto(dias: number): string {
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'amanhã';
  if (dias < 14) return `em ${dias} dias`;
  return `em ${Math.round(dias / 7)} semanas`;
}

// ---------------------------------------------------------------- trilhas obrigatórias e meta do mês

/** As obrigatórias de exemplo enquanto o gestor não mexe: uma no meio do prazo, outra começando. */
export function obrigatoriasDeExemplo(): ObrigatoriaSalva[] {
  return [
    { tituloId: 'feedback-que-move', desde: isoEm(-38), prazo: isoEm(17), cargo: null },
    { tituloId: 'conversas-dificeis', desde: isoEm(-9), prazo: isoEm(52), cargo: null },
  ];
}

export function obrigatoriasAtivas(salvas: ObrigatoriaSalva[] | undefined): ObrigatoriaAtiva[] {
  return (salvas ?? obrigatoriasDeExemplo()).flatMap((s) => {
    const titulo = tituloPorId(s.tituloId);
    return titulo ? [{ titulo, desdeHa: Math.max(0, -diasAte(s.desde)), prazoEm: diasAte(s.prazo), cargo: s.cargo, exemplo: !salvas }] : [];
  });
}

export const ESTADOS_NA_OBRIGATORIA: Record<EstadoNaObrigatoria, { rotulo: string; cor: string; texto: string }> = {
  atrasado: { rotulo: 'Atrasados', cor: 'var(--color-travada)', texto: '#A52B40' },
  'nao-comecou': { rotulo: 'Não começaram', cor: 'var(--color-abeto-3)', texto: 'var(--color-abeto-2)' },
  'em-dia': { rotulo: 'Em dia', cor: 'var(--color-abeto-2)', texto: 'var(--color-abeto)' },
  concluida: { rotulo: 'Concluíram', cor: 'var(--color-ascensao)', texto: '#17714A' },
};
export const ORDEM_NA_OBRIGATORIA: EstadoNaObrigatoria[] = ['atrasado', 'nao-comecou', 'em-dia', 'concluida'];

export interface ObrigatoriaDoTime {
  o: ObrigatoriaAtiva;
  lideres: { e: EvolucaoDoLider; estado: EstadoNaObrigatoria; progresso: number }[];
  contagem: Record<EstadoNaObrigatoria, number>;
}

export function obrigatoriasDoTime(linhas: LiderCompleto[], ativas: ObrigatoriaAtiva[]): ObrigatoriaDoTime[] {
  return ativas.map((o) => {
    const lideres = linhas
      .flatMap((l) => {
        const s = l.x.obrigatorias.find((ob) => ob.obrigatoria.titulo.id === o.titulo.id);
        return s ? [{ e: l.e, estado: s.estado, progresso: s.progresso }] : [];
      })
      .sort((a, b) => ORDEM_NA_OBRIGATORIA.indexOf(a.estado) - ORDEM_NA_OBRIGATORIA.indexOf(b.estado) || a.progresso - b.progresso);
    const contagem = { atrasado: 0, 'nao-comecou': 0, 'em-dia': 0, concluida: 0 };
    for (const l of lideres) contagem[l.estado]++;
    return { o, lideres, contagem };
  });
}

export function metaDoMes(linhas: LiderCompleto[], metaMinutos: number) {
  const comAcesso = linhas.filter(comConta);
  return {
    total: comAcesso.length,
    bateram: comAcesso.filter((l) => l.e.minutosMes >= metaMinutos).length,
    abaixo: comAcesso.filter((l) => l.e.minutosMes < metaMinutos).sort((a, b) => a.e.minutosMes - b.e.minutosMes),
  };
}

// ---------------------------------------------------------------- PDI, competências e 1:1

const ORDEM_DO_PDI = { atrasado: 0, atencao: 1, sem: 2, 'em-dia': 3 };

export function pdiDoTime(linhas: LiderCompleto[]) {
  const pdis = linhas.map((l) => l.x.pdi).filter((p): p is Pdi => p !== null);
  return {
    com: pdis.length,
    total: linhas.length,
    acoes: soma(pdis.map((p) => p.total)),
    feitas: soma(pdis.map((p) => p.feitas)),
    atrasadas: soma(pdis.map((p) => p.atrasadas)),
    checkinsNaSemana: pdis.filter((p) => p.proximoCheckinEm >= 0 && p.proximoCheckinEm <= 6).length,
    checkinsAtrasados: pdis.filter((p) => p.proximoCheckinEm < 0).length,
    linhas: [...linhas].sort(
      (a, b) =>
        ORDEM_DO_PDI[a.x.pdi?.estado ?? 'sem'] - ORDEM_DO_PDI[b.x.pdi?.estado ?? 'sem'] ||
        (a.x.pdi?.proximoCheckinEm ?? 99) - (b.x.pdi?.proximoCheckinEm ?? 99) ||
        a.e.lider.nome.localeCompare(b.e.lider.nome, 'pt-BR'),
    ),
  };
}

const TRILHAS_DISPONIVEIS = TITULOS.filter((t) => t.tipo === 'trilha' && disponivel(t)).sort((a, b) => b.popularidade - a.popularidade);
const TITULOS_DISPONIVEIS = TITULOS.filter(disponivel).sort((a, b) => b.popularidade - a.popularidade);

export interface CompetenciaDoTime {
  c: Competencia;
  media: number | null;
  esperado: number;
  avaliados: number;
  abaixo: EvolucaoDoLider[];
  /** O que fecha a lacuna: trilhas primeiro, depois palestras. */
  titulos: Titulo[];
}

export function competenciasDoTime(linhas: LiderCompleto[]): CompetenciaDoTime[] {
  return COMPETENCIAS.map((c) => {
    const avaliados = linhas.flatMap((l) => {
      const k = l.x.competencias.find((x) => x.id === c.id);
      return k && k.nivel !== null ? [{ e: l.e, nivel: k.nivel, esperado: k.esperado }] : [];
    });
    return {
      c,
      media: media(avaliados.map((a) => a.nivel)),
      esperado: media(linhas.map((l) => l.x.competencias[0]?.esperado ?? 3)) ?? 3,
      avaliados: avaliados.length,
      abaixo: avaliados.filter((a) => a.nivel < a.esperado).map((a) => a.e),
      titulos: [...TRILHAS_DISPONIVEIS, ...TITULOS_DISPONIVEIS.filter((t) => t.tipo === 'palestra')].filter((t) => trabalha(t, c)).slice(0, 4),
    };
  });
}

/** As lacunas do time, da maior para a menor (só as competências com quem está abaixo do esperado). */
export const maioresLacunas = (lista: CompetenciaDoTime[]) =>
  lista.filter((c) => c.abaixo.length && c.media !== null).sort((a, b) => b.abaixo.length - a.abaixo.length || a.media! - b.media!);

// ---------------------------------------------------------------- gamificação, ranking e mentorias

export interface LinhaDoRanking {
  e: EvolucaoDoLider;
  x: ExtrasDoLider;
  pontos: number;
  posicao: number;
  /** Posições ganhas (positivo) ou perdidas no período; null: sem período anterior para comparar. */
  movimento: number | null;
}

export function ranking(linhas: LiderCompleto[], semanas: number): LinhaDoRanking[] {
  const lista = linhas.filter(comConta).map((l) => ({
    ...l,
    pontos: pontosNoPeriodo(l.e, l.x, semanas),
    antes: semanas < 12 ? pontosNoPeriodo(l.e, l.x, semanas, semanas) : null,
  }));
  const porNome = (a: { e: EvolucaoDoLider }, b: { e: EvolucaoDoLider }) => a.e.lider.nome.localeCompare(b.e.lider.nome, 'pt-BR');
  const antes = new Map([...lista].sort((a, b) => (b.antes ?? 0) - (a.antes ?? 0) || porNome(a, b)).map((l, i) => [l.e.lider.id, i + 1]));
  return lista
    .sort((a, b) => b.pontos - a.pontos || porNome(a, b))
    .map((l, i) => ({ e: l.e, x: l.x, pontos: l.pontos, posicao: i + 1, movimento: l.antes === null ? null : (antes.get(l.e.lider.id) ?? i + 1) - (i + 1) }));
}

export function niveisDoTime(linhas: LiderCompleto[]) {
  const comAcesso = linhas.filter(comConta);
  return NIVEIS_DO_PORTAL.map((n) => ({ ...n, quantos: comAcesso.filter((l) => nivelDosPontos(l.x.pontos).atual.numero === n.numero).length }));
}

export function medalhasRecentes(linhas: LiderCompleto[], dias: number) {
  return linhas
    .flatMap((l) => l.x.medalhas.filter((m) => m.ha < dias).map((m) => ({ e: l.e, id: m.id, ha: m.ha })))
    .sort((a, b) => a.ha - b.ha || a.e.lider.nome.localeCompare(b.e.lider.nome, 'pt-BR'));
}

export interface MentoriaDoTime {
  m: Mentoria;
  inscritos: EvolucaoDoLider[];
  presentes: EvolucaoDoLider[];
  gravacao: EvolucaoDoLider[];
  /** Quem tem acesso, não se inscreveu e anda ativo: os que vale convidar. */
  convidaveis: EvolucaoDoLider[];
}

export function agendaDoTime(linhas: LiderCompleto[]): MentoriaDoTime[] {
  return MENTORIAS.map((m) => {
    const de = (campo: 'inscrito' | 'presente' | 'gravacao') => linhas.filter((l) => l.x.mentorias.find((x) => x.id === m.id)?.[campo]).map((l) => l.e);
    const inscritos = de('inscrito');
    return {
      m,
      inscritos,
      presentes: de('presente'),
      gravacao: de('gravacao'),
      convidaveis: linhas.filter((l) => comConta(l) && l.e.situacao !== 'PAROU' && !inscritos.includes(l.e)).map((l) => l.e),
    };
  });
}

// ---------------------------------------------------------------- lembretes automáticos

export type IdRegra = 'parou' | 'prazo' | 'concluiu' | 'sem-acesso' | 'mentoria';

export interface Regra {
  id: IdRegra;
  titulo: string;
  quando: string;
  canal: string;
  padrao: boolean;
  /** A mensagem que sai (com o nome e a trilha de cada um). */
  exemplo: string;
}

export const REGRAS: Regra[] = [
  {
    id: 'parou',
    titulo: 'Lembrar quem parou',
    quando: 'Depois de 14 dias sem entrar no portal',
    canal: 'E-mail',
    padrao: true,
    exemplo: 'Olá, Ana! A trilha "Feedback que move" está em 40%. Que tal 15 minutos esta semana para a próxima aula?',
  },
  {
    id: 'prazo',
    titulo: 'Avisar do prazo',
    quando: '3 dias antes do prazo de uma trilha obrigatória, para quem não concluiu',
    canal: 'E-mail',
    padrao: true,
    exemplo: 'Olá, Ana! O prazo de "Feedback que move" é sexta. Você está em 60%: faltam 3 aulas.',
  },
  {
    id: 'concluiu',
    titulo: 'Parabenizar quem concluiu',
    quando: 'Quando um líder conclui uma trilha (sai em seu nome)',
    canal: 'E-mail',
    padrao: true,
    exemplo: 'Parabéns, Ana! Você concluiu "Feedback que move". Conte comigo para colocar em prática.',
  },
  {
    id: 'sem-acesso',
    titulo: 'Convidar quem não entrou',
    quando: '7 dias depois do diagnóstico, para quem não criou o acesso',
    canal: 'E-mail',
    padrao: false,
    exemplo: 'Olá, Ana! O seu acesso ao Portal do Líder está liberado. Crie a sua senha em um minuto.',
  },
  {
    id: 'mentoria',
    titulo: 'Lembrar da mentoria ao vivo',
    quando: 'Na véspera de cada mentoria, para os inscritos',
    canal: 'E-mail e WhatsApp',
    padrao: true,
    exemplo: 'Amanhã, às 19h: "Como sair do platô em 2027", ao vivo com a Alê Prates. O link chega 10 minutos antes.',
  },
];

export interface SituacaoDaRegra {
  disparos: { quem: string; ha: number; detalhe: string }[];
  resultado: string | null;
  proximo: string | null;
}

export function situacaoDasRegras(linhas: LiderCompleto[], obrigatorias: ObrigatoriaDoTime[], agenda: MentoriaDoTime[]): Record<IdRegra, SituacaoDaRegra> {
  const pararam = linhas.filter((l) => l.e.situacao === 'PAROU' && (l.e.ultimoAcessoHa ?? 0) >= 14 && (l.e.ultimoAcessoHa ?? 0) <= 44);
  // Quem ficou 2 semanas sem entrar no mês passado e voltou: o lembrete funcionou.
  const voltaram = linhas.filter((l) => l.e.situacao !== 'PAROU' && l.e.semanas.slice(6, 10).some((m, i, s) => m === 0 && s[i + 1] === 0) && l.e.semanas[11] > 0);
  const concluiram = linhas.flatMap((l) => l.e.trilhas.filter((t) => t.concluidaHa !== null && t.concluidaHa <= 30).map((t) => ({ l, t })));
  const proximaObrigatoria = obrigatorias.filter((o) => o.o.prazoEm > 3).sort((a, b) => a.o.prazoEm - b.o.prazoEm)[0];
  const proximaMentoria = agenda.filter((a) => a.m.emDias > 1).sort((a, b) => a.m.emDias - b.m.emDias)[0];
  const ultimaMentoria = agenda.filter((a) => a.m.emDias < 0).sort((a, b) => b.m.emDias - a.m.emDias);
  const semAcesso = linhas.filter((l) => !comConta(l));
  return {
    parou: {
      disparos: pararam
        .map((l) => {
          const t = l.e.trilhas.filter((x) => x.concluidaHa === null).sort((a, b) => a.ultimaHa - b.ultimaHa)[0];
          return { quem: l.e.lider.nome, ha: (l.e.ultimoAcessoHa ?? 14) - 14, detalhe: t ? `Lembrete de ${t.titulo.nome}` : 'Lembrete para voltar ao portal' };
        })
        .sort((a, b) => a.ha - b.ha),
      resultado: voltaram.length
        ? `${voltaram.length === 1 ? '1 líder voltou' : voltaram.length + ' líderes voltaram'} ao portal depois do lembrete`
        : pararam.length
          ? 'Ninguém voltou só com o lembrete: vale uma mensagem sua'
          : null,
      proximo: null,
    },
    prazo: {
      disparos: obrigatorias
        .filter((o) => o.o.prazoEm <= 3 && o.o.prazoEm > -30)
        .map((o) => ({ quem: `${o.contagem.atrasado + o.contagem['em-dia'] + o.contagem['nao-comecou']} líderes`, ha: 3 - o.o.prazoEm, detalhe: o.o.titulo.nome })),
      resultado: null,
      proximo: proximaObrigatoria
        ? `${emQuanto(proximaObrigatoria.o.prazoEm - 3).replace(/^./, (c) => c.toUpperCase())}, para os ${
            proximaObrigatoria.lideres.filter((l) => l.estado !== 'concluida').length
          } que ainda não concluíram ${proximaObrigatoria.o.titulo.nome}`
        : null,
    },
    concluiu: {
      disparos: concluiram
        .map(({ l, t }) => ({ quem: l.e.lider.nome, ha: t.concluidaHa ?? 0, detalhe: `Parabéns por ${t.titulo.nome}` }))
        .sort((a, b) => a.ha - b.ha),
      resultado: concluiram.length ? `${concluiram.length === 1 ? '1 parabéns enviado' : concluiram.length + ' parabéns enviados'} em seu nome` : null,
      proximo: null,
    },
    'sem-acesso': {
      disparos: [],
      resultado: null,
      proximo: semAcesso.length ? `Se ligar, sai agora para ${semAcesso.length === 1 ? '1 líder' : semAcesso.length + ' líderes'} sem acesso` : null,
    },
    mentoria: {
      disparos: ultimaMentoria.map((a) => ({ quem: `${a.inscritos.length} inscritos`, ha: -a.m.emDias + 1, detalhe: a.m.titulo })),
      resultado: null,
      proximo: proximaMentoria ? `${dataPorExtenso(proximaMentoria.m.emDias - 1, true)}, para os ${proximaMentoria.inscritos.length} inscritos` : null,
    },
  };
}

// ---------------------------------------------------------------- impacto: avaliações, desafios, pesquisa

export function avaliacoesDoTime(linhas: LiderCompleto[]) {
  const todas = linhas.flatMap((l) => l.x.avaliacoes.map((a) => ({ e: l.e, ...a })));
  const porTrilha = new Map<string, { titulo: Titulo; notas: number[] }>();
  for (const a of todas) {
    const atual = porTrilha.get(a.titulo.id) ?? { titulo: a.titulo, notas: [] };
    atual.notas.push(a.nota);
    porTrilha.set(a.titulo.id, atual);
  }
  return {
    media: media(todas.map((a) => a.nota)),
    total: todas.length,
    aprovados: todas.filter((a) => a.nota >= 7).length,
    porTrilha: [...porTrilha.values()]
      .map((t) => ({ titulo: t.titulo, media: media(t.notas) ?? 0, quantos: t.notas.length, abaixo: t.notas.filter((n) => n < 7).length }))
      .sort((a, b) => b.quantos - a.quantos || b.media - a.media),
    abaixo: todas.filter((a) => a.nota < 7).sort((a, b) => a.nota - b.nota),
  };
}

export function desafiosDoTime(linhas: LiderCompleto[]) {
  const todos = linhas.flatMap((l) => (l.x.desafio ? [{ e: l.e, d: l.x.desafio }] : []));
  const de = (estado: Desafio['estado']) => todos.filter((t) => t.d.estado === estado);
  return {
    total: todos.length,
    aguardando: de('aguardando').sort((a, b) => (b.d.enviadoHa ?? 0) - (a.d.enviadoHa ?? 0)),
    validados: de('validado').sort((a, b) => (a.d.validadoHa ?? 0) - (b.d.validadoHa ?? 0)),
    ajuste: de('ajuste'),
    semRelato: de('sem-relato'),
  };
}

export function pesquisaDoTime(linhas: LiderCompleto[], empresaId: number) {
  const r = sorteio(empresaId * 53 + 7);
  const respostas = soma(linhas.map((l) => l.x.pesquisa.respostas));
  const ponderada = (valor: (l: LiderCompleto) => number) => (respostas ? soma(linhas.map((l) => valor(l) * l.x.pesquisa.respostas)) / respostas : 0);
  const atual = umaCasa(ponderada((l) => l.x.pesquisa.media));
  const anterior = umaCasa(ponderada((l) => l.x.pesquisa.anterior));
  const historico = [anterior, atual];
  // Os meses antes: a equipe vinha um pouco abaixo (o portal entrou há uns meses).
  while (historico.length < 6) historico.unshift(umaCasa(historico[0] - (0.04 + r() * 0.1)));
  // Quem concluiu trilha de pessoas ou comunicação contra os outros, na pergunta do feedback.
  const fezPessoas = (l: LiderCompleto) => l.e.trilhas.some((t) => t.concluidaHa !== null && t.titulo.temas.some((x) => x === 'Gestão de pessoas' || x === 'Comunicação'));
  const com = linhas.filter(fezPessoas);
  const sem = linhas.filter((l) => !fezPessoas(l));
  return {
    media: atual,
    anterior,
    historico,
    respostas,
    convidados: soma(linhas.map((l) => l.x.pesquisa.tamanho)),
    perguntas: PERGUNTAS_DA_PESQUISA.map((texto, i) => {
      const agora = umaCasa(ponderada((l) => l.x.pesquisa.perguntas[i]));
      return { texto, media: agora, anterior: umaCasa(agora - (atual - anterior) * (0.5 + r())) };
    }),
    porLider: linhas
      .map((l) => ({ e: l.e, p: l.x.pesquisa, visivel: l.x.pesquisa.respostas >= MINIMO_DE_RESPOSTAS }))
      .sort((a, b) => Number(b.visivel) - Number(a.visivel) || b.p.media - b.p.anterior - (a.p.media - a.p.anterior)),
    feedback: {
      com: com.length ? umaCasa(media(com.map((l) => l.x.pesquisa.perguntas[0]))!) : null,
      sem: sem.length ? umaCasa(media(sem.map((l) => l.x.pesquisa.perguntas[0]))!) : null,
      quantos: com.length,
    },
  };
}

export interface LinhaDoBenchmark {
  rotulo: string;
  seu: number;
  media: number;
  top: number;
  formatar: (v: number) => string;
}

const decimal = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function impactoDoTime(linhas: LiderCompleto[], empresaId: number) {
  const ativo = (l: LiderCompleto) => l.e.situacao === 'ACELERANDO' || l.e.situacao === 'EM_RITMO';
  const grupo = (lista: LiderCompleto[]) => {
    const pessoas = soma(lista.map((l) => l.x.pesquisa.tamanho));
    const saidas = soma(
      lista.map((l) => {
        const r = sorteio(empresaId * 7919 + l.e.lider.id * 104_729 + 131);
        return Math.round(l.x.pesquisa.tamanho * (ativo(l) ? 0.05 : 0.13) * (0.4 + r() * 1.2));
      }),
    );
    const respostas = soma(lista.map((l) => l.x.pesquisa.respostas));
    return {
      lideres: lista.length,
      pessoas,
      saidas,
      taxa: pessoas ? saidas / pessoas : 0,
      pesquisa: respostas ? umaCasa(soma(lista.map((l) => l.x.pesquisa.media * l.x.pesquisa.respostas)) / respostas) : null,
    };
  };
  const comAcesso = linhas.filter(comConta);
  const avaliacoes = avaliacoesDoTime(linhas);
  const pesquisa = pesquisaDoTime(linhas, empresaId);
  const base = Math.max(1, comAcesso.length);
  const benchmark: LinhaDoBenchmark[] = [
    {
      rotulo: 'Líderes ativos na semana',
      seu: comAcesso.filter((l) => l.e.semanas[11] > 0).length / base,
      media: 0.38,
      top: 0.61,
      formatar: (v) => `${Math.round(v * 100)}%`,
    },
    { rotulo: 'Horas por líder no mês', seu: soma(comAcesso.map((l) => l.e.minutosMes)) / base / 60, media: 1.6, top: 3.2, formatar: (v) => `${decimal(v)} h` },
    {
      rotulo: 'Trilhas concluídas por líder',
      seu: soma(comAcesso.map((l) => l.e.trilhas.filter((t) => t.concluidaHa !== null).length)) / base,
      media: 0.8,
      top: 1.9,
      formatar: decimal,
    },
    { rotulo: 'Nota média nas avaliações', seu: avaliacoes.media ?? 0, media: 7.6, top: 8.5, formatar: decimal },
    { rotulo: 'Pesquisa com a equipe (1 a 5)', seu: pesquisa.media, media: 3.7, top: 4.2, formatar: decimal },
  ];
  return { ativos: grupo(linhas.filter(ativo)), outros: grupo(linhas.filter((l) => !ativo(l))), benchmark };
}

// ---------------------------------------------------------------- conteúdos: onde param e horários

export interface TrilhaNoTime {
  titulo: Titulo;
  comecaram: number;
  concluiram: number;
  parados: number;
  /** A aula em que mais gente parou (há 14 dias ou mais). */
  ondeParam: { rotulo: string; aula: string; quantos: number } | null;
  /** Quantos chegaram a cada aula. */
  porAula: number[];
  aulas: string[];
  maiorQueda: number | null;
  nota: number;
  avaliacoes: number;
}

export function ondeParam(linhas: LiderCompleto[]): TrilhaNoTime[] {
  const porTitulo = new Map<string, { titulo: Titulo; progressos: { p: number; ultimaHa: number; concluida: boolean }[] }>();
  for (const l of linhas) {
    for (const t of l.e.trilhas) {
      const atual = porTitulo.get(t.titulo.id) ?? { titulo: t.titulo, progressos: [] };
      atual.progressos.push({ p: t.progresso, ultimaHa: t.ultimaHa, concluida: t.concluidaHa !== null });
      porTitulo.set(t.titulo.id, atual);
    }
  }
  return [...porTitulo.values()]
    .map(({ titulo, progressos }) => {
      const aulas = aulasDe(titulo);
      const n = Math.max(1, aulas.length);
      const alcance = progressos.map((x) => (x.concluida ? n : Math.min(n, Math.floor(x.p * n) + 1)));
      const porAula = Array.from({ length: n }, (_, i) => alcance.filter((a) => a >= i + 1).length);
      let maiorQueda: number | null = null;
      for (let i = 1; i < n; i++) if (porAula[i - 1] - porAula[i] > 0 && (maiorQueda === null || porAula[i - 1] - porAula[i] > porAula[maiorQueda - 1] - porAula[maiorQueda])) maiorQueda = i;
      const parados = progressos.filter((x) => !x.concluida && x.ultimaHa >= 14);
      const contagem = new Map<string, number>();
      for (const x of parados) {
        const rotulo = aulaEm(titulo, x.p) ?? '';
        contagem.set(rotulo, (contagem.get(rotulo) ?? 0) + 1);
      }
      const [rotulo, quantos] = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
      const indice = parados.length ? Math.min(n - 1, Math.floor((parados.find((x) => aulaEm(titulo, x.p) === rotulo)?.p ?? 0) * n)) : 0;
      const r = sorteio(numeroDe(titulo.id));
      const concluiram = progressos.filter((x) => x.concluida).length;
      return {
        titulo,
        comecaram: progressos.length,
        concluiram,
        parados: parados.length,
        ondeParam: quantos ? { rotulo, aula: aulas[indice]?.nome ?? '', quantos } : null,
        porAula,
        aulas: aulas.map((a) => a.nome),
        maiorQueda,
        nota: umaCasa(4.2 + r() * 0.7),
        avaliacoes: concluiram + Math.floor((progressos.length - concluiram) / 2),
      };
    })
    .sort((a, b) => b.comecaram - a.comecaram || b.concluiram - a.concluiram);
}

export function horariosDoTime(linhas: LiderCompleto[], semanas: number, empresaId: number) {
  const r = sorteio(empresaId * 97 + semanas);
  const minutos = soma(linhas.map((l) => soma(l.e.semanas.slice(12 - semanas))));
  const pesos = DIAS_DA_SEMANA.map((_, d) =>
    BLOCOS_DO_DIA.map((__, b) => PESO_DOS_DIAS[d] * PESO_DOS_BLOCOS[b] * (0.75 + r() * 0.5) + 0.5 * linhas.filter((l) => l.x.horario?.dia === d && l.x.horario.bloco === b).length),
  );
  const total = soma(pesos.flat()) || 1;
  const celulas = pesos.map((linha) => linha.map((p) => Math.round((p / total) * minutos)));
  let pico = { dia: 0, bloco: 0 };
  celulas.forEach((linha, d) => linha.forEach((v, b) => v > celulas[pico.dia][pico.bloco] && (pico = { dia: d, bloco: b })));
  const comHorario = linhas.filter((l) => l.x.horario);
  const pesoCelular = soma(comHorario.map((l) => (l.x.horario?.celular ?? 0) * l.e.minutosTotal));
  const pesoTotal = soma(comHorario.map((l) => l.e.minutosTotal)) || 1;
  const celular = pesoCelular / pesoTotal;
  return {
    celulas,
    maximo: Math.max(1, ...celulas.flat()),
    minutos,
    pico,
    celular,
    computador: 1 - celular,
    sessao: entre(r, 9, 16),
  };
}

// ---------------------------------------------------------------- o 1:1

export function pautaDoUmAUm(l: LiderCompleto): { titulo: string; itens: string[] }[] {
  const { e, x } = l;
  const nome = primeiroNome(e.lider.nome);
  const blocos: { titulo: string; itens: string[] }[] = [];

  const estudou: string[] = [];
  if (e.contaHa === null) estudou.push(`${nome} ainda não criou o acesso ao Portal do Líder.`);
  else {
    estudou.push(`${e.diasAtivos} ${e.diasAtivos === 1 ? 'dia' : 'dias'} no portal nos últimos 30 dias.`);
    for (const t of e.trilhas.filter((t) => t.concluidaHa !== null && t.concluidaHa <= 30)) estudou.push(`Concluiu ${t.titulo.nome}.`);
    for (const t of e.trilhas.filter((t) => t.concluidaHa === null && t.ultimaHa < 14)) estudou.push(`${t.titulo.nome}: ${Math.round(t.progresso * 100)}%, em ${t.aula}.`);
  }
  blocos.push({ titulo: 'O que estudou', itens: estudou });

  const travou: string[] = [];
  for (const t of e.trilhas.filter((t) => t.concluidaHa === null && t.ultimaHa >= 14)) travou.push(`${t.titulo.nome} parada há ${t.ultimaHa} dias, em ${t.aula}.`);
  for (const a of x.avaliacoes.filter((a) => a.nota < 7)) travou.push(`Nota ${a.nota.toLocaleString('pt-BR')} na avaliação de ${a.titulo.nome}.`);
  for (const o of x.obrigatorias.filter((o) => o.estado === 'atrasado')) travou.push(`Atrasado na obrigatória ${o.obrigatoria.titulo.nome} (${Math.round(o.progresso * 100)}%).`);
  if (travou.length) blocos.push({ titulo: 'Onde travou', itens: travou });

  if (x.pdi) {
    const acoes = x.pdi.metas.flatMap((m) => m.acoes);
    const pdi = [`Objetivo: ${x.pdi.objetivo} (${x.pdi.feitas} de ${x.pdi.total} ações feitas).`];
    for (const a of acoes.filter((a) => !a.feita && a.prazoEm < 0)) pdi.push(`Atrasada: ${a.texto}.`);
    const proxima = acoes.filter((a) => !a.feita && a.prazoEm >= 0).sort((a, b) => a.prazoEm - b.prazoEm)[0];
    if (proxima) pdi.push(`Próxima: ${proxima.texto} (${dataPorExtenso(proxima.prazoEm)}).`);
    blocos.push({ titulo: 'PDI', itens: pdi });
  }

  if (x.desafio && x.desafio.estado !== 'validado') {
    blocos.push({
      titulo: 'Desafio prático',
      itens: [x.desafio.estado === 'aguardando' ? `Mandou o relato de "${x.desafio.missao}" e espera a sua validação.` : `Ainda não fez o desafio de ${x.desafio.titulo.nome}.`],
    });
  }

  const perguntas: string[] = [];
  if (e.situacao === 'PAROU' || e.situacao === 'DESACELEROU') perguntas.push('O que mudou na sua rotina nas últimas semanas?', 'Que horário da semana daria para retomar, nem que seja 15 minutos?');
  else perguntas.push('O que você já aplicou com o time do que estudou?', 'O que ficou difícil de colocar em prática?');
  if (x.pdi?.atrasadas) perguntas.push('A ação atrasada do PDI ainda faz sentido ou é melhor trocar?');
  if (x.desafio?.estado === 'aguardando') perguntas.push('Como o time reagiu no desafio prático?');
  perguntas.push('Como eu posso ajudar até a próxima conversa?');
  blocos.push({ titulo: 'Perguntas para a conversa', itens: perguntas });
  return blocos;
}

export function textoDaPauta(nome: string, blocos: { titulo: string; itens: string[] }[]): string {
  return [`Pauta do 1:1 com ${nome}`, ...blocos.map((b) => `\n${b.titulo}\n${b.itens.map((i) => `• ${i}`).join('\n')}`)].join('\n');
}
