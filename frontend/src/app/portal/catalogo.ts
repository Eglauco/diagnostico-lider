/**
 * O catálogo de exemplo do Portal do Líder (mockup): trilhas e palestras inventadas para desenhar as
 * telas. As fotos são do Unsplash e os vídeos do Pexels (licenças livres, carregados direto de lá).
 * Os mentores, menos a Alê Prates, são nomes de exemplo. O conteúdo real entra depois, no mesmo formato.
 */

/** As faixas do diagnóstico, as mesmas da curva da carreira. */
export type Faixa = 'TRAVADA' | 'PLATO' | 'ASCENSAO';
export type Tipo = 'trilha' | 'palestra';
export type Selo = 'Novidade' | 'Novo módulo' | 'Em breve';
export type Nivel = 1 | 2 | 3;

export interface Aula {
  id: string;
  numero: number;
  nome: string;
  resumo: string;
  minutos: number;
}

export interface Modulo {
  numero: number;
  nome: string;
  aulas: Aula[];
}

export interface Titulo {
  id: string;
  tipo: Tipo;
  nome: string;
  resumo: string;
  /** Foto do Unsplash: só o id (photo-…); o carregador de imagens monta o endereço. */
  foto: string;
  /** Vídeo do Pexels: o caminho dentro de video-files. */
  video: string | null;
  ano: number;
  nivel: Nivel;
  temas: string[];
  clima: string[];
  mentores: string[];
  /** As faixas do diagnóstico para quem o título foi pensado. */
  faixas: Faixa[];
  /** De 0 a 100: ordena o Top 10. */
  popularidade: number;
  minutos?: number;
  modulos?: Modulo[];
  selo?: Selo;
  original?: boolean;
  /** Os selos do canto do destaque. */
  premios?: string[];
  /** Para os que ainda vão estrear. */
  estreia?: string;
}

/**
 * As dimensões do diagnóstico e os temas do portal que trabalham cada uma: a fileira "Porque o seu
 * diagnóstico mostrou" usa a dimensão em que a pessoa foi pior.
 */
export const TEMAS_DA_DIMENSAO: Record<string, string[]> = {
  Direção: ['Carreira', 'Estratégia'],
  Desenvolvimento: ['Autoconhecimento', 'Gestão de pessoas', 'Produtividade'],
  Visibilidade: ['Visibilidade', 'Influência', 'Comunicação'],
};

export const NOME_DA_FAIXA: Record<Faixa, string> = {
  TRAVADA: 'com a carreira travada',
  PLATO: 'no platô',
  ASCENSAO: 'em ascensão',
};

export const NIVEIS: Record<Nivel, string> = {
  1: 'para quem lidera há pouco tempo ou quer rever o básico',
  2: 'para quem já lidera um time e quer subir de nível',
  3: 'para quem lidera líderes',
};

const VIDEO = {
  reuniaoDeTerno: '3192306/3192306-hd_1280_720_25fps.mp4',
  mesaVistaDeCima: '3209301/3209301-hd_1280_720_25fps.mp4',
  timeNaMesa: '3255321/3255321-hd_1280_720_50fps.mp4',
  apertoDeMao: '5519770/5519770-hd_1280_720_30fps.mp4',
  apresentaNaMesa: '6952021/6952021-hd_1280_720_25fps.mp4',
  escritorio: '3192305/3192305-hd_1280_720_25fps.mp4',
  quadro: '3246669/3246669-hd_1280_720_25fps.mp4',
  teclado: '1326864/1326864-hd_1280_720_25fps.mp4',
  apresentacao: '5725949/5725949-hd_1280_720_30fps.mp4',
  quadroBranco: '7593884/7593884-hd_1280_720_25fps.mp4',
  mentoria: '6928983/6928983-hd_1280_720_25fps.mp4',
};
const VIDEOS = Object.values(VIDEO);

export const urlDoVideo = (caminho: string) => `https://videos.pexels.com/video-files/${caminho}`;

type AulaCrua = [nome: string, resumo: string, minutos: number];

function modulos(id: string, lista: [nome: string, aulas: AulaCrua[]][]): Modulo[] {
  return lista.map(([nome, aulas], m) => ({
    numero: m + 1,
    nome,
    aulas: aulas.map(([nomeDaAula, resumo, minutos], a) => ({
      id: `${id}-m${m + 1}a${a + 1}`,
      numero: a + 1,
      nome: nomeDaAula,
      resumo,
      minutos,
    })),
  }));
}

