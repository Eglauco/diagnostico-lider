import { numero } from '../../compartilhado/formatos';
import { Categoria, Titulo } from '../../portal/catalogo';
import { entre, EvolucaoDoLider, SituacaoNoPortal, soma, sorteio } from './dados-exemplo';
import { CheckInSalvo, EscolhasDaEmpresa, Humor } from './escolhas-rh';

/**
 * O resto do desenvolvimento de exemplo de cada líder: competências medidas nas avaliações dos
 * conteúdos, avaliações, desafio prático, PDI, pesquisa com a equipe, horário de estudo, mentorias ao
 * vivo, conteúdos obrigatórios, pontos, medalhas e o risco de parar. Fixo por líder (cada parte com o
 * seu sorteio) e coerente com o uso do portal: quem acelera tira notas melhores e faz mais o PDI.
 * As escolhas do gestor (ações marcadas, check-ins, desafios validados) entram por cima.
 */

// ---------------------------------------------------------------- competências

export type IdCompetencia = 'comunicacao' | 'pessoas' | 'estrategia' | 'influencia' | 'prioridades' | 'carreira';

export interface Competencia {
  id: IdCompetencia;
  nome: string;
  temas: string[];
}

/** As competências de liderança que as avaliações dos conteúdos medem (pelos temas do catálogo). */
export const COMPETENCIAS: Competencia[] = [
  { id: 'comunicacao', nome: 'Comunicação', temas: ['Comunicação'] },
  { id: 'pessoas', nome: 'Gestão de pessoas', temas: ['Gestão de pessoas'] },
  { id: 'estrategia', nome: 'Visão estratégica', temas: ['Estratégia'] },
  { id: 'influencia', nome: 'Influência', temas: ['Influência', 'Visibilidade'] },
  { id: 'prioridades', nome: 'Prioridades', temas: ['Produtividade'] },
  { id: 'carreira', nome: 'Gestão da carreira', temas: ['Carreira', 'Autoconhecimento'] },
];

/** Os níveis de uma competência, de 1 a 5 (o índice é o nível). */
export const NIVEIS_DE_COMPETENCIA = ['', 'Iniciante', 'Em desenvolvimento', 'Proficiente', 'Avançado', 'Referência'];

export const competencia = (id: IdCompetencia): Competencia => COMPETENCIAS.find((c) => c.id === id) ?? COMPETENCIAS[0];
export const trabalha = (t: Titulo, c: Competencia) => t.temas.some((tema) => c.temas.includes(tema));

/** O nível esperado de cada competência pelo cargo (exemplo: a empresa vai poder ajustar). */
export function esperadoDoCargo(cargo: string | null): number {
  const c = (cargo ?? '').toLocaleLowerCase('pt-BR');
  if (/diretor|sênior|senior|head/.test(c)) return 4;
  if (/supervisor/.test(c)) return 2;
  return 3;
}

export interface CompetenciaDoLider {
  id: IdCompetencia;
  /** De 1 a 5; null: ainda sem avaliação dessa competência. */
  nivel: number | null;
  esperado: number;
}

// ---------------------------------------------------------------- pontos, níveis e medalhas

export const NIVEIS_DO_PORTAL = [
  { numero: 1, nome: 'Iniciante', minimo: 0 },
  { numero: 2, nome: 'Aprendiz', minimo: 300 },
  { numero: 3, nome: 'Praticante', minimo: 900 },
  { numero: 4, nome: 'Referência', minimo: 1800 },
  { numero: 5, nome: 'Inspirador', minimo: 3000 },
];

export function nivelDosPontos(pontos: number) {
  let i = 0;
  while (i < NIVEIS_DO_PORTAL.length - 1 && pontos >= NIVEIS_DO_PORTAL[i + 1].minimo) i++;
  const atual = NIVEIS_DO_PORTAL[i];
  const proximo = NIVEIS_DO_PORTAL[i + 1] ?? null;
  return { atual, proximo, parte: proximo ? (pontos - atual.minimo) / (proximo.minimo - atual.minimo) : 1, faltam: proximo ? proximo.minimo - pontos : 0 };
}

/**
 * Como os pontos são contados (o mesmo texto vai para os líderes), do menor para o maior: os de
 * concluir um conteúdo vêm da categoria dele (o painel define quanto vale cada uma).
 */
export function regrasDosPontos(categorias: readonly Categoria[]): { pontos: string; por: string }[] {
  const regras = [
    { pontos: 1, por: 'minuto de aula' },
    { pontos: 50, por: 'presença em mentoria ao vivo' },
    { pontos: 100, por: 'desafio prático validado por você' },
    ...categorias.filter((c) => c.pontos > 0).map((c) => ({ pontos: c.pontos, por: `conteúdo concluído em ${c.plural}` })),
  ];
  return regras.sort((a, b) => a.pontos - b.pontos).map((r) => ({ pontos: numero(r.pontos), por: r.por }));
}

export type IdMedalha =
  | 'primeira-aula'
  | 'primeiro-conteudo'
  | 'tres-conteudos'
  | 'quatro-semanas'
  | 'oito-semanas'
  | 'maratona'
  | 'mao-na-massa'
  | 'ao-vivo'
  | 'nota-maxima'
  | 'meio-plano';

