import type { IconeDoAssunto } from '../../compartilhado/assuntos-do-suporte';
import type { AssinaturaNoPainel, FichaDoPlano } from '../planos/planos-api';

/**
 * O Suporte no painel (/api/admin/suporte): o que a API manda e o que ela recebe. Os nomes são os de SuporteDtos.java, no
 * servidor, que já manda prontas as frases que se repetem nos três lados (o horário, o fim, a espera por extenso).
 */

export type SituacaoDeQuemAtende = 'disponivel' | 'pausa' | 'fora';
export type SituacaoDoAtendimento = 'fila' | 'conversa' | 'encerrado';
export type Fim = 'resolvido' | 'nao-resolvido' | 'inatividade' | 'desistencia';
export type Resolveu = 'sim' | 'em-parte' | 'nao';

export interface Funcionamento {
  aberto: boolean;
  /** "Atendendo agora". */
  titulo: string;
  /** "Hoje, até as 18h." */
  frase: string;
  volta: string | null;
  fecha: string | null;
  semana: { dias: string; horas: string }[];
}

/** O número do menu, em qualquer página do painel. */
export interface AgoraNaMesa {
  atendo: boolean;
  situacao: SituacaoDeQuemAtende;
  fila: number;
  novas: number;
}

/** Alguém da equipe. nome: o que o líder vê. */
export interface Colega {
  id: number;
  nome: string;
  nomeNoPainel: string;
  foto: string | null;
  situacao: SituacaoDeQuemAtende;
  desde: string | null;
  conversas: number;
}

export interface Prazos {
  lembrarEm: number;
  podeEncerrarEm: number;
  encerraSozinhoEm: number;
  porPessoa: number;
}

export interface Mesa {
  eu: Colega | null;
  atendo: boolean;
  ligado: boolean;
  funcionamento: Funcionamento;
  fila: NaMesa[];
  minhas: NaMesa[];
  doTime: NaMesa[];
  equipe: Colega[];
  hoje: { abertos: number; encerrados: number; espera: string | null; resposta: string | null };
  prazos: Prazos;
  /** As avaliações baixas que ninguém olhou ainda. */
  atencao: number;
  /** A última mudança nos ajustes: quem tem as respostas prontas de antes dela lê de novo. */
  ajustadoEm: string | null;
}

/** Um atendimento numa das listas. */
export interface NaMesa {
  id: number;
  protocolo: string;
  nome: string;
  foto: string | null;
  assunto: string | null;
  situacao: SituacaoDoAtendimento;
  /** 1 é o próximo da fila (0: não está nela). */
  ordem: number;
  /** Escreveu com o Suporte fechado e ainda não respondeu. */
  recado: boolean;
  voltou: boolean;
  /** De uma conta de teste, ou de alguém da equipe experimentando. */
  teste: boolean;
  origem: 'app' | 'site';
  resumo: string | null;
  escreveu: 'lider' | 'equipe' | null;
  /** Desde quando o líder espera a equipe (nulo: a vez é dele). */
  esperandoDesde: string | null;
  /** Desde quando espera desta vez: quem voltou para a fila conta de quando voltou. */
  naFilaDesde: string;
  /** Desde quando a equipe espera o líder (nulo: a vez é da equipe). */
  silencioDesde: string | null;
  novas: number;
  atendente: Colega | null;
  preferido: Colega | null;
  /** O líder está com a tela do Suporte aberta. */
  naTela: boolean;
  encerraEm: string | null;
  perguntou: boolean;
  versao: number;
}

export interface Contexto {
  onde: string | null;
  conteudo: string | null;
  aula: string | null;
  segundos: number | null;
  app: boolean;
  aparelho: string | null;
  versao: string | null;
}

export interface Detalhes {
  abertoEm: string;
  assumidoEm: string | null;
  encerradoEm: string | null;
  encerradoPor: string | null;
  fim: Fim | null;
  fimPorExtenso: string | null;
  espera: string | null;
  resposta: string | null;
  conversa: string | null;
  reaberturas: number;
  contexto: Contexto;
  lidaPeloLider: number;
  lidaPelaEquipe: number;
  ultimaSeq: number;
  /** Alguém esteve com o líder desde a última vez que isto abriu: sem isso, não há o que avaliar. */
  atendido: boolean;
  /** Os textos e as imagens saíram: a pessoa excluiu a conta (nulo: estão aqui). */
  apagadoEm: string | null;
}

