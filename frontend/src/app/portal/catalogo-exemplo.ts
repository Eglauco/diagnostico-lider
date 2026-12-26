import { Categoria, Colecao, Modulo, Titulo } from './catalogo';

/**
 * O catálogo de exemplo do Portal do Líder: conteúdos inventados (trilhas e palestras) para desenhar as telas.
 * Nenhuma imagem de fora (regra do projeto: toda imagem fica na S3): a capa de cada um é a do conteúdo
 * publicado com o mesmo id, quando há (fotoDoExemplo); os trailers são vídeos de exemplo do Vimeo. Os
 * mentores, menos o Alê Prates, são nomes de exemplo. Não aparece mais no portal (que mostra o que o
 * painel publica): o painel do RH ainda o usa nos números de exemplo, e o painel de conteúdos o traz
 * para o banco como rascunho ("Trazer o catálogo de exemplo").
 */

/** Os trailers: vídeos de exemplo no Vimeo (os mesmos das aulas de exemplo). */
const VIDEO = {
  reuniaoDeTerno: '85927282',
  mesaVistaDeCima: '86126020',
  timeNaMesa: '343058726',
  apertoDeMao: '99242101',
  apresentaNaMesa: '112712949',
  escritorio: '79899786',
  quadro: '85927282',
  teclado: '86126020',
  apresentacao: '343058726',
  quadroBranco: '99242101',
  mentoria: '112712949',
};

/** A capa de um conteúdo de exemplo: a do conteúdo publicado com o mesmo id (o Desenvolvimento do painel registra). */
export const fotoDoExemplo = (id: string) => `arquivo:exemplo-${id}`;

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

/** As duas categorias do exemplo, como o painel cria (as trilhas com módulos; as palestras, um vídeo só). */
export const CATEGORIAS_DE_EXEMPLO: Categoria[] = [
  { id: 'trilhas', nome: 'Trilha', plural: 'Trilhas', descricao: '', pontos: 200, noMenu: true },
  { id: 'palestras', nome: 'Palestra', plural: 'Palestras', descricao: '', pontos: 30, noMenu: true },
];