/** As medalhas e o desenho de cada uma (traços de 24 × 24). */
export const MEDALHAS: Record<IdMedalha, { nome: string; criterio: string; desenho: string }> = {
  'primeira-aula': { nome: 'Primeiro passo', criterio: 'Assistiu a primeira aula', desenho: 'M9.5 7.8v8.4l6.8-4.2z' },
  'primeiro-conteudo': { nome: 'Conteúdo concluído', criterio: 'Concluiu o primeiro conteúdo', desenho: 'M7.5 12.4l3 3 6-6.4' },
  'tres-conteudos': { nome: 'Colecionador', criterio: 'Concluiu 3 conteúdos', desenho: 'M5 9l7-3.5L19 9l-7 3.5zM5 12.5l7 3.5 7-3.5M5 16l7 3.5 7-3.5' },
  'quatro-semanas': { nome: 'Um mês de hábito', criterio: '4 semanas seguidas no portal', desenho: 'M12 4.5c.8 3 4.5 4.6 4.5 8.6a4.5 4.5 0 0 1-9 0c0-2.2 1.3-3.2 1.8-5 .7 1 1.3 1.6 2.2 1.8.2-2.3.5-3.6.5-5.4z' },
  'oito-semanas': { nome: 'Dois meses de hábito', criterio: '8 semanas seguidas no portal', desenho: 'M5.5 7h13v11.5h-13zM5.5 10.5h13M9 5v3.5M15 5v3.5M9 14l2 2 4-4' },
  maratona: { nome: 'Maratona', criterio: 'Mais de 2,5 horas numa semana', desenho: 'M12 9v4.2l2.6 1.6M9.5 4.5h5M12 20a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z' },
  'mao-na-massa': { nome: 'Mão na massa', criterio: 'Teve um desafio prático validado', desenho: 'M14.6 6.2a3.8 3.8 0 0 0-4.8 4.8L5 15.8 8.2 19l4.8-4.8a3.8 3.8 0 0 0 4.8-4.8l-2.3 2.3-2.4-.6-.6-2.4z' },
  'ao-vivo': { nome: 'Presença ao vivo', criterio: 'Esteve em 2 mentorias ao vivo', desenho: 'M12 13.6a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM8.6 8.6a4.8 4.8 0 0 0 0 6.8M15.4 8.6a4.8 4.8 0 0 1 0 6.8M6 6a8.5 8.5 0 0 0 0 12M18 6a8.5 8.5 0 0 1 0 12' },
  'nota-maxima': { nome: 'Nota máxima', criterio: 'Tirou 10 numa avaliação', desenho: 'M12 4.8l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 10l5-.7z' },
  'meio-plano': { nome: 'Meio caminho', criterio: 'Fez metade do plano do diagnóstico', desenho: 'M12 4.5a7.5 7.5 0 1 1 0 15zM12 4.5a7.5 7.5 0 0 0 0 15' },
};

export interface EventoDePontos {
  rotulo: string;
  pontos: number;
  ha: number;
}

// ---------------------------------------------------------------- mentorias ao vivo

export interface Mentoria {
  id: string;
  titulo: string;
  mentor: string;
  resumo: string;
  /** Dias até a mentoria (negativo: já aconteceu). */
  emDias: number;
  hora: string;
  minutos: number;
}

/** A agenda de exemplo, sempre em volta de hoje: três próximas e três que já aconteceram (com gravação). */
export const MENTORIAS: Mentoria[] = [
  { id: 'm-plato', titulo: 'Como sair do platô em 2027', mentor: 'Alê Prates', resumo: 'Ao vivo, com perguntas: o que fazer nos primeiros 90 dias do ano para a carreira voltar a subir.', emDias: 3, hora: '19h', minutos: 60 },
  { id: 'm-conversas', titulo: 'Conversas difíceis: casos reais', mentor: 'Rafael Moura', resumo: 'Os líderes trazem as conversas que estão adiando e ensaiam o roteiro ali mesmo.', emDias: 10, hora: '12h30', minutos: 45 },
  { id: 'm-visibilidade', titulo: 'O que mostrar ao seu diretor', mentor: 'Beatriz Nogueira', resumo: 'Como transformar as entregas do time em uma conversa de carreira, sem parecer vaidade.', emDias: 17, hora: '19h', minutos: 60 },
  { id: 'm-feedback', titulo: 'Feedback na prática: tire as suas dúvidas', mentor: 'Rafael Moura', resumo: 'Perguntas e respostas sobre o conteúdo Feedback que move.', emDias: -6, hora: '12h30', minutos: 45 },
  { id: 'm-agenda', titulo: 'A agenda de quem lidera', mentor: 'Diego Tavares', resumo: 'Como abrir duas horas por semana para o estratégico.', emDias: -20, hora: '19h', minutos: 50 },
  { id: 'm-curva', titulo: 'A curva da carreira, ao vivo', mentor: 'Alê Prates', resumo: 'A palestra mais vista do portal, com uma hora de perguntas no fim.', emDias: -34, hora: '19h', minutos: 75 },
];

export const mentoria = (id: string): Mentoria => MENTORIAS.find((m) => m.id === id) ?? MENTORIAS[0];

// ---------------------------------------------------------------- desafios práticos

export type EstadoDoDesafio = 'sem-relato' | 'aguardando' | 'validado' | 'ajuste';

export interface Desafio {
  id: string;
  titulo: Titulo;
  missao: string;
  estado: EstadoDoDesafio;
  relato: string | null;
  enviadoHa: number | null;
  validadoHa: number | null;
  comentario: string | null;
}