export const TITULOS: Titulo[] = [
  {
    id: 'destrave-sua-carreira',
    tipo: 'trilha',
    nome: 'Destrave a sua carreira',
    resumo:
      'Você entrega, o time confia em você e mesmo assim a carreira não anda. Em três módulos, a Alê Prates mostra onde a curva trava e o que fazer em cada fase para voltar a subir.',
    foto: 'photo-1505778276668-26b3ff7af103',
    video: VIDEO.timeNaMesa,
    ano: 2026,
    nivel: 1,
    temas: ['Carreira', 'Autoconhecimento'],
    clima: ['Prático', 'Direto ao ponto', 'Com exercícios'],
    mentores: ['Alê Prates'],
    faixas: ['TRAVADA', 'PLATO'],
    popularidade: 98,
    selo: 'Novo módulo',
    original: true,
    premios: ['Mais assistida da semana', 'Indicada para o seu platô'],
    modulos: modulos('destrave-sua-carreira', [
      [
        'Onde a curva trava',
        [
          ['O líder que entrega e não sobe', 'Por que fazer bem o próprio trabalho deixa de bastar a partir de certo ponto.', 14],
          ['Os três sinais do platô', 'Como perceber que a carreira parou antes que alguém diga isso a você.', 11],
          ['A conta que ninguém faz', 'Quanto custa, em anos, esperar ser notado.', 9],
          ['O seu ponto na curva', 'Um exercício para ler o seu diagnóstico e escolher por onde começar.', 12],
        ],
      ],
      [
        'O plano de 90 dias',
        [
          ['Escolha a próxima cadeira', 'Defina a posição que você quer em vez de esperar a que aparecer.', 13],
          ['Quem precisa saber do seu trabalho', 'O mapa das pessoas que influenciam a sua próxima promoção.', 10],
          ['A conversa de carreira com o seu gestor', 'Um roteiro para pedir apoio sem parecer cobrança.', 15],
          ['Os rituais da semana', 'Trinta minutos por semana que mantêm o plano andando.', 8],
        ],
      ],
      [
        'Voltar a subir',
        [
          ['Projetos que dão visibilidade', 'Como escolher onde pôr energia para ser lembrado.', 12],
          ['Pedir a promoção sem constrangimento', 'Argumentos, momento certo e o que fazer com um não.', 14],
          ['Medir o que mudou', 'Refaça o diagnóstico e veja o seu ponto andar na curva.', 9],
        ],
      ],
    ]),
  },
  {
    id: 'fora-do-plato',
    tipo: 'trilha',
    nome: 'Fora do platô',
    resumo:
      'Para quem já é bom no que faz e parou de crescer. Como mapear as apostas da empresa, escolher onde jogar e trocar esforço por posicionamento.',
    foto: 'photo-1499540633125-484965b60031',
    video: VIDEO.escritorio,
    ano: 2026,
    nivel: 2,
    temas: ['Carreira', 'Estratégia'],
    clima: ['Provocador', 'Prático'],
    mentores: ['Juliana Ferraz'],
    faixas: ['PLATO'],
    popularidade: 93,
    modulos: modulos('fora-do-plato', [
      [
        'O platô por dentro',
        [
          ['Bom no que faz, parado no mesmo lugar', 'O retrato de quem chegou ao platô e o que o mantém ali.', 12],
          ['Esforço não é posicionamento', 'Por que trabalhar mais não muda a sua curva.', 10],
          ['As apostas da empresa', 'Como descobrir para onde a empresa vai e chegar lá antes.', 13],
        ],
      ],
      [
        'Reposicionar',
        [
          ['Onde jogar', 'Escolha um tema em que você queira ser referência.', 11],
          ['A primeira entrega nova', 'Um projeto pequeno que muda como as pessoas veem você.', 12],
          ['Contar a história certa', 'Como apresentar a sua mudança para quem decide.', 9],
        ],
      ],
    ]),
  },
  {
    id: 'visibilidade-sem-vaidade',
    tipo: 'trilha',
    nome: 'Visibilidade sem vaidade',
    resumo:
      'O trabalho bom que ninguém vê não conta na promoção. Como mostrar resultado sem parecer que está se promovendo, na reunião, no e-mail e no corredor.',
    foto: 'photo-1758518729466-827cd8293992',
    video: VIDEO.apresentacao,
    ano: 2026,
    nivel: 1,
    temas: ['Visibilidade', 'Comunicação'],
    clima: ['Prático', 'Para aplicar amanhã'],
    mentores: ['Beatriz Nogueira'],
    faixas: ['TRAVADA', 'PLATO'],
    popularidade: 91,
    selo: 'Novidade',
    premios: ['Nova trilha', 'Indicada para o seu diagnóstico'],
    modulos: modulos('visibilidade-sem-vaidade', [
      [
        'Ser visto',
        [
          ['O trabalho que ninguém vê', 'Por que resultado sem registro não entra na conta da promoção.', 9],
          ['A reunião é o seu palco', 'Três momentos da reunião em que vale a pena falar.', 11],
          ['O e-mail de resultado', 'Um modelo curto para contar o que o seu time entregou.', 8],
        ],
      ],
      [
        'Ser lembrado',
        [
          ['A agenda com quem decide', 'Encontros curtos e regulares com quem está acima de você.', 10],
          ['Dar crédito também é visibilidade', 'Como valorizar o time e ser lembrado junto com ele.', 9],
          ['Sem parecer autopromoção', 'O limite entre mostrar resultado e se exibir.', 12],
        ],
      ],
    ]),
  },
  {
    id: 'conversas-dificeis',
    tipo: 'trilha',
    nome: 'Conversas difíceis',
    resumo:
      'Desempenho abaixo do esperado, conflito no time, um não para o seu chefe. Roteiros práticos para as conversas que todo líder adia.',
    foto: 'photo-1758273240360-76b908e7582a',
    video: VIDEO.reuniaoDeTerno,
    ano: 2025,
    nivel: 2,
    temas: ['Comunicação', 'Gestão de pessoas'],
    clima: ['Com exercícios', 'Direto ao ponto'],
    mentores: ['Rafael Moura'],
    faixas: ['TRAVADA', 'PLATO', 'ASCENSAO'],
    popularidade: 95,
    modulos: modulos('conversas-dificeis', [
      [
        'Antes da conversa',
        [
          ['O custo de adiar', 'O que acontece com o time enquanto a conversa não sai.', 10],
          ['Prepare em dez minutos', 'Um roteiro de três perguntas para organizar o que dizer.', 12],
          ['Fatos, não rótulos', 'Como falar do comportamento sem atacar a pessoa.', 11],
        ],
      ],
      [
        'Na hora H',
        [
          ['Desempenho abaixo do esperado', 'A conversa com quem não está entregando.', 14],
          ['Conflito entre pessoas do time', 'Como mediar sem virar juiz.', 13],
          ['Dizer não para o seu chefe', 'Recusar uma demanda e manter a confiança.', 12],
        ],
      ],
    ]),
  },
  {
    id: 'lider-que-forma-lideres',
    tipo: 'trilha',
    nome: 'O líder que forma líderes',
    resumo:
      'Sucessão não é plano de RH: é o que libera você para a próxima cadeira. Como identificar, desenvolver e dar palco para quem vem depois.',
    foto: 'photo-1573497620053-ea5300f94f21',
    video: VIDEO.mentoria,
    ano: 2025,
    nivel: 3,
    temas: ['Gestão de pessoas', 'Carreira'],
    clima: ['Inspirador', 'Prático'],
    mentores: ['Marina Castro'],
    faixas: ['ASCENSAO'],
    popularidade: 72,
    modulos: modulos('lider-que-forma-lideres', [
      [
        'Quem vem depois',
        [
          ['Sucessão é estratégia de carreira', 'Por que ninguém promove quem não tem substituto.', 11],
          ['Identificar potencial', 'Os sinais de quem está pronto para crescer.', 12],
          ['Conversas de desenvolvimento', 'Um encontro mensal que forma líderes.', 13],
        ],
      ],
      [
        'Dar palco',
        [
          ['Delegar o que importa', 'Entregar desafios, não só tarefas.', 12],
          ['Errar com rede de proteção', 'Como deixar o time aprender sem pôr o resultado em risco.', 10],
          ['O sucessor pronto', 'Como saber que a sua cadeira já tem dono.', 9],
        ],
      ],
    ]),
  },
  {
    id: 'feedback-que-move',
    tipo: 'trilha',
    nome: 'Feedback que move',
    resumo:
      'Elogio genérico não ensina e crítica sem contexto só machuca. Um jeito simples de dar e pedir feedback toda semana.',
    foto: 'photo-1517245386807-bb43f82c33c4',
    video: VIDEO.apresentaNaMesa,
    ano: 2025,
    nivel: 1,
    temas: ['Comunicação', 'Gestão de pessoas'],
    clima: ['Para aplicar amanhã', 'Leve'],
    mentores: ['Rafael Moura'],
    faixas: ['TRAVADA', 'PLATO', 'ASCENSAO'],
    popularidade: 88,
    modulos: modulos('feedback-que-move', [
      [
        'Dar feedback',
        [
          ['Por que o elogio genérico não ajuda', 'O que torna um reconhecimento útil.', 8],
          ['Situação, comportamento e impacto', 'Uma estrutura simples para qualquer feedback.', 10],
          ['Feedback de correção', 'Apontar o que precisa mudar sem desmotivar.', 12],
        ],
      ],
      [
        'Pedir feedback',
        [
          ['A pergunta certa', 'Como pedir feedback e receber respostas sinceras.', 9],
          ['Ouvir sem se defender', 'O que fazer quando o feedback dói.', 10],
          ['O ritual da semana', 'Quinze minutos de troca que mudam o clima do time.', 8],
        ],
      ],
    ]),
  },
  {
    id: 'agenda-de-lider',
    tipo: 'trilha',
    nome: 'A agenda do líder',
    resumo:
      'Se a sua semana é só reunião e urgência, não sobra tempo para liderar. Como proteger as horas que fazem a sua carreira andar.',
    foto: 'photo-1758520145175-aa3b593b81af',
    video: VIDEO.teclado,
    ano: 2025,
    nivel: 1,
    temas: ['Produtividade', 'Estratégia'],
    clima: ['Prático', 'Direto ao ponto'],
    mentores: ['Diego Tavares'],
    faixas: ['TRAVADA', 'PLATO'],
    popularidade: 86,
    modulos: modulos('agenda-de-lider', [
      [
        'Onde vai o seu tempo',
        [
          ['A semana do líder ocupado', 'O diagnóstico das horas que somem em reuniões e urgências.', 10],
          ['O que só você pode fazer', 'Separar o seu trabalho do trabalho do time.', 11],
          ['Cortar reuniões', 'Critérios para sair, encurtar ou cancelar.', 9],
        ],
      ],
      [
        'Proteger o essencial',
        [
          ['Blocos de foco', 'Como defender horas sem parecer indisponível.', 9],
          ['Tempo para pensar a carreira', 'O compromisso semanal que quase ninguém marca.', 8],
          ['Dizer não com educação', 'Recusar convites e pedidos sem queimar pontes.', 10],
        ],
      ],
    ]),
  },
  {
    id: 'liderar-a-distancia',
    tipo: 'trilha',
    nome: 'Liderar a distância',
    resumo:
      'Time híbrido pede outro jeito de acompanhar, reconhecer e decidir. Rituais e combinados para quem lidera gente que não vê todo dia.',
    foto: 'photo-1588196749597-9ff075ee6b5b',
    video: VIDEO.mesaVistaDeCima,
    ano: 2024,
    nivel: 2,
    temas: ['Gestão de pessoas', 'Comunicação'],
    clima: ['Prático', 'Com exercícios'],
    mentores: ['Paulo Lima'],
    faixas: ['PLATO', 'ASCENSAO'],
    popularidade: 78,
    modulos: modulos('liderar-a-distancia', [
      [
        'Combinados',
        [
          ['O time que você não vê', 'O que muda quando a equipe está espalhada.', 10],
          ['Rituais que funcionam', 'Uma rotina leve de encontros para o time híbrido.', 12],
          ['Acompanhar sem microgerenciar', 'Como saber como as coisas vão sem vigiar.', 11],
        ],
      ],
      [
        'Pertencimento',
        [
          ['Reconhecer a distância', 'Fazer o reconhecimento chegar a quem não está no escritório.', 9],
          ['Conversas individuais por vídeo', 'Como tornar o um a um remoto uma conversa de verdade.', 10],
          ['Decidir junto, de longe', 'Ferramentas simples para decisões em grupo.', 11],
        ],
      ],
    ]),
  },
  {
    id: 'primeiros-90-dias',
    tipo: 'trilha',
    nome: 'Os primeiros 90 dias',
    resumo:
      'Assumiu uma área nova? O que fazer no primeiro mês, quem ouvir antes de mudar e como mostrar resultado rápido sem atropelar o time.',
    foto: 'photo-1758518727984-17b37f2f0562',
    video: VIDEO.apertoDeMao,
    ano: 2026,
    nivel: 2,
    temas: ['Carreira', 'Estratégia'],
    clima: ['Prático', 'Direto ao ponto'],
    mentores: ['Juliana Ferraz'],
    faixas: ['ASCENSAO'],
    popularidade: 82,
    selo: 'Novidade',
    modulos: modulos('primeiros-90-dias', [
      [
        'Chegar',
        [
          ['Ouvir antes de mudar', 'O que perguntar nas primeiras duas semanas.', 12],
          ['O mapa do poder', 'Quem decide, quem influencia e quem resiste.', 11],
          ['Combinados com o seu gestor', 'Alinhar o que é sucesso para os primeiros meses.', 10],
        ],
      ],
      [
        'Entregar',
        [
          ['A primeira vitória', 'Um resultado rápido que dá crédito para o resto.', 12],
          ['O time herdado', 'Como liderar quem já estava lá antes de você.', 13],
          ['O plano dos próximos 12 meses', 'Transformar o que você aprendeu em estratégia.', 11],
        ],
      ],
    ]),
  },
  {
    id: 'influencia-sem-cargo',
    tipo: 'trilha',
    nome: 'Influência sem cargo',
    resumo:
      'As decisões que mudam a sua carreira acontecem em salas onde você ainda não está. Como construir aliados e ser chamado para elas.',
    foto: 'photo-1542744173-8e7e53415bb0',
    video: VIDEO.quadro,
    ano: 2025,
    nivel: 2,
    temas: ['Influência', 'Visibilidade'],
    clima: ['Provocador', 'Prático'],
    mentores: ['Beatriz Nogueira'],
    faixas: ['PLATO', 'ASCENSAO'],
    popularidade: 84,
    modulos: modulos('influencia-sem-cargo', [
      [
        'Aliados',
        [
          ['Onde as decisões acontecem', 'As salas em que a sua carreira é discutida.', 10],
          ['O mapa de aliados', 'Quem pode falar bem de você quando você não está.', 11],
          ['Pedir e oferecer ajuda', 'A troca que constrói reputação.', 9],
        ],
      ],
      [
        'Persuadir',
        [
          ['A ideia que convence', 'Como apresentar uma proposta pensando em quem decide.', 12],
          ['Negociar com outras áreas', 'Ganhar apoio quando você não tem autoridade.', 13],
          ['Ser chamado para a mesa', 'O que faz um líder ser convidado para as decisões.', 10],
        ],
      ],
    ]),
  },
  {
    id: 'decisoes-sob-pressao',
    tipo: 'trilha',
    nome: 'Decisões sob pressão',
    resumo:
      'Pouca informação, prazo curto e gente esperando. Um método para decidir rápido, explicar bem e corrigir a rota sem perder a confiança do time.',
    foto: 'photo-1598520106830-8c45c2035460',
    video: VIDEO.quadroBranco,
    ano: 2024,
    nivel: 3,
    temas: ['Estratégia'],
    clima: ['Direto ao ponto', 'Com exercícios'],
    mentores: ['Diego Tavares'],
    faixas: ['ASCENSAO'],
    popularidade: 70,
    modulos: modulos('decisoes-sob-pressao', [
      [
        'Decidir',
        [
          ['Informação suficiente', 'Quando parar de analisar e decidir.', 11],
          ['Reversível ou não', 'A pergunta que define a velocidade da decisão.', 9],
          ['Decidir com o time', 'Quando consultar e quando assumir sozinho.', 12],
        ],
      ],
      [
        'Sustentar',
        [
          ['Explicar a decisão', 'Como comunicar para que o time compre a ideia.', 10],
          ['Corrigir a rota', 'Mudar de ideia sem perder credibilidade.', 11],
          ['Pressão sem pânico', 'Cuidar da própria energia nos momentos críticos.', 9],
        ],
      ],
    ]),
  },
  {
    id: 'do-tecnico-ao-gestor',
    tipo: 'trilha',
    nome: 'Do técnico ao gestor',
    resumo:
      'Você foi promovido por ser o melhor técnico e agora precisa fazer outros entregarem. O que largar, o que aprender e como não virar o gargalo do time.',
    foto: 'photo-1556761175-5973dc0f32e7',
    video: VIDEO.apresentaNaMesa,
    ano: 2024,
    nivel: 1,
    temas: ['Carreira', 'Gestão de pessoas'],
    clima: ['Prático', 'Leve'],
    mentores: ['Paulo Lima'],
    faixas: ['TRAVADA'],
    popularidade: 80,
    modulos: modulos('do-tecnico-ao-gestor', [
      [
        'A virada',
        [
          ['De especialista a líder', 'O que muda no dia em que você passa a responder por um time.', 12],
          ['O que largar', 'As tarefas técnicas que agora atrapalham.', 10],
          ['O gargalo é você?', 'Sinais de que o time espera demais por você.', 9],
        ],
      ],
      [
        'O novo trabalho',
        [
          ['Fazer os outros entregarem', 'Delegar, acompanhar e cobrar sem fazer por eles.', 13],
          ['Liderar ex-colegas', 'Como mudar a relação com quem era seu par.', 11],
          ['O seu valor como gestor', 'Como mostrar resultado quando o trabalho é do time.', 10],
        ],
      ],
    ]),
  },
  {
    id: 'reunioes-que-resolvem',
    tipo: 'trilha',
    nome: 'Reuniões que resolvem',
    resumo:
      'Pauta, decisão e dono para cada tarefa. O método para fazer reuniões mais curtas que terminam com algo resolvido.',
    foto: 'photo-1517048676732-d65bc937f952',
    video: VIDEO.mesaVistaDeCima,
    ano: 2026,
    nivel: 1,
    temas: ['Produtividade', 'Comunicação'],
    clima: ['Prático', 'Para aplicar amanhã'],
    mentores: ['Diego Tavares'],
    faixas: ['TRAVADA', 'PLATO', 'ASCENSAO'],
    popularidade: 50,
    selo: 'Em breve',
    estreia: '15 de dezembro',
  },
  {
    id: 'cultura-de-alta-performance',
    tipo: 'trilha',
    nome: 'Cultura de alta performance',
    resumo:
      'Metas claras, conversas francas e reconhecimento justo. Como construir um time que entrega muito sem adoecer.',
    foto: 'photo-1758873269035-aae0e1fd3422',
    video: VIDEO.escritorio,
    ano: 2026,
    nivel: 3,
    temas: ['Gestão de pessoas', 'Estratégia'],
    clima: ['Inspirador', 'Com exercícios'],
    mentores: ['Marina Castro'],
    faixas: ['ASCENSAO'],
    popularidade: 48,
    selo: 'Em breve',
    estreia: '12 de janeiro',
  },
  {
    id: 'a-curva-da-carreira',
    tipo: 'palestra',
    nome: 'A curva da carreira',
    resumo:
      'Toda carreira de liderança desenha uma curva: sobe, achata e, se nada mudar, desce. A Alê Prates mostra em que ponto a maioria trava e o que separa quem volta a subir.',
    foto: 'photo-1475721027785-f74eccf877e2',
    video: VIDEO.quadroBranco,
    ano: 2026,
    nivel: 1,
    temas: ['Carreira', 'Autoconhecimento'],
    clima: ['Inspirador', 'Provocador'],
    mentores: ['Alê Prates'],
    faixas: ['TRAVADA', 'PLATO', 'ASCENSAO'],
    popularidade: 90,
    minutos: 52,
    original: true,
    premios: ['A palestra que originou o diagnóstico'],
  },
  {
    id: 'por-que-bons-lideres-param',
    tipo: 'palestra',
    nome: 'Por que bons líderes param de crescer',
    resumo:
      'Eles entregam, o time gosta deles e a empresa confia. Mesmo assim, param. Os cinco motivos mais comuns e como sair de cada um.',
    foto: 'photo-1540575467063-178a50c2df87',
    video: VIDEO.apresentacao,
    ano: 2026,
    nivel: 1,
    temas: ['Carreira', 'Visibilidade'],
    clima: ['Provocador', 'Direto ao ponto'],
    mentores: ['Alê Prates'],
    faixas: ['TRAVADA', 'PLATO'],
    popularidade: 76,
    minutos: 38,
    selo: 'Novidade',
    original: true,
  },
  {
    id: 'o-preco-do-silencio',
    tipo: 'palestra',
    nome: 'O preço do silêncio',
    resumo:
      'O que o líder deixa de dizer vira ruído, retrabalho e gente boa pedindo para sair. Como transformar silêncio em conversa.',
    foto: 'photo-1544531586-fde5298cdd40',
    video: VIDEO.reuniaoDeTerno,
    ano: 2025,
    nivel: 2,
    temas: ['Comunicação', 'Gestão de pessoas'],
    clima: ['Provocador', 'Para aplicar amanhã'],
    mentores: ['Rafael Moura'],
    faixas: ['PLATO', 'ASCENSAO'],
    popularidade: 68,
    minutos: 24,
  },
  {
    id: 'lideranca-na-era-da-ia',
    tipo: 'palestra',
    nome: 'Liderança na era da IA',
    resumo:
      'A inteligência artificial muda o trabalho do time e o seu. O que o líder precisa aprender agora para continuar relevante.',
    foto: 'photo-1587825140708-dfaf72ae4b04',
    video: VIDEO.quadro,
    ano: 2026,
    nivel: 2,
    temas: ['Estratégia', 'Carreira'],
    clima: ['Inspirador', 'Direto ao ponto'],
    mentores: ['Diego Tavares'],
    faixas: ['PLATO', 'ASCENSAO'],
    popularidade: 74,
    minutos: 41,
    selo: 'Novidade',
  },
  {
    id: 'carreira-nao-e-escada',
    tipo: 'palestra',
    nome: 'Carreira não é escada',
    resumo:
      'Nem todo passo é para cima, e alguns movimentos laterais aceleram a carreira. Como pensar a carreira como um mapa.',
    foto: 'photo-1590650213165-c1fef80648c4',
    video: VIDEO.mentoria,
    ano: 2025,
    nivel: 1,
    temas: ['Carreira'],
    clima: ['Inspirador', 'Leve'],
    mentores: ['Juliana Ferraz'],
    faixas: ['PLATO'],
    popularidade: 66,
    minutos: 33,
  },
  {
    id: 'equipes-que-confiam',
    tipo: 'palestra',
    nome: 'Equipes que confiam',
    resumo:
      'Times com confiança erram menos e entregam mais. O que o líder faz, todo dia, para construir isso.',
    foto: 'photo-1758691737138-7b9b1884b1db',
    video: VIDEO.timeNaMesa,
    ano: 2024,
    nivel: 2,
    temas: ['Gestão de pessoas'],
    clima: ['Inspirador', 'Prático'],
    mentores: ['Marina Castro'],
    faixas: ['ASCENSAO'],
    popularidade: 64,
    minutos: 29,
  },
  {
    id: 'pedir-ajuda-e-estrategia',
    tipo: 'palestra',
    nome: 'Pedir ajuda é estratégia',
    resumo:
      'Líderes que pedem ajuda crescem mais rápido. Como pedir do jeito certo, para as pessoas certas.',
    foto: 'photo-1573496546038-82f9c39f6365',
    video: VIDEO.mentoria,
    ano: 2025,
    nivel: 1,
    temas: ['Autoconhecimento', 'Influência'],
    clima: ['Leve', 'Para aplicar amanhã'],
    mentores: ['Beatriz Nogueira'],
    faixas: ['TRAVADA', 'PLATO'],
    popularidade: 60,
    minutos: 18,
  },
  {
    id: 'gestao-para-cima',
    tipo: 'palestra',
    nome: 'Gestão para cima',
    resumo:
      'A relação com o seu chefe também se lidera. Como alinhar expectativas, levar problemas e ganhar autonomia.',
    foto: 'photo-1660496247667-3fb697c396af',
    video: VIDEO.apertoDeMao,
    ano: 2025,
    nivel: 2,
    temas: ['Influência', 'Comunicação'],
    clima: ['Prático', 'Direto ao ponto'],
    mentores: ['Paulo Lima'],
    faixas: ['TRAVADA', 'PLATO'],
    popularidade: 62,
    minutos: 27,
  },
  {
    id: 'energia-para-liderar',
    tipo: 'palestra',
    nome: 'Energia para liderar',
    resumo:
      'Liderar cansa. Hábitos simples para manter a energia e a cabeça boa nas semanas mais pesadas.',
    foto: 'photo-1510851896000-498520af2236',
    video: VIDEO.teclado,
    ano: 2024,
    nivel: 1,
    temas: ['Autoconhecimento', 'Produtividade'],
    clima: ['Leve', 'Prático'],
    mentores: ['Marina Castro'],
    faixas: ['TRAVADA', 'PLATO', 'ASCENSAO'],
    popularidade: 58,
    minutos: 22,
  },
];