export interface Imagem {
  /** Nula: o prazo de guarda acabou, e a imagem foi apagada. */
  url: string | null;
  largura: number;
  altura: number;
}

export interface MensagemNaMesa {
  seq: number;
  chave: string;
  de: 'lider' | 'equipe' | 'sistema';
  usuario: number | null;
  nome: string | null;
  tipo: 'texto' | 'imagem' | 'aviso';
  texto: string | null;
  imagem: Imagem | null;
  aviso: string | null;
  em: string;
}

export interface Nota {
  id: number;
  nome: string;
  minha: boolean;
  texto: string | null;
  em: string;
}

export interface AvaliacaoNaMesa {
  nota: number | null;
  resolveu: Resolveu | null;
  comentario: string | null;
  em: string | null;
  pedeAtencao: boolean;
  vistaEm: string | null;
  vistaPor: string | null;
}

/** O atendimento aberto na mesa. mensagens: só as que a tela ainda não tinha. */
export interface NaMinhaMesa {
  resumo: NaMesa;
  /** Sou eu quem atende. */
  meu: boolean;
  detalhes: Detalhes;
  mensagens: MensagemNaMesa[];
  notas: Nota[];
  avaliacao: AvaliacaoNaMesa | null;
}

export interface Aprendendo {
  nome: string;
  aula: string | null;
  numero: number;
  aulas: number;
  parte: number;
  concluido: boolean;
  quando: string;
}

/** Quem pediu ajuda, ao lado da conversa. conta nula: a pessoa excluiu a conta. */
export interface Lider {
  conta: number | null;
  nome: string;
  foto: string | null;
  email: string | null;
  whatsapp: string | null;
  mentor: boolean;
  equipe: boolean;
  contaDesde: string | null;
  ultimoAcesso: string | null;
  aprendendo: Aprendendo[];
  certificados: number;
  creditos: number;
  pedidos: { numero: string; item: string; situacao: string; quando: string }[];
  mensagens: boolean;
  anteriores: NoHistorico[];
  total: number;
  /** Nulo: não há o que dizer de plano (os exclusivos estão desligados, e ela nunca assinou). */
  plano: PlanoDoLider | null;
}

/** O plano de quem pediu ajuda, com os nomes da ficha dela em Planos. */
export interface PlanoDoLider extends Pick<FichaDoPlano, 'plano' | 'motivo' | 'ate'> {
  /** A que vale para ela ou, sem nenhuma, a última que ela abriu. */
  assinatura: Pick<
    AssinaturaNoPainel,
    | 'estado'
    | 'preco'
    | 'provedor'
    | 'criadaEm'
    | 'comecouEm'
    | 'valeAte'
    | 'encerradaEm'
    | 'motivo'
    | 'aDevolverDesde'
    | 'emAnalise'
    | 'naoAprovada'
  > | null;
}

export interface NoHistorico {
  id: number;
  protocolo: string;
  nome: string;
  assunto: string | null;
  situacao: SituacaoDoAtendimento;
  fim: Fim | null;
  fimPorExtenso: string | null;
  atendente: string | null;
  abertoEm: string;
  encerradoEm: string | null;
  nota: number | null;
  resolveu: Resolveu | null;
  recado: boolean;
  teste: boolean;
  origem: 'app' | 'site';
  espera: string | null;
  resposta: string | null;
  conversa: string | null;
  reaberturas: number;
}

export interface Historico {
  atendimentos: NoHistorico[];
  total: number;
  pagina: number;
  paginas: number;
}

export interface LinhaDoRegistro {
  seq: number;
  quando: string;
  quem: string;
  oQue: string;
  detalhe: string | null;
  mensagem: number | null;
  marca: string;
}

export interface Conferido {
  integro: boolean;
  /** Falso: a cópia guardada fora do banco não respondeu, e essa parte ficou sem conferir. */
  completo: boolean;
  conferencia: string;
  conferidoEm: string;
}

export interface Registro extends Conferido {
  linhas: LinhaDoRegistro[];
}

export interface RegistroGeral {
  linhas: LinhaDoRegistro[];
  temMais: boolean;
}

export interface Tempos {
  meio: number;
  meioPorExtenso: string;
  quase: number;
  quasePorExtenso: string;
}