/** A missão de cada conteúdo (abre no meio dele) e relatos de exemplo, na voz do líder. */
const MISSOES: Record<string, { missao: string; relatos: string[] }> = {
  'destrave-sua-carreira': {
    missao: 'Marque meia hora com o seu gestor, mostre onde você está na curva e o que quer para os próximos 12 meses.',
    relatos: [
      'Levei o meu ponto na curva para a conversa com a diretora. Ela não sabia que eu queria assumir operações; combinamos um projeto para eu liderar no primeiro trimestre.',
      'A conversa foi corrida, mas falei do que quero. Ainda sem próximo passo combinado: pedi uma segunda conversa em janeiro.',
    ],
  },
  'fora-do-plato': {
    missao: 'Escolha uma entrega do time que ninguém vê e apresente o resultado dela numa reunião com outras áreas.',
    relatos: [
      'Apresentei a redução de 18% no retrabalho para o comitê de qualidade. Duas áreas pediram para copiar o processo.',
      'Mostrei o novo fluxo de atendimento na reunião mensal. Foi rápido, mas o diretor comercial veio perguntar depois.',
    ],
  },
  'visibilidade-sem-vaidade': {
    missao: 'Escreva o resumo do mês do seu time em 5 linhas e mande para o seu gestor e para um par de outra área.',
    relatos: [
      'Mandei o resumo de novembro. Meu gestor encaminhou para a diretoria com um comentário elogiando o time.',
      'Fiz o resumo, mas mandei só para o meu gestor. No próximo mês incluo o par de finanças.',
    ],
  },
  'conversas-dificeis': {
    missao: 'Faça a conversa que você está adiando, com o roteiro do módulo 2, e conte o que mudou.',
    relatos: [
      'Conversei com o analista que vinha atrasando entregas. Descobri um problema de saúde na família; ajustamos a carga por um mês.',
      'Fiz a conversa sobre a postura nas reuniões. Ele ficou na defensiva no começo, mas combinamos um teste de duas semanas.',
    ],
  },
  'lider-que-forma-lideres': {
    missao: 'Escolha alguém do time para conduzir uma das suas reuniões por um mês e acompanhe de perto.',
    relatos: [
      'A Paula assumiu a reunião semanal de indicadores. Ela já conduz sozinha e eu ganhei uma hora por semana.',
      'Passei a daily para o Rodrigo. Ele ainda me chama para decidir; combinamos que ele decide e me conta depois.',
    ],
  },
  'feedback-que-move': {
    missao: 'Dê um feedback com o modelo do conteúdo (situação, comportamento, impacto) e anote a reação.',
    relatos: [
      'Dei um feedback para a Carla sobre as apresentações para clientes. Ela pediu outro depois da próxima e já mudou a abertura.',
      'Usei o modelo com um coordenador que interrompia o time. Ele agradeceu; na reunião seguinte, segurou as interrupções.',
    ],
  },
  'agenda-de-lider': {
    missao: 'Bloqueie duas horas por semana para o estratégico durante um mês e conte o que fez com elas.',
    relatos: [
      'Bloqueei as terças de manhã. Em três semanas terminei o plano de capacidade de 2027, que estava parado desde agosto.',
      'Consegui manter o bloco em duas das quatro semanas. As urgências ainda invadem; vou mudar o bloco para o fim do dia.',
    ],
  },
  'liderar-a-distancia': {
    missao: 'Faça um 1:1 de 20 minutos com cada pessoa do time remoto nesta semana, só para ouvir.',
    relatos: [
      'Fiz os 1:1 com as sete pessoas. Duas estavam pensando em sair por falta de perspectiva; montamos um plano com cada uma.',
      'Conversei com quatro das seis. Percebi que ninguém sabia as prioridades do trimestre; vou mandar um resumo semanal.',
    ],
  },
  'primeiros-90-dias': {
    missao: 'Monte o seu plano de 90 dias e valide as três prioridades com o seu gestor.',
    relatos: [
      'Validei as prioridades com o gerente. Ele trocou uma delas: o foco agora é reduzir o turnover da equipe da noite.',
      'Montei o plano e mandei por e-mail. A conversa ficou para a semana que vem por causa do fechamento.',
    ],
  },
  'influencia-sem-cargo': {
    missao: 'Mapeie quem decide sobre um projeto seu e converse com duas dessas pessoas antes da próxima reunião.',
    relatos: [
      'Conversei antes com o jurídico e com compras. Na reunião, o projeto passou sem as objeções de sempre.',
      'Falei com uma das duas pessoas. A outra não teve agenda; mesmo assim a reunião foi mais tranquila.',
    ],
  },
};

// ---------------------------------------------------------------- PDI

export type TipoDeAcao = 'pratica' | 'troca' | 'conteudo';

/** O 70-20-10: aprender fazendo, com os outros e estudando. */
export const TIPOS_DE_ACAO: Record<TipoDeAcao, string> = { pratica: 'Prática', troca: 'Troca', conteudo: 'Estudo' };

export interface AcaoDoPdi {
  id: string;
  texto: string;
  tipo: TipoDeAcao;
  /** Dias até o prazo (negativo: o prazo passou). */
  prazoEm: number;
  feita: boolean;
  feitaHa: number | null;
  /** A ação de estudo acompanha o conteúdo no portal. */
  conteudo: { titulo: string; progresso: number } | null;
}

export interface MetaDoPdi {
  id: string;
  texto: string;
  competencia: IdCompetencia;
  acoes: AcaoDoPdi[];
}

export interface CheckIn {
  id: string;
  ha: number;
  humor: Humor;
  nota: string;
  /** Registrado aqui pelo gestor (não é de exemplo). */
  seu: boolean;
}

export type EstadoDoPdi = 'em-dia' | 'atencao' | 'atrasado';

export interface Pdi {
  objetivo: string;
  comecouHa: number;
  terminaEm: number;
  metas: MetaDoPdi[];
  checkins: CheckIn[];
  /** Dias até o próximo check-in (negativo: atrasado). */
  proximoCheckinEm: number;
  feitas: number;
  total: number;
  atrasadas: number;
  estado: EstadoDoPdi;
  /** Montado agora, pelo gestor. */
  novo: boolean;
}

type AcaoCrua = [texto: string, tipo: TipoDeAcao, tituloId?: string];

