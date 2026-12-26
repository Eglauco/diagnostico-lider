import { PORTAL } from '../compartilhado/nomes';

/** Um assunto da política: sempre as mesmas cinco respostas, na mesma ordem. */
export interface FichaDeDados {
  nome: string;
  oQue: string;
  paraQue: string;
  base: string;
  quanto: string;
  quem: string;
  nota?: string;
}

const PEDIDO = 'O serviço que você pediu.';

/**
 * O que a plataforma guarda. Cada prazo daqui é o que o servidor faz: se um deles mudar no código ou nos Ajustes do Suporte, mude
 * aqui também (README, "Política de privacidade", diz onde está cada um).
 */
export const FICHAS: FichaDeDados[] = [
  {
    nome: 'Diagnóstico de carreira',
    oQue: 'Nome, e-mail, as suas respostas e o resultado. No diagnóstico aberto a todos, também o WhatsApp. No da empresa, o cargo e há quanto tempo você está nele.',
    paraQue:
      'Calcular o resultado, mostrar na tela e mandar o PDF para o seu e-mail. Pelo WhatsApp, a nossa equipe pode falar com você sobre o resultado e sobre os nossos programas.',
    base: `${PEDIDO} Para o contato da equipe, interesse legítimo: é só pedir para parar.`,
    quanto: 'Até você pedir para apagar.',
    quem: 'A nossa equipe. Se uma empresa convidou você, veja também a parte sobre ela, mais abaixo.',
    nota: 'O resultado abre por um link, sem senha. Só mande para quem você quer que veja.',
  },
  {
    nome: 'Conta e perfil',
    oQue: 'Nome, e-mail, senha e os aparelhos conectados. A versão dos Termos de uso que você aceitou, quando e onde (no site ou no aplicativo). A foto, o WhatsApp e o que você conta no perfil são escolha sua.',
    paraQue:
      'Deixar você entrar, manter a conta segura, saber quais Termos valem para você e mostrar o seu perfil aos outros líderes.',
    base: `${PEDIDO} Para a suspensão de uma conta, interesse legítimo.`,
    quanto:
      'Enquanto a conta existir. Sem uso, o site desconecta você em 30 dias, e o aplicativo, em 180.',
    quem: 'Os outros líderes e os mentores veem o nome, a foto e o perfil. O e-mail, o WhatsApp e o aceite dos Termos, só a nossa equipe.',
    nota: 'Se suspendermos uma conta, guardamos também o motivo, a explicação, a data e quem decidiu. A pessoa recebe o motivo por e-mail.',
  },
  {
    nome: 'Aulas, avaliações e certificados',
    oQue: 'O que você assistiu, por quanto tempo, quando e se foi no celular ou no computador. As respostas e as notas das avaliações. Os certificados.',
    paraQue:
      'Continuar de onde você parou, corrigir as avaliações, emitir os certificados e entender o que mais ajuda os líderes.',
    base: `${PEDIDO} Para os números do conjunto, interesse legítimo.`,
    quanto: 'Enquanto a conta existir.',
    quem: 'A nossa equipe. Quem tem o código de um certificado vê o seu nome, o conteúdo e as datas, nunca o e-mail.',
  },
  {
    nome: 'Ranking',
    oQue: 'Nome, foto e pontos.',
    paraQue: 'Mostrar a sua posição entre os líderes.',
    base: 'Interesse legítimo: você esconde o nome quando quiser.',
    quanto: 'Enquanto a conta existir.',
    quem: 'Os outros líderes. Com o nome escondido, eles veem só as iniciais, e a nossa equipe continua vendo o nome.',
  },
  {
    nome: 'Comunidade e perguntas das aulas',
    oQue: 'O que você publica, responde e pergunta, as suas reações, as denúncias (também as de perguntas das aulas) e quem você bloqueia.',
    paraQue:
      'Mostrar a conversa aos outros líderes, levar a sua dúvida ao mentor e cuidar da convivência. Um filtro automático recusa palavras muito ofensivas.',
    base: `${PEDIDO} Para as denúncias e os bloqueios, interesse legítimo.`,
    quanto: 'Até você apagar ou excluir a conta. O bloqueio, até você desbloquear.',
    quem: 'Quem participa da comunidade. Nas perguntas das aulas, você escolhe quem vê o seu nome: ninguém, só o mentor ou todos na aula. De um bloqueio, a nossa equipe vê quem foi bloqueado e quantas vezes, sem ver quem bloqueou.',
    nota: 'Quem denuncia recebe a decisão. Quem foi denunciado nunca fica sabendo por nós quem denunciou. Se algo seu sair do ar, contamos o motivo, e você tem 30 dias para contestar.',
  },
  {
    nome: 'Mensagens entre líderes',
    oQue: 'O texto das mensagens, as reações, os combinados e a hora de cada um.',
    paraQue:
      'Entregar a conversa. Um filtro automático procura ofensas e sinais de golpe, e avisa quem recebe.',
    base: `${PEDIDO} Para o filtro, interesse legítimo.`,
    quanto:
      'Enquanto a conta existir. A mensagem apagada some na hora e fica 14 dias numa área restrita, para o caso de uma denúncia. O que foi denunciado fica até 6 meses depois da decisão, ou 3 anos nos casos graves.',
    quem: 'Você e a outra pessoa. A nossa equipe lê só o que foi marcado numa denúncia, e cada leitura fica registrada.',
    nota: 'As mensagens ficam cifradas no nosso servidor, e a chave fica com a gente. Um juiz pode mandar entregar uma conversa.',
  },
  {
    nome: 'Loja',
    oQue: 'Os pedidos e, quando há entrega, o nome e o endereço.',
    paraQue: 'Entregar o que você pediu.',
    base: PEDIDO,
    quanto:
      'O endereço sai do pedido 90 dias depois da conclusão. Os pedidos, quando você exclui a conta.',
    quem: 'A nossa equipe e quem faz a entrega.',
  },
  {
    nome: 'Suporte',
    oQue: 'A conversa, as imagens que você manda, a sua nota, o modelo do aparelho e a tela em que você estava.',
    paraQue: 'Resolver o seu pedido e servir de comprovante, para você e para nós.',
    base: `${PEDIDO} Depois dele, a defesa de direitos, seus e nossos.`,
    quanto: 'A conversa, 5 anos. As imagens, 6 meses.',
    quem: 'A nossa equipe.',
    nota: 'Não mande senhas, dados de cartão nem informações de saúde.',
  },
  {
    nome: 'Avisos e e-mails',
    oQue: 'Dos avisos no celular, o código do aparelho, o sistema, a versão e o fuso horário. Dos e-mails, o endereço, o assunto e se chegou.',
    paraQue:
      'Avisar você do que escolheu, mandar códigos e resultados, e não insistir em quem não recebe.',
    base: `${PEDIDO} No celular, com a sua permissão.`,
    quanto:
      'O código do aparelho sai 90 dias depois de você desligar os avisos. O registro dos e-mails, quando você pedir.',
    quem: 'As empresas que fazem a entrega. O texto de uma mensagem só vai no aviso do celular se você ligar essa opção.',
  },
  {
    nome: 'Registro de acesso',
    oQue: 'A conta, o endereço de internet (IP), a data e a hora.',
    paraQue: 'Cumprir o Marco Civil da Internet e proteger as contas.',
    base: 'Obrigação legal.',
    quanto: '6 meses, mesmo se você excluir a conta antes.',
    quem: 'Só uma autoridade, com a ordem de um juiz.',
  },
];