const POR_ID = new Map(TITULOS.map((t) => [t.id, t]));

export const titulo = (id: string | null | undefined): Titulo | null => (id ? (POR_ID.get(id) ?? null) : null);

export const TEMAS = [...new Set(TITULOS.flatMap((t) => t.temas))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

export const aulasDe = (t: Titulo): Aula[] => t.modulos?.flatMap((m) => m.aulas) ?? [];

export const disponivel = (t: Titulo) => t.selo !== 'Em breve';

/** Os mais assistidos (sem os que ainda vão estrear). */
export function emAlta(lista: Titulo[] = TITULOS, quantos = 10): Titulo[] {
  return lista
    .filter(disponivel)
    .sort((a, b) => b.popularidade - a.popularidade)
    .slice(0, quantos);
}

export const TOP_10 = new Set(emAlta().map((t) => t.id));

export function minutosTotais(t: Titulo): number {
  return t.minutos ?? aulasDe(t).reduce((soma, a) => soma + a.minutos, 0);
}

export function formatarMinutos(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return horas ? `${horas}h ${resto}min` : `${resto}min`;
}

/** "3 módulos", "6 aulas" ou "52min", como aparece na capa e nos detalhes. */
export function duracao(t: Titulo): string {
  if (t.tipo === 'palestra') return formatarMinutos(t.minutos ?? 0);
  const modulosDoTitulo = t.modulos ?? [];
  if (modulosDoTitulo.length > 1) return `${modulosDoTitulo.length} módulos`;
  const aulas = aulasDe(t).length;
  return aulas ? `${aulas} aulas` : 'Em breve';
}

export const nomeDoTipo = (t: Titulo) => (t.tipo === 'trilha' ? 'Trilha' : 'Palestra');

/** Pensado para a faixa da pessoa (quem não fez o diagnóstico, como o gestor, não tem faixa). */
export const indicadoPara = (t: Titulo, faixa: Faixa | null | undefined) => !!faixa && t.faixas.includes(faixa);

/** O vídeo de cada aula: a primeira usa o do título; as outras variam, para o mockup não repetir. */
export function videoDaAula(t: Titulo, aula: Aula | null): string | null {
  if (!aula || aula.numero === 1 || !t.video) return t.video;
  const indice = aulasDe(t).findIndex((a) => a.id === aula.id);
  const base = TITULOS.indexOf(t);
  return VIDEOS[(base * 3 + indice) % VIDEOS.length];
}

/** Capa de cada aula: a foto do título com outro enquadramento. */
export function fotoDaAula(t: Titulo, aula: Aula): string {
  const n = aulasDe(t).findIndex((a) => a.id === aula.id);
  const x = (0.25 + (n % 4) * 0.17).toFixed(2);
  const zoom = (1.15 + (n % 3) * 0.25).toFixed(2);
  return `${t.foto}?ar=16:9&crop=focalpoint&fp-x=${x}&fp-y=0.45&fp-z=${zoom}`;
}

/** Títulos parecidos: os que dividem mais temas, depois os mais vistos. */
export function semelhantes(t: Titulo, quantos = 9): Titulo[] {
  return TITULOS.filter((outro) => outro.id !== t.id)
    .map((outro) => ({ outro, comuns: outro.temas.filter((tema) => t.temas.includes(tema)).length }))
    .sort((a, b) => b.comuns - a.comuns || b.outro.popularidade - a.outro.popularidade)
    .slice(0, quantos)
    .map(({ outro }) => outro);
}

/**
 * Completa uma fileira curta com outros títulos (numa ordem que depende do nome da fileira), para
 * nenhuma fileira ficar com a tela vazia à direita.
 */
export function encher(lista: Titulo[], semente: string, quantos = 12): Titulo[] {
  if (lista.length >= quantos) return lista;
  const ja = new Set(lista.map((t) => t.id));
  const resto = TITULOS.filter((t) => !ja.has(t.id) && disponivel(t));
  let giro = [...semente].reduce((soma, c) => soma + c.charCodeAt(0), 0) % Math.max(1, resto.length);
  const extras: Titulo[] = [];
  while (lista.length + extras.length < quantos && extras.length < resto.length) {
    extras.push(resto[giro % resto.length]);
    giro += 1;
  }
  return [...lista, ...extras];
}

/** Tira acentos e caixa, para a busca achar "lideranca" e "Liderança". */
export const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

export function buscar(termo: string): Titulo[] {
  const partes = normalizar(termo).split(/\s+/).filter(Boolean);
  if (!partes.length) return [];
  return TITULOS.filter((t) => {
    const texto = normalizar(
      [t.nome, t.resumo, ...t.temas, ...t.clima, ...t.mentores, ...aulasDe(t).map((a) => a.nome)].join(' '),
    );
    return partes.every((p) => texto.includes(p));
  }).sort((a, b) => b.popularidade - a.popularidade);
}

/** Uma coleção em destaque: a faixa com fundo próprio, nome desenhado, descrição e os títulos. */
export interface Colecao {
  id: string;
  nome: string;
  /** O nome desenhado em duas linhas: a de cima leve, a de baixo grande. */
  nomeDeCima: string;
  nomeDeBaixo: string;
  descricao: string;
  itens: string[];
}

export const COLECOES: Colecao[] = [
  {
    id: 'rota-da-ascensao',
    nome: 'Rota da Ascensão',
    nomeDeCima: 'Rota da',
    nomeDeBaixo: 'Ascensão',
    descricao:
      'Do platô à próxima cadeira: as trilhas e palestras que mais ajudaram líderes como você a voltar a subir. Comece pelo que o seu diagnóstico apontou.',
    itens: [
      'fora-do-plato',
      'visibilidade-sem-vaidade',
      'influencia-sem-cargo',
      'destrave-sua-carreira',
      'a-curva-da-carreira',
      'gestao-para-cima',
      'carreira-nao-e-escada',
      'por-que-bons-lideres-param',
      'primeiros-90-dias',
      'pedir-ajuda-e-estrategia',
      'agenda-de-lider',
      'lideranca-na-era-da-ia',
    ],
  },
];

export const colecao = (id: string | null | undefined) => COLECOES.find((c) => c.id === id) ?? null;

export const titulosDaColecao = (c: Colecao): Titulo[] => c.itens.map(titulo).filter((t): t is Titulo => t !== null);

export interface Aviso {
  titulo: string;
  texto: string;
  quando: string;
}

export const AVISOS: Aviso[] = [
  { titulo: 'destrave-sua-carreira', texto: 'Novo módulo em Destrave a sua carreira: Voltar a subir', quando: 'há 2 dias' },
  { titulo: 'visibilidade-sem-vaidade', texto: 'Indicada para o seu diagnóstico: Visibilidade sem vaidade', quando: 'há 4 dias' },
  { titulo: 'reunioes-que-resolvem', texto: 'Reuniões que resolvem estreia em 15 de dezembro', quando: 'há 1 semana' },
];