/** Os objetivos de PDI de exemplo (o gestor e o líder escolhem juntos; o modelo é 70-20-10). */
export const OBJETIVOS: { objetivo: string; metas: { texto: string; competencia: IdCompetencia; acoes: AcaoCrua[] }[] }[] = [
  {
    objetivo: 'Dar feedback com mais frequência e clareza',
    metas: [
      {
        texto: 'Um feedback por semana, com o modelo do conteúdo',
        competencia: 'comunicacao',
        acoes: [
          ['Concluir o conteúdo Feedback que move', 'conteudo', 'feedback-que-move'],
          ['Dar 4 feedbacks registrados no mês', 'pratica'],
          ['Pedir ao seu gestor um retorno sobre como você dá feedback', 'troca'],
        ],
      },
      {
        texto: 'Parar de adiar as conversas difíceis',
        competencia: 'pessoas',
        acoes: [
          ['Assistir Conversas difíceis até o módulo 2', 'conteudo', 'conversas-dificeis'],
          ['Fazer a conversa que está adiada há mais tempo', 'pratica'],
        ],
      },
    ],
  },
  {
    objetivo: 'Ganhar visibilidade com a diretoria',
    metas: [
      {
        texto: 'Mostrar as entregas do time todo mês',
        competencia: 'influencia',
        acoes: [
          ['Concluir o conteúdo Visibilidade sem vaidade', 'conteudo', 'visibilidade-sem-vaidade'],
          ['Mandar o resumo do mês do time para a diretoria', 'pratica'],
          ['Pedir a um diretor 30 minutos de mentoria', 'troca'],
        ],
      },
      {
        texto: 'Falar de carreira com o seu gestor',
        competencia: 'carreira',
        acoes: [
          ['Levar o seu ponto na curva para o 1:1', 'pratica'],
          ['Assistir A curva da carreira', 'conteudo'],
        ],
      },
    ],
  },
  {
    objetivo: 'Delegar mais e preparar um sucessor',
    metas: [
      {
        texto: 'Passar duas responsabilidades para o time',
        competencia: 'pessoas',
        acoes: [
          ['Concluir o conteúdo O líder que forma líderes', 'conteudo', 'lider-que-forma-lideres'],
          ['Passar a reunião semanal de indicadores para alguém do time', 'pratica'],
          ['Combinar com o RH um plano de sucessão', 'troca'],
        ],
      },
      {
        texto: 'Abrir 3 horas por semana na agenda',
        competencia: 'prioridades',
        acoes: [
          ['Listar o que só você pode fazer e delegar o resto', 'pratica'],
          ['Assistir A agenda do líder até o módulo 1', 'conteudo', 'agenda-de-lider'],
        ],
      },
    ],
  },
  {
    objetivo: 'Abrir espaço na agenda para o estratégico',
    metas: [
      {
        texto: 'Duas horas por semana sem reunião',
        competencia: 'prioridades',
        acoes: [
          ['Concluir o conteúdo A agenda do líder', 'conteudo', 'agenda-de-lider'],
          ['Bloquear e proteger as terças de manhã por um mês', 'pratica'],
        ],
      },
      {
        texto: 'Um plano para 2027 aprovado',
        competencia: 'estrategia',
        acoes: [
          ['Montar o plano da área para 2027', 'pratica'],
          ['Revisar o plano com um par de outra área', 'troca'],
          ['Assistir Fora do platô até o módulo 2', 'conteudo', 'fora-do-plato'],
        ],
      },
    ],
  },
  {
    objetivo: 'Liderar o time a distância com mais proximidade',
    metas: [
      {
        texto: '1:1 a cada 15 dias com cada pessoa',
        competencia: 'pessoas',
        acoes: [
          ['Concluir o conteúdo Liderar a distância', 'conteudo', 'liderar-a-distancia'],
          ['Fazer a primeira rodada de 1:1 com todo o time', 'pratica'],
        ],
      },
      {
        texto: 'O time sabendo as prioridades',
        competencia: 'comunicacao',
        acoes: [
          ['Mandar as prioridades da semana toda segunda', 'pratica'],
          ['Perguntar ao time o que não está claro', 'troca'],
        ],
      },
    ],
  },
  {
    objetivo: 'Preparar-se para a próxima posição',
    metas: [
      {
        texto: 'Influenciar decisões fora da sua área',
        competencia: 'influencia',
        acoes: [
          ['Concluir o conteúdo Influência sem cargo', 'conteudo', 'influencia-sem-cargo'],
          ['Conduzir um projeto com duas outras áreas', 'pratica'],
        ],
      },
      {
        texto: 'Um plano de carreira combinado',
        competencia: 'carreira',
        acoes: [
          ['Concluir o conteúdo Destrave a sua carreira', 'conteudo', 'destrave-sua-carreira'],
          ['Combinar com o seu gestor o próximo passo e o prazo', 'troca'],
          ['Escolher um mentor fora da sua área', 'troca'],
        ],
      },
    ],
  },
];

const NOTAS_DO_CHECKIN: Record<Humor, string[]> = {
  bem: [
    'Fez a ação combinada e já vê diferença nas reuniões do time.',
    'No ritmo; quer adiantar o prazo da próxima ação.',
    'Trouxe um exemplo real de aplicação com o time.',
  ],
  atencao: [
    'A rotina apertou: combinamos focar em uma ação só até o próximo check-in.',
    'Começou, mas travou na parte prática. Vai pedir ajuda a um par.',
    'Pediu para mudar o prazo de uma ação por causa do fechamento do mês.',
  ],
  travado: [
    'Não avançou: a operação tomou todo o tempo. Vamos rever as metas.',
    'Está desanimado com o PDI; precisa de uma conversa mais longa.',
  ],
};

