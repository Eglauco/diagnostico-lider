import { Component, computed, input } from '@angular/core';

/** Um ícone: traços (contorno) e/ou partes cheias, numa grade de 24×24. */
interface Desenho {
  tracos?: string[];
  cheios?: string[];
  /** Texto no meio (o "10" de voltar e avançar). */
  texto?: string;
  girar?: number;
}

const ALTO_FALANTE = 'M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z';
const POLEGAR = [
  'M7.5 10.5v9h-3v-9z',
  'M7.5 19.5h8.6a2 2 0 0 0 2-1.6l1.2-5.6a2 2 0 0 0-2-2.4h-4.1l.7-3.4a1.8 1.8 0 0 0-3.3-1.3L7.5 10.5',
];

const DESENHOS = {
  play: { cheios: ['M7 4.8v14.4c0 .5.6.8 1 .5l11.3-7.2a.6.6 0 0 0 0-1L8 4.3c-.4-.3-1 0-1 .5z'] },
  pausa: { cheios: ['M6.5 4.5h3.6v15H6.5z', 'M13.9 4.5h3.6v15h-3.6z'] },
  mais: { tracos: ['M12 5v14', 'M5 12h14'] },
  ok: { tracos: ['M5 12.5l4.5 4.5L19 7.5'] },
  polegar: { tracos: POLEGAR },
  'polegar-baixo': { tracos: POLEGAR, girar: 180 },
  coracao: {
    tracos: [
      'M12 19.6s-7.6-4.6-7.6-10.1A4.2 4.2 0 0 1 12 7.1a4.2 4.2 0 0 1 7.6 2.4c0 5.5-7.6 10.1-7.6 10.1z',
    ],
  },
  'seta-baixo': { tracos: ['M6 9.5l6 6 6-6'] },
  'seta-cima': { tracos: ['M6 14.5l6-6 6 6'] },
  'seta-direita': { tracos: ['M9.5 5.5l6.5 6.5-6.5 6.5'] },
  'seta-esquerda': { tracos: ['M14.5 5.5L8 12l6.5 6.5'] },
  triangulo: { cheios: ['M7 10l5 5 5-5z'] },
  busca: { tracos: ['M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M15 15l5 5'] },
  sino: { tracos: ['M6.5 16.5v-5a5.5 5.5 0 0 1 11 0v5l1.5 2h-14z', 'M10 20.5a2 2 0 0 0 4 0'] },
  /** Os três pontos das ações de um aviso e os controles das preferências. */
  reticencias: {
    cheios: [
      'M7 12a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0z',
      'M13.7 12a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0z',
      'M20.4 12a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0z',
    ],
  },
  ajustes: { tracos: ['M4 7h9', 'M17 7h3', 'M15 5v4', 'M4 17h3', 'M11 17h9', 'M9 15v4'] },
  som: {
    cheios: [ALTO_FALANTE],
    tracos: ['M15.5 9.2a4 4 0 0 1 0 5.6', 'M18.2 6.6a7.6 7.6 0 0 1 0 10.8'],
  },
  mudo: { cheios: [ALTO_FALANTE], tracos: ['M16 9.5l5 5', 'M21 9.5l-5 5'] },
  'de-novo': { tracos: ['M5.5 12a6.5 6.5 0 1 0 2-4.7', 'M5.5 4.5v3.8h3.8'] },
  voltar: { tracos: ['M19.5 12h-15', 'M10.5 6l-6 6 6 6'] },
  bandeira: { tracos: ['M6 20.5V4', 'M6 4.5h11l-2.4 4 2.4 4H6'] },
  recuar: { tracos: ['M6 12a6 6 0 1 0 1.8-4.3', 'M7.8 4.4v3.3h3.3'], texto: '10' },
  avancar: { tracos: ['M18 12a6 6 0 1 1-1.8-4.3', 'M16.2 4.4v3.3h-3.3'], texto: '10' },
  proxima: {
    cheios: ['M5.5 5.2v13.6c0 .4.5.7.8.4l8.6-6.8a.5.5 0 0 0 0-.8L6.3 4.8c-.3-.3-.8 0-.8.4z'],
    tracos: ['M18.5 5v14'],
  },
  aulas: { tracos: ['M3.5 8.5h13v11h-13z', 'M7 5h13.5v11'] },
  legendas: { tracos: ['M3.5 5.5h17v13h-17z', 'M7 11h4', 'M13 11h4', 'M7 14.5h7'] },
  velocidade: { tracos: ['M4.6 17.5a8.5 8.5 0 1 1 14.8 0', 'M12 13.5l3.5-4'] },
  'tela-cheia': { tracos: ['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5'] },
  'sair-tela-cheia': { tracos: ['M9 4v5H4', 'M20 9h-5V4', 'M15 20v-5h5', 'M4 15h5v5'] },
  fechar: { tracos: ['M6 6l12 12', 'M18 6L6 18'] },
  info: { tracos: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M12 11v5.5', 'M12 7.8v.2'] },
  alerta: {
    tracos: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M12 7.5V13', 'M12 16.2v.2'],
  },
  olho: {
    tracos: [
      'M2.8 12s3.4-6.3 9.2-6.3 9.2 6.3 9.2 6.3-3.4 6.3-9.2 6.3S2.8 12 2.8 12z',
      'M12 9.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z',
    ],
  },
  'olho-fechado': {
    tracos: [
      'M2.8 12s3.4-6.3 9.2-6.3 9.2 6.3 9.2 6.3-3.4 6.3-9.2 6.3S2.8 12 2.8 12z',
      'M12 9.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z',
      'M4.5 4.5l15 15',
    ],
  },
  cadeado: { tracos: ['M6 10.5h12v9.5H6z', 'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5'] },
  /** O dos conteúdos para assinantes: cheio, para se ler em 12 px sobre uma foto. */
  'cadeado-cheio': {
    cheios: [
      'M6.6 10h10.8a1.7 1.7 0 0 1 1.7 1.7v7.1a1.7 1.7 0 0 1-1.7 1.7H6.6a1.7 1.7 0 0 1-1.7-1.7v-7.1A1.7 1.7 0 0 1 6.6 10z',
    ],
    tracos: ['M8.1 10.5V7.9a3.9 3.9 0 0 1 7.8 0v2.6'],
  },
  /** O plano e o que se paga por ele. */
  cartao: { tracos: ['M3.5 6h17v12h-17z', 'M3.5 10h17', 'M7 14.5h3.5'] },
  envelope: { tracos: ['M3.5 6h17v12h-17z', 'M4 6.5l8 6.5 8-6.5'] },
  baixar: { tracos: ['M12 4.5v10', 'M7.5 10.5l4.5 4.5 4.5-4.5', 'M5 19.5h14'] },
  camera: {
    tracos: [
      'M3.8 8.3h3.3l1.6-2.6h6.6l1.6 2.6h3.3v11H3.8z',
      'M12 10.7a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z',
    ],
  },
  lixeira: {
    tracos: [
      'M4.8 7h14.4',
      'M9.5 7V4.8h5V7',
      'M6.8 7l.9 12.4h8.6l.9-12.4',
      'M10.3 10.6v5.6',
      'M13.7 10.6v5.6',
    ],
  },
  clipe: {
    tracos: [
      'M16.5 7.5l-7.3 7.3a1.7 1.7 0 0 0 2.4 2.4l7.3-7.3a3.4 3.4 0 0 0-4.8-4.8l-7.4 7.4a5.1 5.1 0 0 0 7.2 7.2l5.6-5.6',
    ],
  },
  /** A avaliação do módulo: duas perguntas feitas e uma por fazer. */
  prova: {
    tracos: [
      'M4.5 6.8l1.6 1.6 2.6-2.8',
      'M11.5 7.2h8',
      'M4.5 12.4l1.6 1.6 2.6-2.8',
      'M11.5 12.8h8',
      'M5 18.4h3',
      'M11.5 18.4h8',
    ],
  },
  /** Abre em outra aba. */
  externo: {
    tracos: [
      'M14 4.5h5.5V10',
      'M19.5 4.5l-8 8',
      'M17.5 13.5v4.5a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 6 6.5h4.5',
    ],
  },
  /** Os links do perfil do mentor: site, LinkedIn e Instagram (desenhos simples, no traço do portal). */
  globo: {
    tracos: [
      'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
      'M3.5 12h17',
      'M12 3.5c2.2 2.4 3.3 5.2 3.3 8.5s-1.1 6.1-3.3 8.5c-2.2-2.4-3.3-5.2-3.3-8.5s1.1-6.1 3.3-8.5z',
    ],
  },
  linkedin: {
    tracos: [
      'M6.2 3.8h11.6a2.4 2.4 0 0 1 2.4 2.4v11.6a2.4 2.4 0 0 1-2.4 2.4H6.2a2.4 2.4 0 0 1-2.4-2.4V6.2a2.4 2.4 0 0 1 2.4-2.4z',
      'M8.2 10.6v5.9',
      'M11.8 10.6v5.9',
      'M11.8 13.2a2.2 2.2 0 0 1 4.4 0v3.3',
    ],
    cheios: ['M8.2 6.7a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3z'],
  },
  instagram: {
    tracos: [
      'M8 3.8h8A4.2 4.2 0 0 1 20.2 8v8a4.2 4.2 0 0 1-4.2 4.2H8A4.2 4.2 0 0 1 3.8 16V8A4.2 4.2 0 0 1 8 3.8z',
      'M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z',
    ],
    cheios: ['M17.1 5.8a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z'],
  },
  /** A Minha jornada: a agenda (o horário de estudo), o selo (o certificado) e o compartilhar. */
  calendario: {
    tracos: [
      'M6 5.5h12a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2z',
      'M4 10h16',
      'M8.5 3.5v4',
      'M15.5 3.5v4',
      'M9 14.5l2 2 4-4',
    ],
  },
  selo: {
    tracos: [
      'M12 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z',
      'M8.6 13.3l-1.6 7.2 5-2.6 5 2.6-1.6-7.2',
      'M9.8 9l1.6 1.6 2.9-3',
    ],
  },
  compartilhar: {
    tracos: [
      'M12 14.5V4',
      'M8 7.5l4-4 4 4',
      'M7 10.5H6a1.5 1.5 0 0 0-1.5 1.5v6.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5h-1',
    ],
  },
  /** A curva que sobe até o ponto: o crescimento e o diagnóstico. (A marca é outra coisa: compartilhado/marca-da-lideranca.ts.) */
  curva: {
    tracos: ['M3.5 16.5c2.6 0 3.7-2.4 5.7-4s4.3-1.5 6.3-2.5 2.7-2.5 3.7-3.5'],
    cheios: ['M19.6 4.3a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2z'],
  },
  /** O ranking (protótipo): o troféu, o crédito (a moeda da Loja) e o presente (os brindes). */
  trofeu: {
    tracos: [
      'M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z',
      'M7.5 6H4.5v1.5a3 3 0 0 0 3 3',
      'M16.5 6h3v1.5a3 3 0 0 1-3 3',
      'M12 14v3.5',
      'M8.5 20h7',
      'M9.5 20l.5-2.5h4l.5 2.5',
    ],
  },
  /** Uma moeda com o "C" de crédito. */
  credito: {
    tracos: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M14.7 9.4a3.7 3.7 0 1 0 0 5.2'],
  },
  presente: {
    tracos: [
      'M4.5 9.5h15v3h-15z',
      'M5.5 12.5h13V20h-13z',
      'M12 9.5V20',
      'M12 9.5C10.5 6 7 5.5 7 7.5s3 2 5 2',
      'M12 9.5c1.5-3.5 5-4 5-2s-3 2-5 2',
    ],
  },
  /** A Loja (protótipo): a sacola, a meta, os itens do catálogo, a entrega e o relógio dos prazos. */
  sacola: { tracos: ['M5.5 8h13l-1 12.5h-11z', 'M9 8V6.5a3 3 0 0 1 6 0V8'] },
  alvo: {
    tracos: [
      'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
      'M12 7.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4z',
    ],
    cheios: ['M12 10.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z'],
  },
  microfone: {
    tracos: [
      'M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3z',
      'M6 11.5a6 6 0 0 0 12 0',
      'M12 17.5v3',
      'M9 20.5h6',
    ],
  },
  livro: {
    tracos: [
      'M4 5.5c2.7-1.2 5.3-1 8 .7v13c-2.7-1.7-5.3-1.9-8-.7z',
      'M20 5.5c-2.7-1.2-5.3-1-8 .7v13c2.7-1.7 5.3-1.9 8-.7z',
    ],
  },
  caderno: {
    tracos: [
      'M6.5 3.5h11a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-11z',
      'M9.5 3.5v17',
      'M4.5 7.5h4',
      'M4.5 12h4',
      'M4.5 16.5h4',
    ],
  },
  arquivo: { tracos: ['M6.5 3.5h7l4 4v13h-11z', 'M13.5 3.5v4h4', 'M9 12.5h6', 'M9 16h6'] },
  pessoas: {
    tracos: [
      'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      'M3.5 19.5a5.5 5.5 0 0 1 11 0',
      'M16 11a2.5 2.5 0 1 0 0-5',
      'M17 14.2a4.8 4.8 0 0 1 3.5 4.8',
    ],
  },
  pessoa: { tracos: ['M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M5 20a7 7 0 0 1 14 0'] },
  conversa: { tracos: ['M3.5 5h11v8H8l-3.5 3v-3h-1z', 'M14.5 9h6v8h-1v3l-3.5-3H11v-4'] },
  caminhao: {
    tracos: [
      'M3 6.5h11v10H3z',
      'M14 10h4l3 3.2v3.3h-7',
      'M7 19.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
      'M17.5 19.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
    ],
  },
  relogio: { tracos: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M12 7.5V12l3 2'] },
  raio: { tracos: ['M13 3.5L5.5 13.5H12l-1 7 7.5-10H12z'] },
  copiar: { tracos: ['M9 9h10.5v10.5H9z', 'M15 9V4.5H4.5V15H9'] },
  devolver: { tracos: ['M9 14.5L4.5 10 9 5.5', 'M4.5 10h10a5 5 0 0 1 0 10h-3'] },
  seta: { tracos: ['M5 12h14', 'M13 6l6 6-6 6'] },
  predio: {
    tracos: [
      'M5 20.5v-16h9v16',
      'M14 9.5h5v11',
      'M3.5 20.5h17',
      'M8 8h3',
      'M8 11.5h3',
      'M8 15h3',
      'M16.5 13h0',
      'M16.5 16.5h0',
    ],
  },
  maleta: { tracos: ['M4 8h16v11.5H4z', 'M9 8V5.5h6V8', 'M4 13h16'] },
  lapis: { tracos: ['M15.5 4.5l4 4L9 19H5v-4z', 'M13.5 6.5l4 4'] },
  /** As Mensagens: a bolha (cheia na página delas), escrever uma nova, os ajustes e o campo de escrever. */
  mensagem: { tracos: ['M12 4a8 8 0 0 0-7 11.9L4 20l4.1-1A8 8 0 1 0 12 4z'] },
  'nova-mensagem': {
    tracos: [
      'M12.5 5H6a1.5 1.5 0 0 0-1.5 1.5V18A1.5 1.5 0 0 0 6 19.5h11.5A1.5 1.5 0 0 0 19 18v-6.5',
      'M18.2 4.2l2 2-8.2 8.2H10v-2z',
    ],
  },
  engrenagem: {
    tracos: [
      'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
      'M10.3 3.8h3.4l.5 2.3 1.9 1.1 2.2-.7 1.7 2.9-1.7 1.6v2l1.7 1.6-1.7 2.9-2.2-.7-1.9 1.1-.5 2.3h-3.4l-.5-2.3-1.9-1.1-2.2.7L4 14.6 5.7 13v-2L4 9.4l1.7-2.9 2.2.7 1.9-1.1z',
    ],
  },
  enviar: {
    cheios: [
      'M4.2 5.1c-.3-.8.5-1.5 1.3-1.2l14.7 7.2c.7.3.7 1.4 0 1.7L5.5 20.1c-.8.4-1.6-.4-1.3-1.2l2.1-5.9 6.7-1-6.7-1z',
    ],
  },
  carinha: {
    tracos: [
      'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
      'M8.5 14a4.2 4.2 0 0 0 7 0',
      'M9 9.7v.2',
      'M15 9.7v.2',
    ],
  },
  responder: { tracos: ['M9.5 7L4.5 12l5 5', 'M4.5 12H14a5.5 5.5 0 0 1 5.5 5.5V19'] },
  visto: { tracos: ['M2.5 12.8l4 4L15 7.8', 'M11.8 16.3l.6.5L21.5 7.8'] },
  /** Combinar algo com alguém: duas mãos que se encontram. */
  combinado: {
    tracos: [
      'M12 7.3L9.8 6 5 7.7v7l2 .5 4.6 3.5c.6.4 1.3.4 1.8-.1l3.7-3.6',
      'M12 7.3l-2.4 2.9c.9 1 2.3 1 3.3.1l1-.9 4.2 4.1.9-.3v-6.3L14.3 6z',
      'M2.5 6.5v9',
      'M21.5 6.5v9',
    ],
  },
  olhares: {
    tracos: [
      'M7.3 6.5c-2 0-3.6 2.5-3.6 5.5s1.6 5.5 3.6 5.5 3.6-2.5 3.6-5.5-1.6-5.5-3.6-5.5z',
      'M16.7 6.5c-2 0-3.6 2.5-3.6 5.5s1.6 5.5 3.6 5.5 3.6-2.5 3.6-5.5-1.6-5.5-3.6-5.5z',
    ],
    cheios: [
      'M9 11a1.6 1.6 0 1 0 0 3.2A1.6 1.6 0 0 0 9 11z',
      'M18.4 11a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z',
    ],
  },
  silenciado: {
    tracos: [
      'M8.7 6.9A5.5 5.5 0 0 1 17.5 11.5v4',
      'M6.5 10.5v6L5 18.5h13',
      'M10 20.5a2 2 0 0 0 4 0',
      'M4 3.5l16 17',
    ],
  },
  fixar: { tracos: ['M9 4h6l-.8 6 3.3 3.5H6.5L9.8 10z', 'M12 13.5V20'] },
  arquivar: { tracos: ['M4 5h16v4H4z', 'M5.5 9v10h13V9', 'M10 12.5h4'] },
  bloquear: { tracos: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M6 6l12 12'] },
  limpar: {
    tracos: [
      'M9.5 19.5L4.8 14.8a1.5 1.5 0 0 1 0-2.1l7.9-7.9a1.5 1.5 0 0 1 2.1 0l4.4 4.4a1.5 1.5 0 0 1 0 2.1l-8.2 8.2z',
      'M8.7 8.8l6.5 6.5',
      'M9.5 19.5h10',
    ],
  },
  /** O painel do lado da conversa (o perfil, os combinados e as aulas). */
  lado: { tracos: ['M4 5h16v14H4z', 'M14.5 5v14'] },
  /** As conversas que ainda não foram lidas. */
  'nao-lida': {
    tracos: ['M13.5 4.1A8 8 0 0 0 5 15.9L4 20l4.1-1a8 8 0 0 0 11.8-8.5'],
    cheios: ['M18.5 2.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  },
  acenar: {
    tracos: [
      'M7.2 12.8L5.4 9.6a1.3 1.3 0 0 1 2.3-1.3l2.7 4.4-3.5-6.2a1.3 1.3 0 0 1 2.3-1.3l3.6 6.2-2.5-4.7a1.3 1.3 0 0 1 2.3-1.3l3.7 6.7.1-2.4a1.3 1.3 0 0 1 2.5-.4l.9 3.2a7 7 0 0 1-3 7.4 6 6 0 0 1-8.2-2z',
      'M15.5 3.8a5.5 5.5 0 0 1 3 2.5',
      'M3.8 14.5a7 7 0 0 0 2 4',
    ],
  },
  /** Ligar e desligar as mensagens. */
  chave: {
    tracos: ['M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7z'],
    cheios: ['M16 9.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z'],
  },
  /** Sair da conta. */
  sair: { tracos: ['M13.5 4.5h-8v15h8', 'M10.5 12h9.5', 'M16.5 8.5L20 12l-3.5 3.5'] },
  /** O Suporte: o fone de quem atende. */
  suporte: {
    tracos: [
      'M4.5 13.6V12a7.5 7.5 0 0 1 15 0v1.6',
      'M4.5 13.2h2.3a1 1 0 0 1 1 1v3.3a1 1 0 0 1-1 1H6a1.5 1.5 0 0 1-1.5-1.5z',
      'M19.5 13.2h-2.3a1 1 0 0 0-1 1v3.3a1 1 0 0 0 1 1h.8a1.5 1.5 0 0 0 1.5-1.5z',
      'M18.6 18.4a4 4 0 0 1-3.7 2.5H13',
    ],
  },
  /** Mandar uma imagem. */
  imagem: {
    tracos: [
      'M5.5 4.5h13A1.5 1.5 0 0 1 20 6v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18V6a1.5 1.5 0 0 1 1.5-1.5z',
      'M4.3 17l4.7-4.7 4 4 2.5-2.5 4.3 4.2',
    ],
    cheios: ['M15.5 7.7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z'],
  },
  /** Uma nota que só a equipe vê. */
  nota: {
    tracos: [
      'M6 4.5h12a1 1 0 0 1 1 1V14l-5 5.5H6a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z',
      'M19 14h-5v5.5',
      'M8.5 9h7',
      'M8.5 12.5h3.5',
    ],
  },
  celular: {
    tracos: [
      'M8 3.5h8A1.5 1.5 0 0 1 17.5 5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5z',
      'M11 17.5h2',
    ],
  },
  computador: {
    tracos: [
      'M4.5 5h15a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
      'M9 20h6',
      'M12 16.5V20',
    ],
  },
} satisfies Record<string, Desenho>;

export type NomeDoIcone = keyof typeof DESENHOS;

/** Os ícones do portal, desenhados para ele (traço arredondado, 24×24). */
@Component({
  selector: 'app-icone',
  template: `
    <svg
      viewBox="0 0 24 24"
      [attr.width]="tamanho()"
      [attr.height]="tamanho()"
      aria-hidden="true"
      focusable="false"
    >
      <g [attr.transform]="giro()">
        @for (d of desenho().cheios ?? []; track $index) {
          <path [attr.d]="d" fill="currentColor" />
        }
        @for (d of desenho().tracos ?? []; track $index) {
          <path
            [attr.d]="d"
            [attr.fill]="cheio() ? 'currentColor' : 'none'"
            stroke="currentColor"
            [attr.stroke-width]="espessura()"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        }
      </g>
      @if (desenho().texto; as texto) {
        <text
          x="12"
          y="14.7"
          text-anchor="middle"
          font-size="6.6"
          font-weight="700"
          fill="currentColor"
        >
          {{ texto }}
        </text>
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      line-height: 0;
    }
    text {
      font-family: var(--font-sans);
    }
  `,
})
export class Icone {
  readonly nome = input.required<NomeDoIcone>();
  readonly tamanho = input(24);
  readonly espessura = input(2);
  /** Preenche os traços (avaliação escolhida, por exemplo). */
  readonly cheio = input(false);

  protected readonly desenho = computed<Desenho>(() => DESENHOS[this.nome()]);
  protected readonly giro = computed(() => {
    const graus = this.desenho().girar;
    return graus ? `rotate(${graus} 12 12)` : null;
  });
}