export const TITULOS_DE_EXEMPLO: Titulo[] = [
  {
    id: 'destrave-sua-carreira',
    categoria: 'trilhas',
    nome: 'Destrave a sua carreira',
    resumo:
      'Você entrega, o time confia em você e mesmo assim a carreira não anda. Em três módulos, o Alê Prates mostra onde a curva trava e o que fazer em cada fase para voltar a subir.',
    foto: fotoDoExemplo('trilhas'),
    video: { vimeo: VIDEO.timeNaMesa },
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
    categoria: 'trilhas',
    nome: 'Fora do platô',
    resumo:
      'Para quem já é bom no que faz e parou de crescer. Como mapear as apostas da empresa, escolher onde jogar e trocar esforço por posicionamento.',
    foto: fotoDoExemplo('fora-do-plato'),
    video: { vimeo: VIDEO.escritorio },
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
    categoria: 'trilhas',
    nome: 'Visibilidade sem vaidade',
    resumo:
      'O trabalho bom que ninguém vê não conta na promoção. Como mostrar resultado sem parecer que está se promovendo, na reunião, no e-mail e no corredor.',
    foto: fotoDoExemplo('visibilidade-sem-vaidade'),
    video: { vimeo: VIDEO.apresentacao },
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
    categoria: 'trilhas',
    nome: 'Conversas difíceis',
    resumo:
      'Desempenho abaixo do esperado, conflito no time, um não para o seu chefe. Roteiros práticos para as conversas que todo líder adia.',
    foto: fotoDoExemplo('conversas-dificeis'),
    video: { vimeo: VIDEO.reuniaoDeTerno },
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
    categoria: 'trilhas',
    nome: 'O líder que forma líderes',
    resumo:
      'Sucessão não é plano de RH: é o que libera você para a próxima cadeira. Como identificar, desenvolver e dar palco para quem vem depois.',
    foto: fotoDoExemplo('lider-que-forma-lideres'),
    video: { vimeo: VIDEO.mentoria },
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
    categoria: 'trilhas',
    nome: 'Feedback que move',
    resumo:
      'Elogio genérico não ensina e crítica sem contexto só machuca. Um jeito simples de dar e pedir feedback toda semana.',
    foto: fotoDoExemplo('feedback-que-move'),
    video: { vimeo: VIDEO.apresentaNaMesa },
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
    categoria: 'trilhas',
    nome: 'A agenda do líder',
    resumo:
      'Se a sua semana é só reunião e urgência, não sobra tempo para liderar. Como proteger as horas que fazem a sua carreira andar.',
    foto: fotoDoExemplo('agenda-de-lider'),
    video: { vimeo: VIDEO.teclado },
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
    categoria: 'trilhas',
    nome: 'Liderar a distância',
    resumo:
      'Time híbrido pede outro jeito de acompanhar, reconhecer e decidir. Rituais e combinados para quem lidera gente que não vê todo dia.',
    foto: fotoDoExemplo('liderar-a-distancia'),
    video: { vimeo: VIDEO.mesaVistaDeCima },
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
    categoria: 'trilhas',
    nome: 'Os primeiros 90 dias',
    resumo:
      'Assumiu uma área nova? O que fazer no primeiro mês, quem ouvir antes de mudar e como mostrar resultado rápido sem atropelar o time.',
    foto: fotoDoExemplo('primeiros-90-dias'),
    video: { vimeo: VIDEO.apertoDeMao },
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
    categoria: 'trilhas',
    nome: 'Influência sem cargo',
    resumo:
      'As decisões que mudam a sua carreira acontecem em salas onde você ainda não está. Como construir aliados e ser chamado para elas.',
    foto: fotoDoExemplo('influencia-sem-cargo'),
    video: { vimeo: VIDEO.quadro },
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
    categoria: 'trilhas',
    nome: 'Decisões sob pressão',
    resumo:
      'Pouca informação, prazo curto e gente esperando. Um método para decidir rápido, explicar bem e corrigir a rota sem perder a confiança do time.',
    foto: fotoDoExemplo('decisoes-sob-pressao'),
    video: { vimeo: VIDEO.quadroBranco },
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
    categoria: 'trilhas',
    nome: 'Do técnico ao gestor',
    resumo:
      'Você foi promovido por ser o melhor técnico e agora precisa fazer outros entregarem. O que largar, o que aprender e como não virar o gargalo do time.',
    foto: fotoDoExemplo('do-tecnico-ao-gestor'),
    video: { vimeo: VIDEO.apresentaNaMesa },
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
    categoria: 'trilhas',
    nome: 'Reuniões que resolvem',
    resumo:
      'Pauta, decisão e dono para cada tarefa. O método para fazer reuniões mais curtas que terminam com algo resolvido.',
    foto: fotoDoExemplo('reunioes-que-resolvem'),
    video: { vimeo: VIDEO.mesaVistaDeCima },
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
    categoria: 'trilhas',
    nome: 'Cultura de alta performance',
    resumo:
      'Metas claras, conversas francas e reconhecimento justo. Como construir um time que entrega muito sem adoecer.',
    foto: fotoDoExemplo('cultura-de-alta-performance'),
    video: { vimeo: VIDEO.escritorio },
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
    categoria: 'palestras',
    nome: 'A curva da carreira',
    resumo:
      'Toda carreira de liderança desenha uma curva: sobe, achata e, se nada mudar, desce. O Alê Prates mostra em que ponto a maioria trava e o que separa quem volta a subir.',
    foto: fotoDoExemplo('a-curva-da-carreira'),
    video: { vimeo: VIDEO.quadroBranco },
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
    categoria: 'palestras',
    nome: 'Por que bons líderes param de crescer',
    resumo:
      'Eles entregam, o time gosta deles e a empresa confia. Mesmo assim, param. Os cinco motivos mais comuns e como sair de cada um.',
    foto: fotoDoExemplo('por-que-bons-lideres-param'),
    video: { vimeo: VIDEO.apresentacao },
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
    categoria: 'palestras',
    nome: 'O preço do silêncio',
    resumo:
      'O que o líder deixa de dizer vira ruído, retrabalho e gente boa pedindo para sair. Como transformar silêncio em conversa.',
    foto: fotoDoExemplo('o-preco-do-silencio'),
    video: { vimeo: VIDEO.reuniaoDeTerno },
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
    categoria: 'palestras',
    nome: 'Liderança na era da IA',
    resumo:
      'A inteligência artificial muda o trabalho do time e o seu. O que o líder precisa aprender agora para continuar relevante.',
    foto: fotoDoExemplo('lideranca-na-era-da-ia'),
    video: { vimeo: VIDEO.quadro },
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
    categoria: 'palestras',
    nome: 'Carreira não é escada',
    resumo:
      'Nem todo passo é para cima, e alguns movimentos laterais aceleram a carreira. Como pensar a carreira como um mapa.',
    foto: fotoDoExemplo('carreira-nao-e-escada'),
    video: { vimeo: VIDEO.mentoria },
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
    categoria: 'palestras',
    nome: 'Equipes que confiam',
    resumo:
      'Times com confiança erram menos e entregam mais. O que o líder faz, todo dia, para construir isso.',
    foto: fotoDoExemplo('equipes-que-confiam'),
    video: { vimeo: VIDEO.timeNaMesa },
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
    categoria: 'palestras',
    nome: 'Pedir ajuda é estratégia',
    resumo:
      'Líderes que pedem ajuda crescem mais rápido. Como pedir do jeito certo, para as pessoas certas.',
    foto: fotoDoExemplo('pedir-ajuda-e-estrategia'),
    video: { vimeo: VIDEO.mentoria },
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
    categoria: 'palestras',
    nome: 'Gestão para cima',
    resumo:
      'A relação com o seu chefe também se lidera. Como alinhar expectativas, levar problemas e ganhar autonomia.',
    foto: fotoDoExemplo('gestao-para-cima'),
    video: { vimeo: VIDEO.apertoDeMao },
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
    categoria: 'palestras',
    nome: 'Energia para liderar',
    resumo:
      'Liderar cansa. Hábitos simples para manter a energia e a cabeça boa nas semanas mais pesadas.',
    foto: fotoDoExemplo('energia-para-liderar'),
    video: { vimeo: VIDEO.teclado },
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

const POR_ID = new Map(TITULOS_DE_EXEMPLO.map((t) => [t.id, t]));

export const tituloDeExemplo = (id: string | null | undefined): Titulo | null => (id ? (POR_ID.get(id) ?? null) : null);

/**
 * As dimensões do diagnóstico e os temas de exemplo que trabalham cada uma (como a aba Temas do painel
 * começou): os números de exemplo do painel do RH somam o tempo de estudo por dimensão com eles.
 */
export const TEMAS_DA_DIMENSAO: Record<string, string[]> = {
  Direção: ['Carreira', 'Estratégia'],
  Desenvolvimento: ['Autoconhecimento', 'Gestão de pessoas', 'Produtividade'],
  Visibilidade: ['Visibilidade', 'Influência', 'Comunicação'],
};

/** Uma coleção em destaque de exemplo: a faixa com fundo próprio, nome desenhado e os títulos. */
export const COLECOES_DE_EXEMPLO: Colecao[] = [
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