export const HUMORES: Record<Humor, { rotulo: string; cor: string; fundo: string; texto: string }> = {
  bem: { rotulo: 'No caminho', cor: 'var(--color-ascensao)', fundo: '#E2F2EA', texto: '#17714A' },
  atencao: { rotulo: 'Com dificuldade', cor: 'var(--color-plato)', fundo: '#FBF0DC', texto: '#855300' },
  travado: { rotulo: 'Travado', cor: 'var(--color-travada)', fundo: '#FDEDEF', texto: '#A52B40' },
};

// ---------------------------------------------------------------- pesquisa, horários e obrigatórias

export const PERGUNTAS_DA_PESQUISA = [
  'Recebo feedback que me ajuda a melhorar',
  'Meu líder me ajuda a crescer',
  'Posso discordar sem medo',
  'Sei o que é prioridade no time',
];

/** Só aparece a média de um líder com 3 respostas ou mais (ninguém da equipe fica exposto). */
export const MINIMO_DE_RESPOSTAS = 3;

export interface PesquisaDaEquipe {
  tamanho: number;
  respostas: number;
  media: number;
  anterior: number;
  perguntas: number[];
}

export const DIAS_DA_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const BLOCOS_DO_DIA = ['0h–6h', '6h–9h', '9h–12h', '12h–14h', '14h–18h', '18h–21h', '21h–24h'];
export const PESO_DOS_DIAS = [1.1, 1.3, 1.2, 1.25, 0.8, 0.35, 0.55];
export const PESO_DOS_BLOCOS = [0.05, 0.9, 0.4, 1.3, 0.45, 0.8, 1];

export type EstadoNaObrigatoria = 'concluida' | 'em-dia' | 'atrasado' | 'nao-comecou';

export interface ObrigatoriaAtiva {
  titulo: Titulo;
  desdeHa: number;
  /** Dias até o prazo (negativo: venceu). */
  prazoEm: number;
  cargo: string | null;
  /** De exemplo (o gestor ainda não mexeu nas obrigatórias). */
  exemplo: boolean;
}

export interface ObrigatoriaDoLider {
  obrigatoria: ObrigatoriaAtiva;
  estado: EstadoNaObrigatoria;
  progresso: number;
}

export const valeParaOLider = (o: ObrigatoriaAtiva, e: EvolucaoDoLider) => !o.cargo || o.cargo === e.lider.cargo;

// ---------------------------------------------------------------- risco de parar

export type NivelDeRisco = 'alto' | 'medio' | 'baixo';

export interface Risco {
  nivel: NivelDeRisco;
  valor: number;
  motivos: string[];
}

export const RISCOS: Record<NivelDeRisco, { rotulo: string; cor: string; fundo: string; texto: string }> = {
  alto: { rotulo: 'Risco alto', cor: 'var(--color-travada)', fundo: '#FDEDEF', texto: '#A52B40' },
  medio: { rotulo: 'Risco médio', cor: 'var(--color-plato)', fundo: '#FBF0DC', texto: '#855300' },
  baixo: { rotulo: 'Risco baixo', cor: 'var(--color-ascensao)', fundo: '#E2F2EA', texto: '#17714A' },
};

// ---------------------------------------------------------------- tudo junto

export interface ExtrasDoLider {
  eventos: EventoDePontos[];
  pontos: number;
  medalhas: { id: IdMedalha; ha: number }[];
  competencias: CompetenciaDoLider[];
  avaliacoes: { titulo: Titulo; nota: number; ha: number; final: boolean }[];
  desafio: Desafio | null;
  pdi: Pdi | null;
  pesquisa: PesquisaDaEquipe;
  horario: { dia: number; bloco: number; celular: number } | null;
  mentorias: { id: string; inscrito: boolean; presente: boolean; gravacao: boolean }[];
  obrigatorias: ObrigatoriaDoLider[];
  risco: Risco | null;
}

const porSituacao = <T>(s: SituacaoNoPortal, valores: Record<SituacaoNoPortal, T>): T => valores[s];
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const umaCasa = (v: number) => Math.round(v * 10) / 10;
export const diasDesde = (quando: number) => Math.max(0, Math.floor((Date.now() - quando) / 86_400_000));

function sortearPeso(r: () => number, pesos: number[]): number {
  let alvo = r() * soma(pesos);
  for (let i = 0; i < pesos.length; i++) {
    alvo -= pesos[i];
    if (alvo <= 0) return i;
  }
  return pesos.length - 1;
}