export interface Placar {
  abertos: number;
  recados: number;
  peloApp: number;
  encerrados: number;
  resolvidos: number;
  naoResolvidos: number;
  semResposta: number;
  desistencias: number;
  reabertos: number;
  espera: Tempos | null;
  resposta: Tempos | null;
  conversa: Tempos | null;
  contaCerta: number | null;
}

export interface Avaliacoes {
  atendidos: number;
  responderam: number;
  media: number | null;
  nps: number | null;
  promotores: number;
  neutros: number;
  detratores: number;
  /** Quantas de cada nota, de 0 a 10. */
  notas: number[];
  poucas: boolean;
  sim: number;
  emParte: number;
  nao: number;
}

export interface Numeros {
  de: string;
  ate: string;
  agora: Placar;
  antes: Placar;
  avaliacoes: Avaliacoes;
  dias: { dia: string; abertos: number; encerrados: number }[];
  /** dia: 1 (segunda) a 7. fora: destes pedidos, os que chegaram com o Suporte fechado. aberto: pela tabela de hoje. */
  horas: { dia: number; hora: number; abertos: number; fora: number; aberto: boolean }[];
  /** conversas: as que terminaram, sem as de quem saiu da fila. */
  assuntos: { nome: string; abertos: number; conversas: number; resolvidos: number }[];
  equipe: PorPessoa[];
}

export interface PorPessoa {
  id: number;
  nome: string;
  foto: string | null;
  atendidos: number;
  resposta: Tempos | null;
  conversa: Tempos | null;
  notas: number;
  media: number | null;
}

export interface Geral {
  ligado: boolean;
  aviso: string | null;
  fechaNosFeriados: boolean;
  lembrarEm: number;
  podeEncerrarEm: number;
  encerraSozinhoEm: number;
  porPessoa: number;
  emailAoLider: boolean;
  emailAEquipe: boolean;
  guardaDaConversa: number;
  guardaDasImagens: number;
}

/** Só o que muda. apagaAntes: a pessoa viu que um prazo menor apaga o que já passou dele. */
export type MudancaGeral = Partial<Geral> & { apagaAntes?: true };

/** Em minutos desde a meia-noite. */
export interface Periodo {
  abre: number;
  fecha: number;
}

export interface DiaDaSemana {
  /** 1 (segunda) a 7 (domingo). */
  dia: number;
  periodos: Periodo[];
}

export interface DiaDiferente {
  dia: string;
  /** Nulos: fechado o dia todo, ou no horário de sempre. */
  abre: number | null;
  fecha: number | null;
  motivo: string;
  /** Um feriado em que a equipe atende no horário daquele dia da semana, com o almoço e tudo. */
  semana: boolean;
}

export interface Dica {
  pergunta: string;
  resposta: string;
  link: string | null;
  linkTexto: string | null;
}

export interface Assunto {
  id: number;
  nome: string;
  icone: IconeDoAssunto;
  ativo: boolean;
  usos: number;
  dicas: Dica[];
  /** É o do plano pago, e os conteúdos exclusivos estão desligados: ele ainda não aparece para o líder. */
  esperaOPlano: boolean;
}

/** Uma resposta pronta: a pessoa digita "/" e o atalho. */
export interface Pronta {
  id: number;
  atalho: string;
  titulo: string;
  texto: string;
  usos: number;
  alteradaEm: string | null;
  alteradaPor: string | null;
}

export interface Ajustes {
  geral: Geral;
  semana: DiaDaSemana[];
  dias: DiaDiferente[];
  assuntos: Assunto[];
  prontas: Pronta[];
  funcionamento: Funcionamento;
  /** Alguém mudou só o horário de hoje, e isso ainda vale. */
  excecao: 'aberto' | 'fechado' | null;
  /** A hora em que fecharia se alguém escolhesse ficar (ou abrir) por mais 1 hora. */
  ficandoFecha: string | null;
  alteradoEm: string | null;
  alteradoPor: string | null;
}

/** Um usuário do painel no Suporte. */
export interface NaEquipe {
  id: number;
  /** Falso: o usuário está desativado. */
  ativo: boolean;
  atende: boolean;
  /** O que o líder vê. */
  nome: string;
  nomeNoPainel: string;
  foto: string | null;
  saudacao: string | null;
  situacao: SituacaoDeQuemAtende;
}

/** Os limites que o servidor confere (RegrasDoSuporte.java). */
export const LIMITES = { texto: 4000, nota: 2000, reabrirDias: 7 } as const;