/** O resumo do alto: cada frase leva à parte que a explica. */
export const RESUMO = [
  {
    para: 'dados',
    texto:
      'Usamos os seus dados para a plataforma funcionar: o diagnóstico, a conta, as aulas, a comunidade e o atendimento.',
  },
  { para: 'nao-fazemos', texto: 'Não vendemos os seus dados e não mostramos anúncios.' },
  {
    para: 'empresa',
    texto: `Se uma empresa convidou você, ela acompanha a sua participação no diagnóstico, e não o que você faz ${PORTAL.no}.`,
  },
  {
    para: 'quem-ve',
    texto:
      'A nossa equipe não lê as suas conversas com outros líderes. Se houver uma denúncia, lê só o que foi marcado nela.',
  },
  {
    para: 'fora-do-brasil',
    texto: 'Os dados da plataforma ficam em servidores nos Estados Unidos.',
  },
  { para: 'cookies', texto: 'Só usamos os cookies necessários.' },
  {
    para: 'direitos',
    texto: 'Você pode ver, corrigir e apagar os seus dados. A resposta sai em até 15 dias.',
  },
];

export const INDICE = [
  { id: 'quem-cuida', nome: 'Quem cuida dos seus dados?' },
  { id: 'dados', nome: 'Quais dados usamos, para quê e por quanto tempo?' },
  { id: 'quem-ve', nome: 'Quem vê o quê?' },
  { id: 'empresa', nome: 'Uma empresa convidou você?' },
  { id: 'nao-fazemos', nome: 'O que não fazemos' },
  { id: 'com-quem', nome: 'Com quem compartilhamos?' },
  { id: 'fora-do-brasil', nome: 'Os seus dados saem do Brasil?' },
  { id: 'direitos', nome: 'Quais são os seus direitos?' },
  { id: 'excluir-conta', nome: 'Como excluir a conta?' },
  { id: 'resultado', nome: 'Como o resultado do diagnóstico é calculado?' },
  { id: 'cookies', nome: 'Usamos cookies?' },
  { id: 'seguranca', nome: 'Como protegemos os seus dados?' },
  { id: 'idade', nome: 'Quem pode usar a plataforma?' },
  { id: 'mudancas', nome: 'E se esta política mudar?' },
  { id: 'contato', nome: 'Fale com a gente' },
];

