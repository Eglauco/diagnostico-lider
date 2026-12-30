/**
 * Os ícones que um assunto do Suporte pode ter (o servidor confere: PainelDosAjustes.java). O "plano" também diz quem vê o assunto: só
 * quem vê as outras telas falarem de plano (AssuntosDoSuporte.java).
 */
export type IconeDoAssunto =
  'conta' | 'video' | 'certificado' | 'plano' | 'loja' | 'conversa' | 'celular' | 'aviso' | 'outro';

/** Os nomes, para escolher um no painel. */
export const NOMES_DOS_ICONES: Record<IconeDoAssunto, string> = {
  conta: 'Conta',
  video: 'Vídeo',
  certificado: 'Certificado',
  plano: 'Plano',
  loja: 'Loja',
  conversa: 'Conversa',
  celular: 'Celular',
  aviso: 'Aviso',
  outro: 'Outro',
};

/** O desenho de cada um (24 × 24, só traços), igual no painel e no portal. No app: ui/suporte/icones-dos-assuntos. */
export const TRACOS_DO_ASSUNTO: Record<IconeDoAssunto, string[]> = {
  conta: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M4.5 20c.7-3.6 3.7-6 7.5-6s6.8 2.4 7.5 6'],
  video: [
    'M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5Z',
    'm10 9.2 5 2.8-5 2.8Z',
  ],
  certificado: [
    'M12 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Z',
    'm8.5 13.5-1.3 7L12 18l4.8 2.5-1.3-7',
  ],
  plano: [
    'M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5Z',
    'M3 9.7h18',
    'M6.8 15h3.4',
  ],
  loja: [
    'M5 8h14l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5Z',
    'M9 10.5V7a3 3 0 0 1 6 0v3.5',
  ],
  conversa: [
    'M20 11.5a7.5 7.5 0 0 1-7.5 7.5 7.9 7.9 0 0 1-3.2-.7L4 20l1.5-4.6A7.5 7.5 0 1 1 20 11.5Z',
  ],
  celular: [
    'M7 5.5A2.5 2.5 0 0 1 9.5 3h5A2.5 2.5 0 0 1 17 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 18.5Z',
    'M11 17.8h2',
  ],
  aviso: ['M6 16v-5.5a6 6 0 1 1 12 0V16l1.5 2h-15Z', 'M10 20.5a2.2 2.2 0 0 0 4 0'],
  outro: [
    'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17Z',
    'M9.6 9.6A2.5 2.5 0 1 1 12 12.7v.8',
    'M12 16.6v.1',
  ],
};