/** O PDI de um objetivo: prazos espalhados nos 90 dias, ações feitas conforme o ritmo do líder. */
export function montarPdi(e: EvolucaoDoLider, objetivo: number, comecouHa: number, r: () => number, escolhas: EscolhasDaEmpresa, novo: boolean): Pdi {
  const o = OBJETIVOS[objetivo] ?? OBJETIVOS[0];
  const chanceFeita = porSituacao(e.situacao, { ACELERANDO: 0.95, EM_RITMO: 0.8, DESACELEROU: 0.55, PAROU: 0.35, SEM_CONTA: 0.2 });
  const total = soma(o.metas.map((m) => m.acoes.length));
  let ordem = 0;
  const metas: MetaDoPdi[] = o.metas.map((m, mi) => ({
    id: `m${mi}`,
    texto: m.texto,
    competencia: m.competencia,
    acoes: m.acoes.map(([texto, tipo, tituloId], ai) => {
      const prazoEm = Math.round((90 * (++ordem)) / (total + 1)) - comecouHa;
      const sorte = r();
      const atraso = entre(r, 0, 5);
      const id = `${e.lider.id}-${objetivo}-${mi}-${ai}`;
      const t = tituloId ? e.conteudos.find((x) => x.titulo.id === tituloId) : undefined;
      const sorteada = novo ? false : prazoEm < 0 ? sorte < chanceFeita : sorte < (e.situacao === 'ACELERANDO' ? 0.3 : 0.1);
      const base = tituloId ? t?.concluidoHa != null : sorteada;
      const marcada = escolhas.acoes?.[id];
      const feita = marcada ?? base;
      const feitaHa = !feita ? null : marcada !== undefined ? 0 : t?.concluidoHa != null ? t.concluidoHa : Math.max(0, -prazoEm + atraso);
      return { id, texto, tipo, prazoEm, feita, feitaHa, conteudo: tituloId && t ? { titulo: t.titulo.nome, progresso: t.progresso } : null };
    }),
  }));

  const humorBase: Humor = e.situacao === 'ACELERANDO' || e.situacao === 'EM_RITMO' ? 'bem' : e.situacao === 'DESACELEROU' ? 'atencao' : 'travado';
  const checkins: CheckIn[] = [];
  for (let t = 14; !novo && t <= comecouHa; t += 14) {
    const ha = Math.max(1, comecouHa - t + entre(r, 0, 2));
    const pular = r() < porSituacao(e.situacao, { ACELERANDO: 0.05, EM_RITMO: 0.08, DESACELEROU: 0.25, PAROU: 0.5, SEM_CONTA: 0.5 });
    const humor: Humor = r() < 0.75 ? humorBase : humorBase === 'bem' ? 'atencao' : 'bem';
    const nota = NOTAS_DO_CHECKIN[humor][entre(r, 0, NOTAS_DO_CHECKIN[humor].length - 1)];
    if (!pular) checkins.push({ id: `${e.lider.id}-c${t}`, ha, humor, nota, seu: false });
  }
  for (const c of escolhas.checkins?.[e.lider.id] ?? []) checkins.push({ id: c.id, ha: diasDesde(c.quando), humor: c.humor, nota: c.nota, seu: true });
  checkins.sort((a, b) => a.ha - b.ha);

  const acoes = metas.flatMap((m) => m.acoes);
  const atrasadas = acoes.filter((a) => !a.feita && a.prazoEm < 0).length;
  const proximoCheckinEm = 14 - (checkins[0]?.ha ?? comecouHa);
  const estado: EstadoDoPdi = atrasadas >= 2 || proximoCheckinEm < -7 ? 'atrasado' : atrasadas === 1 || proximoCheckinEm < 0 ? 'atencao' : 'em-dia';
  return {
    objetivo: o.objetivo,
    comecouHa,
    terminaEm: 90 - comecouHa,
    metas,
    checkins,
    proximoCheckinEm,
    feitas: acoes.filter((a) => a.feita).length,
    total: acoes.length,
    atrasadas,
    estado,
    novo,
  };
}

/** Um check-in novo, para gravar nas escolhas. */
export const novoCheckIn = (humor: Humor, nota: string): CheckInSalvo => ({ id: `c${Date.now()}`, quando: Date.now(), humor, nota });

