import type { Video } from '../catalogo';

/**
 * Quem toca um vídeo para os nossos controles: a Panda Video (panda.ts) e, enquanto houver algum lá, o Vimeo (vimeo.ts). O player
 * das aulas, os trailers e a página do player do app (src/player-do-app) falam só com isto e não sabem quem está do outro lado.
 *
 * Nada aqui é do Angular, porque a página do player do app usa estes mesmos arquivos: depois de mudar um deles, rode
 * `node scripts/player/gerar.mjs`, que a escreve de novo.
 */
export interface Tocador {
  tocar(): void;
  pausar(): void;
  ir(segundos: number): void;
  som(mudo: boolean, volume?: number): void;
  velocidade(valor: number): void;
  /** Uma das legendas avisadas, ou nenhuma. */
  legenda(idioma: string | null): void;
  /** Outro vídeo sem montar o player de novo, que é mais rápido. Falso: não dá, e quem chamou monta outro. */
  trocar(video: Video, opcoes: OpcoesDoTocador): boolean;
  desmontar(): void;
}

export interface OpcoesDoTocador {
  /** O nome do vídeo, para o leitor de tela. */
  titulo: string;
  /** Começa a tocar assim que puder. Falso: fica pronto, parado. */
  tocar: boolean;
  /** O segundo de onde começa. */
  inicio?: number;
  mudo?: boolean;
  volume?: number;
  /** Ao acabar, volta ao começo sozinho. */
  repetir?: boolean;
  /** Quantos segundos o vídeo tem no nosso cadastro. */
  esperado?: number;
  /** Procura as legendas do vídeo. */
  legendas?: boolean;
  /** Com tocar falso: anda sem som até aparecer e para ali, à espera da vez (um clipe da fila). */
  noPrimeiroQuadro?: boolean;
  /** No app, o aparelho deixa começar com som sem um toque antes. Num navegador, quase nunca. */
  somLivre?: boolean;
}

export interface Legenda {
  idioma: string;
  nome: string;
}

export type AvisoDoTocador =
  /** Já recebe ordens: a hora de mudar o ponto, o som ou a velocidade antes de começar. Com tocar, ele começa logo depois. */
  | { tipo: 'pronto'; duracao: number; velocidades: boolean }
  | { tipo: 'legendas'; legendas: Legenda[] }
  | { tipo: 'tocando' }
  /** O vídeo apareceu e anda: no começo, e ao voltar de uma espera. */
  | { tipo: 'andou' }
  | { tipo: 'esperando' }
  /** Recusado: o aparelho não deixou tocar sozinho, nem sem som. É a pessoa que toca. */
  | { tipo: 'pausado'; recusado?: boolean }
  | { tipo: 'tempo'; segundos: number; duracao: number }
  /** Quanto do vídeo já chegou, de 0 a 1. */
  | { tipo: 'carregado'; parte: number }
  /** O navegador não deixou começar com som: o vídeo segue sem ele. */
  | { tipo: 'mudo' }
  | { tipo: 'acabou' }
  /** Só a equipe resolve no cadastro (apagado, ou fora dos sites liberados), ou a internet de quem assiste. */
  | { tipo: 'falhou'; motivo: 'equipe' | 'conexao' };

export type Avisar = (aviso: AvisoDoTocador) => void;

/**
 * O navegador deixa um vídeo começar com som agora? O Safari, e todo navegador do iPhone, só no próprio toque; os outros, depois do
 * primeiro toque na página.
 */
export function deixaComecarComSom(): boolean {
  const navegador = navigator.userAgent;
  const safari = /AppleWebKit/.test(navegador) && !/Chrome|Chromium|Android/.test(navegador);
  return !safari && navigator.userActivation?.hasBeenActive !== false;
}

/** O iframe de um player: ocupa a área toda, fora do Tab, e os toques ficam com os nossos controles. */
export function quadroDo(endereco: string, titulo: string): HTMLIFrameElement {
  const quadro = document.createElement('iframe');
  quadro.src = endereco;
  quadro.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
  // O player confere o site que o abriu: a origem vai junto mesmo que o site endureça a política.
  quadro.referrerPolicy = 'strict-origin-when-cross-origin';
  quadro.title = titulo;
  quadro.tabIndex = -1;
  quadro.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none';
  return quadro;
}

/** "Português (Brasil)": o nome do idioma em português, e não o que veio no arquivo da legenda. */
export function nomeDoIdioma(idioma: string, nome?: string): string {
  try {
    const achado = new Intl.DisplayNames('pt-BR', { type: 'language' }).of(idioma);
    if (achado && achado !== idioma) return achado.charAt(0).toUpperCase() + achado.slice(1);
  } catch {
    /* um código de idioma que não existe */
  }
  return nome || 'Ligadas';
}