export const QUEM_VE = [
  {
    quem: 'Os outros líderes',
    oQue: 'O seu nome, a foto, o perfil, o que você publica na comunidade e a sua posição no ranking.',
  },
  {
    quem: 'Os mentores',
    oQue: 'O mesmo que os outros líderes, e as perguntas das aulas deles. O seu nome na pergunta, só se você escolher.',
  },
  {
    quem: 'A nossa equipe',
    oQue: 'O cadastro, o progresso, as notas, o resultado do diagnóstico, os pedidos e as conversas com o Suporte. Das mensagens entre líderes, só o que foi marcado numa denúncia. Dos bloqueios, quem foi bloqueado e quantas vezes, sem ver quem bloqueou.',
  },
  { quem: 'Quem tem o link do seu resultado', oQue: 'O seu diagnóstico. O link não pede senha.' },
  { quem: 'Quem tem o código do seu certificado', oQue: 'O seu nome, o conteúdo e as datas.' },
  { quem: 'Uma autoridade', oQue: 'O que a lei ou um juiz mandar entregar.' },
];

export const NAO_FAZEMOS = [
  'Não vendemos os seus dados.',
  'Não mostramos anúncios, nem usamos cookies de publicidade ou de medição.',
  'Não mandamos o que você escreve para ferramentas de inteligência artificial.',
  'Não pedimos a sua localização, os seus contatos nem o microfone.',
  'Não pedimos dados do seu cartão.',
  'Não pedimos dados sobre saúde, religião ou opinião política. Evite escrever isso nas conversas e no Suporte.',
];

