import { PLANO_NOS_APPS, PLANOS_NO_AR } from '../compartilhado/planos';
import { DATA_DOS_TERMOS } from '../compartilhado/termos';

/** As partes, na ordem. O número de cada título sai daqui: uma parte nova no meio muda os números (e as citações) sozinha. */
export const PARTES = [
  { id: 'quem-oferece', nome: 'Quem oferece este serviço?' },
  { id: 'o-que-e', nome: 'O que você encontra aqui?' },
  { id: 'idade', nome: 'Quem pode usar?' },
  { id: 'conta', nome: 'A sua conta' },
  ...(PLANOS_NO_AR ? ([{ id: 'planos', nome: 'O plano gratuito e o plano pago' }] as const) : []),
  { id: 'privacidade', nome: 'E os seus dados?' },
  { id: 'comunidade', nome: 'As regras da comunidade' },
  { id: 'mensagens', nome: 'As mensagens entre líderes' },
  { id: 'denunciar', nome: 'Como denunciar' },
  { id: 'decisoes', nome: 'O que a equipe pode fazer, e como contestar' },
  { id: 'transparencia', nome: 'Anúncios e relatórios' },
  { id: 'aulas', nome: 'As aulas e os materiais' },
  { id: 'o-que-voce-publica', nome: 'O que você publica' },
  { id: 'pontos', nome: 'Pontos, ranking e créditos' },
  { id: 'certificados', nome: 'Certificados' },
  { id: 'suporte', nome: 'Suporte' },
  { id: 'responsabilidade', nome: 'Falhas e responsabilidade' },
  { id: 'sair', nome: 'Sair e encerrar' },
  { id: 'mudancas', nome: 'E se estes Termos mudarem?' },
  { id: 'lojas', nome: 'A Apple e o Google' },
  { id: 'lei', nome: 'Que lei vale, e onde reclamar?' },
  { id: 'contato', nome: 'Fale com a gente' },
] as const;

export type Parte = (typeof PARTES)[number]['id'];

/** O resumo do alto, com os limites à vista: cada frase leva à parte que a explica. */
export const RESUMO: { para: Parte; texto: string }[] = [
  { para: 'idade', texto: 'Só para maiores de 18 anos.' },
  PLANOS_NO_AR
    ? {
        para: 'planos',
        texto: 'A conta é gratuita. O plano pago é escolha sua, e você cancela quando quiser.',
      }
    : {
        para: 'o-que-e',
        texto:
          'É gratuito. Se um dia algo for pago, avisamos antes, e ninguém é cobrado sem pedir.',
      },
  {
    para: 'comunidade',
    texto: 'Respeito é obrigatório. Não toleramos ofensa, assédio nem discriminação.',
  },
  { para: 'o-que-voce-publica', texto: 'O que você publica continua sendo seu.' },
  {
    para: 'denunciar',
    texto: 'Qualquer pessoa pode denunciar, com ou sem conta. A equipe revê em até 24 horas.',
  },
  {
    para: 'decisoes',
    texto: 'Se algo seu sair do ar, contamos o motivo, e você tem 30 dias para contestar.',
  },
  { para: 'pontos', texto: 'Os créditos da Loja não são dinheiro.' },
  { para: 'sair', texto: 'Você pode excluir a conta quando quiser, sem custo.' },
];

/** Um parágrafo que começa em negrito. */
interface Paragrafo {
  comeco: string;
  texto: string;
}

export const QUANTO_CUSTA: Paragrafo = PLANOS_NO_AR
  ? {
      comeco: 'A conta é gratuita.',
      texto:
        'Quem quiser abrir todos os conteúdos assina o plano pago, e nada é cobrado sem você pedir.',
    }
  : {
      comeco: 'É gratuito.',
      texto: 'Se um dia algo passar a ser pago, avisamos antes, e nada é cobrado sem você pedir.',
    };

/**
 * O plano pago, a partir do dia em que ele é público (PLANOS_NO_AR). Cada frase diz o que o servidor faz (planos/, no README): mudou um
 * prazo ou uma regra lá, mude aqui, com uma versão nova dos Termos. O que é só da App Store e do Google Play entra quando o app também
 * vender (PLANO_NOS_APPS).
 */
