import { DATA_DOS_TERMOS } from '../compartilhado/termos';

/** As partes, na ordem. O número de cada título sai daqui: uma parte nova no meio muda os números (e as citações) sozinha. */
export const PARTES = [
  { id: 'quem-oferece', nome: 'Quem oferece este serviço?' },
  { id: 'o-que-e', nome: 'O que você encontra aqui?' },
  { id: 'idade', nome: 'Quem pode usar?' },
  { id: 'conta', nome: 'A sua conta' },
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
  {
    para: 'o-que-e',
    texto: 'É gratuito. Se um dia algo for pago, avisamos antes, e ninguém é cobrado sem pedir.',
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

/**
 * A classificação indicativa do aplicativo no Brasil, que a Portaria MJSP 1.048/2025 pede nos Termos. Sai do questionário das lojas
 * ("A16") e, enquanto estiver vazia, a página só diz onde ela aparece. Os motivos: "interação entre usuários".
 */
export const CLASSIFICACAO = { faixa: '', motivos: '' };

/** Versão nova, com a data em que passa a valer, no alto da lista (e em compartilhado/termos.ts). As antigas continuam na página. */
export const VERSOES = [{ data: DATA_DOS_TERMOS, oQueMudou: 'Primeira versão.' }];