export function extrasDoLider(empresaId: number, e: EvolucaoDoLider, obrigatorias: ObrigatoriaAtiva[], escolhas: EscolhasDaEmpresa): ExtrasDoLider {
  const base = empresaId * 7919 + e.lider.id * 104_729;
  const s = e.situacao;
  const comConta = e.contaHa !== null;

  // Avaliações dos conteúdos: no fim de cada módulo e uma final ao concluir.
  const ra = sorteio(base + 11);
  const notaBase = porSituacao(s, { ACELERANDO: 8.6, EM_RITMO: 8, DESACELEROU: 7.3, PAROU: 6.8, SEM_CONTA: 7 });
  const avaliacoes = e.conteudos
    .filter((t) => t.progresso >= 0.2)
    .map((t) => {
      const sorte = ra();
      const dez = ra() < 0.3;
      const nota = s === 'ACELERANDO' && t.concluidoHa !== null && dez ? 10 : umaCasa(limitar(notaBase + sorte * 2.6 - 1.4, 4, 10));
      return { titulo: t.titulo, nota, ha: t.ultimaHa, final: t.concluidoHa !== null };
    });

  // Competências: só as que algum conteúdo avaliou (a partir de um quarto do conteúdo).
  const rc = sorteio(base + 23);
  const esperado = esperadoDoCargo(e.lider.cargo);
  const nivelBase = porSituacao(s, { ACELERANDO: 3.1, EM_RITMO: 2.7, DESACELEROU: 2.4, PAROU: 2.2, SEM_CONTA: 2.2 });
  const competencias = COMPETENCIAS.map((c) => {
    const sorteado = nivelBase + rc() * 2 - 0.8;
    const avaliaram = e.conteudos.filter((t) => t.progresso >= 0.25 && trabalha(t.titulo, c));
    if (!avaliaram.length) return { id: c.id, nivel: null, esperado };
    const bonus = avaliaram.some((t) => t.concluidoHa !== null) ? 0.8 : 0;
    return { id: c.id, nivel: Math.round(limitar(sorteado + bonus, 1, 5)), esperado };
  });

  // Desafio prático: a missão do conteúdo mais adiantado (a partir da metade).
  const rd = sorteio(base + 37);
  const candidata = e.conteudos
    .filter((t) => MISSOES[t.titulo.id] && t.progresso >= 0.5)
    .sort((a, b) => b.progresso - a.progresso || (a.concluidoHa ?? 999) - (b.concluidoHa ?? 999))[0];
  let desafio: Desafio | null = null;
  if (candidata) {
    const m = MISSOES[candidata.titulo.id];
    const id = `${e.lider.id}-${candidata.titulo.id}`;
    const relato = m.relatos[entre(rd, 0, m.relatos.length - 1)];
    const p = rd();
    const folga = entre(rd, 0, 3);
    let estado: EstadoDoDesafio = 'sem-relato';
    let enviadoHa: number | null = null;
    let validadoHa: number | null = null;
    if (candidata.concluidoHa !== null) {
      if (candidata.concluidoHa <= 14 ? p < 0.55 : p < 0.1) {
        estado = 'aguardando';
        enviadoHa = Math.max(0, candidata.concluidoHa - folga);
      } else if (p < 0.85) {
        estado = 'validado';
        enviadoHa = candidata.concluidoHa;
        validadoHa = Math.max(0, candidata.concluidoHa - 2 - folga);
      }
    } else if (p < 0.18) {
      estado = 'aguardando';
      enviadoHa = candidata.ultimaHa + Math.min(1, folga);
    }
    const decisao = escolhas.desafios?.[id];
    let comentario: string | null = null;
    if (decisao && estado === 'aguardando') {
      estado = decisao.estado;
      validadoHa = diasDesde(decisao.quando);
      comentario = decisao.comentario || null;
    }
    desafio = { id, titulo: candidata.titulo, missao: m.missao, estado, relato: estado === 'sem-relato' ? null : relato, enviadoHa, validadoHa, comentario };
  }

  // PDI: quase todos com acesso têm; o gestor pode montar o de quem não tem.
  const rp = sorteio(base + 53);
  const temPdi = comConta && rp() < 0.86;
  const objetivo = entre(rp, 0, OBJETIVOS.length - 1);
  const comecouHa = entre(rp, 18, 75);
  const montado = escolhas.pdis?.[e.lider.id];
  const pdi = montado
    ? montarPdi(e, montado.objetivo, diasDesde(montado.quando), sorteio(base + 59), escolhas, true)
    : temPdi
      ? montarPdi(e, objetivo, comecouHa, sorteio(base + 59), escolhas, false)
      : null;

  // Pesquisa mensal com a equipe do líder (anônima).
  const rq = sorteio(base + 71);
  const tamanho = entre(rq, 4, 12);
  const respostas = Math.round(tamanho * (0.5 + rq() * 0.45));
  const concluidas = e.conteudos.filter((t) => t.concluidoHa !== null).length;
  const media = umaCasa(
    limitar(3.4 + porSituacao(s, { ACELERANDO: 0.5, EM_RITMO: 0.3, DESACELEROU: 0.1, PAROU: 0, SEM_CONTA: -0.1 }) + rq() * 0.8 - 0.4 + 0.12 * concluidas, 2.2, 4.9),
  );
  const faixa = porSituacao(s, { ACELERANDO: [0.1, 0.4], EM_RITMO: [0, 0.3], DESACELEROU: [-0.1, 0.15], PAROU: [-0.2, 0.05], SEM_CONTA: [-0.1, 0.1] });
  const anterior = umaCasa(limitar(media - (faixa[0] + rq() * (faixa[1] - faixa[0])), 1.8, 5));
  const perguntas = PERGUNTAS_DA_PESQUISA.map((_, i) => umaCasa(limitar(media + rq() * 0.8 - 0.4 + (i === 0 ? 0.08 * concluidas : 0), 1.5, 5)));
  const pesquisa = { tamanho, respostas, media, anterior, perguntas };

  // Quando costuma estudar.
  const rh = sorteio(base + 83);
  const dia = sortearPeso(rh, PESO_DOS_DIAS);
  const bloco = sortearPeso(rh, PESO_DOS_BLOCOS);
  const horario = comConta && e.minutosTotal > 0 ? { dia, bloco, celular: umaCasa(0.35 + rh() * 0.55) } : null;

  // Mentorias ao vivo: inscrição nas próximas; presença (ou a gravação) nas que já foram.
  const rm = sorteio(base + 97);
  const chance = porSituacao(s, { ACELERANDO: 0.7, EM_RITMO: 0.45, DESACELEROU: 0.25, PAROU: 0.15, SEM_CONTA: 0 });
  const mentorias = MENTORIAS.map((m) => {
    const p1 = rm();
    const p2 = rm();
    if (!comConta) return { id: m.id, inscrito: false, presente: false, gravacao: false };
    if (m.emDias >= 0) return { id: m.id, inscrito: s !== 'PAROU' && p1 < chance, presente: false, gravacao: false };
    const podia = (e.contaHa ?? 0) > -m.emDias && (e.ultimoAcessoHa ?? 999) <= -m.emDias;
    const presente = podia && p1 < chance;
    return { id: m.id, inscrito: presente, presente, gravacao: podia && !presente && p2 < 0.35 };
  });

  // Conteúdos obrigatórios: em dia se o andamento acompanha o tempo que já passou até o prazo.
  const obrigatoriasDoLider = obrigatorias
    .filter((o) => valeParaOLider(o, e))
    .map((o): ObrigatoriaDoLider => {
      const t = e.conteudos.find((x) => x.titulo.id === o.titulo.id);
      const progresso = t?.progresso ?? 0;
      const passou = o.desdeHa / Math.max(1, o.desdeHa + o.prazoEm);
      // Sem acesso ao portal, não dá para começar: conta como "não começou" (o convite resolve).
      const estado: EstadoNaObrigatoria =
        t?.concluidoHa != null
          ? 'concluida'
          : e.contaHa === null
            ? 'nao-comecou'
            : o.prazoEm < 0
            ? 'atrasado'
            : progresso === 0
              ? passou > 0.3
                ? 'atrasado'
                : 'nao-comecou'
              : progresso + 0.2 >= passou
                ? 'em-dia'
                : 'atrasado';
      return { obrigatoria: o, estado, progresso };
    });

  // Pontos: os minutos (1 por minuto, contados por semana) e os eventos.
  const eventos: EventoDePontos[] = [
    ...e.conteudos
      .filter((t) => t.concluidoHa !== null && t.categoria.pontos > 0)
      .map((t) => ({ rotulo: `Concluiu ${t.titulo.nome}`, pontos: t.categoria.pontos, ha: t.concluidoHa! })),
    ...(desafio?.estado === 'validado' ? [{ rotulo: 'Desafio prático validado', pontos: 100, ha: desafio.validadoHa ?? 0 }] : []),
    ...mentorias.filter((m) => m.presente).map((m) => ({ rotulo: `Mentoria ao vivo: ${mentoria(m.id).titulo}`, pontos: 50, ha: -mentoria(m.id).emDias })),
  ];
  const pontos = e.minutosTotal + soma(eventos.map((x) => x.pontos));

  // Medalhas, da mais recente para a mais antiga.
  const rmed = sorteio(base + 101);
  const medalhas: { id: IdMedalha; ha: number }[] = [];
  const feitas = e.conteudos.filter((t) => t.concluidoHa !== null).sort((a, b) => b.concluidoHa! - a.concluidoHa!);
  if (comConta && e.minutosTotal > 0) medalhas.push({ id: 'primeira-aula', ha: Math.max(0, (e.contaHa ?? 0) - 2) });
  if (feitas.length >= 1) medalhas.push({ id: 'primeiro-conteudo', ha: feitas[0].concluidoHa! });
  if (feitas.length >= 3) medalhas.push({ id: 'tres-conteudos', ha: feitas[2].concluidoHa! });
  if (e.sequencia >= 4) medalhas.push({ id: 'quatro-semanas', ha: (e.sequencia - 4) * 7 + 1 });
  if (e.sequencia >= 8) medalhas.push({ id: 'oito-semanas', ha: (e.sequencia - 8) * 7 + 1 });
  const maratona = e.semanas.findIndex((m) => m >= 150);
  if (maratona >= 0) medalhas.push({ id: 'maratona', ha: (11 - maratona) * 7 + 2 });
  if (desafio?.estado === 'validado') medalhas.push({ id: 'mao-na-massa', ha: desafio.validadoHa ?? 0 });
  const presencas = mentorias.filter((m) => m.presente).map((m) => -mentoria(m.id).emDias).sort((a, b) => b - a);
  if (presencas.length >= 2) medalhas.push({ id: 'ao-vivo', ha: presencas[1] });
  const dez = avaliacoes.find((a) => a.nota === 10);
  if (dez) medalhas.push({ id: 'nota-maxima', ha: dez.ha });
  const meio = entre(rmed, 1, 30);
  if (comConta && e.plano.feitos / e.plano.total >= 0.5) medalhas.push({ id: 'meio-plano', ha: Math.min((e.contaHa ?? 1) - 1, (e.ultimoAcessoHa ?? 0) + meio) });
  medalhas.sort((a, b) => a.ha - b.ha);

  // Risco de parar: só de quem tem acesso e ainda não parou. Os sinais somam.
  let risco: Risco | null = null;
  if (comConta && s !== 'PAROU') {
    const sinais: { peso: number; texto: string }[] = [];
    const u = e.ultimoAcessoHa ?? 0;
    if (u >= 7) sinais.push({ peso: u >= 10 ? 35 : 25, texto: `Não entra há ${u} dias` });
    const v = e.minutosMesAnterior > 0 ? (e.minutosMes - e.minutosMesAnterior) / e.minutosMesAnterior : 0;
    if (v <= -0.25) sinais.push({ peso: v <= -0.45 ? 30 : 20, texto: `O tempo no portal caiu ${Math.round(-v * 100)}% no mês` });
    let seguidas = 0;
    for (let i = 10; i >= 0 && e.semanas[i] > 0; i--) seguidas++;
    if (e.semanas[11] === 0 && seguidas >= 3) sinais.push({ peso: 15, texto: `Quebrou uma sequência de ${seguidas} semanas` });
    const parada = e.conteudos.find((t) => t.concluidoHa === null && t.ultimaHa >= 10);
    if (parada) sinais.push({ peso: 15, texto: `Sem avançar em ${parada.titulo.nome} há ${parada.ultimaHa} dias` });
    const atrasada = obrigatoriasDoLider.find((o) => o.estado === 'atrasado');
    if (atrasada) sinais.push({ peso: 15, texto: `Atrasado no conteúdo obrigatório ${atrasada.obrigatoria.titulo.nome}` });
    if (pdi?.atrasadas) sinais.push({ peso: Math.min(2, pdi.atrasadas) * 10, texto: pdi.atrasadas === 1 ? '1 ação do PDI atrasada' : `${pdi.atrasadas} ações do PDI atrasadas` });
    const valor = Math.min(100, soma(sinais.map((x) => x.peso)) + (s === 'DESACELEROU' ? 10 : 0));
    risco = {
      nivel: valor >= 60 ? 'alto' : valor >= 30 ? 'medio' : 'baixo',
      valor,
      motivos: sinais.sort((a, b) => b.peso - a.peso).map((x) => x.texto),
    };
  }

  return {
    eventos,
    pontos,
    medalhas,
    competencias,
    avaliacoes,
    desafio,
    pdi,
    pesquisa,
    horario,
    mentorias,
    obrigatorias: obrigatoriasDoLider,
    risco,
  };
}

/** Os pontos de um período de k semanas (desloc: quantas semanas antes, para comparar). */
export function pontosNoPeriodo(e: EvolucaoDoLider, x: ExtrasDoLider, semanas: number, desloc = 0): number {
  const minutos = soma(e.semanas.slice(12 - semanas - desloc, 12 - desloc));
  const eventos = x.eventos.filter((ev) => ev.ha >= 7 * desloc && ev.ha < 7 * (semanas + desloc));
  return minutos + soma(eventos.map((ev) => ev.pontos));
}