export const DO_PLANO: Paragrafo[] = PLANOS_NO_AR
  ? [
      {
        comeco: 'A conta é gratuita, sem prazo para acabar.',
        texto:
          'Com ela, você usa a comunidade, as mensagens, o ranking, a Loja e o Suporte, e assiste aos conteúdos abertos, do começo ao fim.',
      },
      {
        comeco: 'O plano pago abre todos os conteúdos,',
        texto:
          'com as aulas, os materiais, as avaliações e os certificados deles. A página dos planos mostra o que cada um tem e o preço, antes de você assinar.',
      },
      {
        comeco: 'A assinatura é da sua conta, e não do aparelho.',
        texto:
          'Entre com o mesmo e-mail no computador, no iPhone ou no Android, e tudo abre em todos.',
      },
      {
        comeco: 'Você só paga se quiser.',
        texto: `A assinatura renova sozinha todo mês, até você cancelar, sem prazo mínimo e sem multa. ${
          PLANO_NOS_APPS
            ? 'No site, você vê o valor inteiro e autoriza essa renovação numa caixa própria. No aplicativo, quem cobra é a App Store ou o Google Play, e você confirma na tela deles.'
            : 'Antes de pagar, você vê o valor inteiro e autoriza essa renovação numa caixa própria.'
        }`,
      },
      {
        comeco: 'Lembramos você antes de cada renovação,',
        texto: 'alguns dias antes, por e-mail, com o valor e o caminho para cancelar.',
      },
      {
        comeco: 'Cancelar é na hora,',
        texto: `em Meu plano, sem falar com ninguém, e você recebe um protocolo. Tudo continua aberto até o fim do período que você já pagou.${
          PLANO_NOS_APPS
            ? ' Quem assinou pelo iPhone cancela em Ajustes: toque no seu nome e em Assinaturas.'
            : ''
        }`,
      },
      {
        comeco: 'Mudou de ideia? Você tem 7 dias.',
        texto: `Desista pela mesma tela, e devolvemos tudo, pela mesma forma de pagamento.${
          PLANO_NOS_APPS
            ? ' Na App Store, quem devolve é a Apple, em reportaproblem.apple.com.'
            : ''
        } Se precisar de ajuda, fale com o Suporte.`,
      },
      {
        comeco: 'Se um pagamento não passar,',
        texto:
          'avisamos até quando você pode acertar, e até lá tudo continua aberto. Depois, os conteúdos do plano ficam em pausa, e a assinatura termina se ele não for feito em 30 dias. Não há multa nem juros, e o seu progresso fica guardado.',
      },
      {
        comeco: 'O preço que você aceitou é o seu.',
        texto:
          'Um preço novo vale só para quem assinar depois dele. Se um dia precisarmos mudar o seu, avisamos pelo menos 30 dias antes e pedimos o seu aceite.',
      },
      {
        comeco: 'O que você já começou, você termina.',
        texto:
          'Se um conteúdo aberto passar para o plano pago, quem já estava assistindo vai até o fim de graça.',
      },
      {
        comeco: 'Os certificados são seus,',
        texto:
          'mesmo depois que a assinatura termina. Assinar não dá pontos nem créditos: eles vêm do estudo.',
      },
      {
        comeco: 'Um presente nunca vira cobrança.',
        texto:
          'Se a equipe abrir o plano para você, ele termina no dia combinado, e você não precisa fazer nada.',
      },
      {
        comeco: 'Se a sua conta sair ou for suspensa,',
        texto: `paramos de cobrar a assinatura.${
          PLANO_NOS_APPS
            ? ' A do iPhone, só você pode cancelar: faça isso antes de excluir a conta.'
            : ''
        } Se um dia o serviço acabar, devolvemos os dias pagos que faltarem.`,
      },
    ]
  : [];

/**
 * A classificação indicativa do aplicativo no Brasil, que a Portaria MJSP 1.048/2025 pede nos Termos. Sai do questionário das lojas
 * ("A16") e, enquanto estiver vazia, a página só diz onde ela aparece. Os motivos: "interação entre usuários".
 */
export const CLASSIFICACAO = { faixa: '', motivos: '' };

/**
 * Versão nova, com a data em que passa a valer, no alto da lista (e em compartilhado/termos.ts). As antigas continuam na página. Uma
 * mudança que não mexe com os direitos da pessoa entra só aqui, e ninguém precisa aceitar de novo.
 */
export const VERSOES = [
  ...(PLANOS_NO_AR
    ? [
        {
          data: DATA_DOS_TERMOS,
          oQueMudou:
            'Contamos como funciona o plano pago: o que ele abre, a cobrança, o cancelamento e o dinheiro de volta. A conta gratuita continua.',
        },
      ]
    : []),
  {
    data: '30 de dezembro de 2026',
    oQueMudou:
      'O diagnóstico de carreira saiu da lista do que você encontra aqui. Os seus direitos não mudaram, e não é preciso aceitar de novo.',
  },
  { data: '27 de dezembro de 2026', oQueMudou: 'Primeira versão.' },
];