export const FORNECEDORES = [
  {
    nome: 'Railway',
    faz: 'Hospeda o diagnóstico, o portal, o servidor do aplicativo, o banco de dados e os arquivos.',
    recebe: 'tudo o que está nas fichas desta página.',
    onde: 'nos Estados Unidos',
  },
  {
    nome: 'Turbo Cloud',
    faz: 'Hospeda a página inicial, esta política, os Termos de uso, a página de suporte e o nosso e-mail de contato.',
    recebe:
      'o seu IP, quando você abre uma dessas páginas, e o que você escreve para o nosso e-mail.',
    onde: 'no Brasil, e as nossas respostas podem passar por um serviço nos Estados Unidos',
  },
  {
    nome: 'Resend',
    faz: 'Entrega os e-mails.',
    recebe: 'o seu e-mail e o que vai nele, como o PDF do diagnóstico.',
    onde: 'nos Estados Unidos',
  },
  {
    nome: 'Vimeo',
    faz: 'Toca os vídeos.',
    recebe:
      'o seu IP e dados do aparelho, quando você abre uma aula. O Vimeo decide sobre esses dados pelas regras dele.',
    onde: 'nos Estados Unidos',
  },
  {
    nome: 'Expo, Google e Apple',
    faz: 'Entregam os avisos no celular.',
    recebe: 'o código do aparelho e o texto do aviso.',
    onde: 'nos Estados Unidos',
  },
  {
    nome: 'ViaCEP',
    faz: 'Completa o endereço na Loja.',
    recebe: 'o CEP que você digita e o seu IP.',
    onde: null,
  },
  {
    nome: 'Quem entrega os itens da Loja',
    faz: 'Leva o pedido até você.',
    recebe: 'o seu nome e o endereço.',
    onde: null,
  },
  {
    nome: 'Quem desenvolve e mantém a plataforma',
    faz: 'Corrige problemas e cuida do sistema, seguindo as nossas instruções.',
    recebe: 'o que for preciso para isso.',
    onde: null,
  },
];

export const DIREITOS = [
  'saber se usamos os seus dados e receber uma cópia deles;',
  'corrigir o que estiver errado ou desatualizado;',
  'pedir para apagar, bloquear ou tornar anônimo o que for demais ou estiver fora da lei;',
  'levar os seus dados para outro serviço;',
  'saber com quem compartilhamos;',
  'dizer não a um uso, como o nome no ranking ou o contato da equipe;',
  'voltar atrás numa permissão, como a dos avisos no celular;',
  'pedir que uma pessoa reveja um resultado calculado pelo sistema.',
];

export const SAI_COM_A_CONTA = [
  'o progresso, as notas e os certificados, que deixam de valer;',
  'os pontos, os créditos e os pedidos da Loja;',
  'o perfil, a foto e o que você publicou na comunidade;',
  'as mensagens, que somem também para quem recebeu;',
  'as conversas com o Suporte e as imagens que você mandou.',
];

export const FICA_DEPOIS_DA_CONTA = [
  { oQue: 'O registro de acesso', porQue: 'por 6 meses, porque a lei manda.' },
  {
    oQue: 'O texto das mensagens',
    porQue:
      'por 30 dias, numa área restrita, para o caso de uma denúncia. O que já foi denunciado segue o prazo da denúncia.',
  },
  { oQue: 'Os números dos atendimentos', porQue: 'como a hora e a nota, sem o seu nome.' },
  {
    oQue: 'O diagnóstico e o registro dos e-mails',
    porQue: 'porque não fazem parte da conta. Escreva para nós e eles também saem.',
  },
];

/** O que o player do Vimeo cria com dnt=1, segundo a lista dele, conferida em 24/12/2026. */
export const COOKIES = [
  {
    nome: 'ACESSO_PORTAL',
    paraQue: `Mantém você conectado ${PORTAL.no}.`,
    quanto: '30 dias desde o último uso',
  },
  {
    nome: 'XSRF-TOKEN',
    paraQue: 'Impede que outro site envie algo em seu nome.',
    quanto: 'até fechar o navegador',
  },
  {
    nome: '__cf_bm, _cfuvid, cf_clearance e player_clearance',
    paraQue: 'São do Vimeo e protegem os vídeos contra robôs. Só entram quando você abre uma aula.',
    quanto: 'de 30 minutos a 1 ano',
  },
];
